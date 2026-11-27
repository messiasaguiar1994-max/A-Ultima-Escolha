// server.js — A ÚLTIMA ESCOLHA: servidor local (tela do jogo + painel + chat do TikTok)
// Como usar: "npm start" e abra http://localhost:3000 (jogo) e http://localhost:3000/admin (painel)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { DEFAULT_CONFIG, mergeConfig } from './src/config.js';
import { Logger } from './src/Logger.js';
import { SaveSystem } from './src/SaveSystem.js';
import { TikTokChatConnector } from './src/TikTokChatConnector.js';
import { SimulatedChat, simAvatarSvg } from './src/SimulatedChat.js';
import { GameManager } from './src/GameManager.js';
import { WORLDS, ITEMS, EVENTS, SHARED } from './src/content/index.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const log = new Logger(path.join(ROOT, 'logs'));
const save = new SaveSystem(process.env.DATA_DIR || path.join(ROOT, 'data'), log);

const savedConfig = save.load('config', {}) || {};
// versão 3: volta aos tempos padrão (votação de 30 s) — troca os tempos salvos pelos novos
if ((savedConfig.configVersion || 1) < 3) { delete savedConfig.times; savedConfig.configVersion = 3; }
let config = mergeConfig(DEFAULT_CONFIG, savedConfig);
if (process.env.TIKTOK_USERNAME) config.tiktokUsername = process.env.TIKTOK_USERNAME;
const ADMIN_KEY = process.env.ADMIN_KEY || '';

const game = new GameManager({ log, config, worlds: WORLDS, shared: SHARED, items: ITEMS, events: EVENTS });
const tiktok = new TikTokChatConnector(log);
const sim = new SimulatedChat();
let perf = { fps: 0, quality: config.quality, at: 0 };

// ---------------- ligação chat → jogo ----------------
const chatLog = [];
function onChat(ev, source) {
  chatLog.push({ t: Date.now(), name: ev.name, text: ev.text, src: source }); if (chatLog.length > 60) chatLog.shift();
  game.onChat(ev);
}
tiktok.on('chat', (ev) => onChat(ev, 'tiktok'));
sim.on('chat', (ev) => onChat(ev, 'teste'));
tiktok.on('status', (st) => { log.info(`Status do chat: ${st.status} — ${st.detail}`); updateSimulation(); sendAdmins({ t: 'status', ...status() }); });

function simContext() {
  const r = game.voting.round;
  if (game.phase === 'riddle' && game.riddle) return { kind: 'riddle', answers: game.node?.riddle?.answers || [] };
  if (r?.open) return { kind: r.kind, keys: r.keys };
  return {};
}
function updateSimulation() {
  const offlineDemo = config.demoWhenOffline && tiktok.status !== 'connected';
  const want = config.simulation.enabled || offlineDemo;
  if (want && !sim.running) { sim.start({ users: config.simulation.users, rate: config.simulation.rate, context: simContext }); log.info(`Modo de teste ligado (${config.simulation.users} espectadores fictícios)`); }
  else if (want && sim.running) { if (sim.users.length !== config.simulation.users) sim.makeUsers(config.simulation.users); sim.rate = config.simulation.rate; }
  else if (!want && sim.running) { sim.stop(); log.info('Modo de teste desligado'); }
}

// ---------------- WebSocket ----------------
const clients = new Set();
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify({ ...obj, serverNow: Date.now() })); }
function sendGames(obj) { const s = JSON.stringify({ ...obj, serverNow: Date.now() }); for (const c of clients) if (c.role === 'game' && c.readyState === 1) c.send(s); }
function sendAdmins(obj) { const s = JSON.stringify({ ...obj, serverNow: Date.now() }); for (const c of clients) if (c.role === 'admin' && c.readyState === 1) c.send(s); }

game.on('state', (s) => { sendGames({ t: 'state', s }); persist(); });
game.on('vote', (m) => sendGames({ t: 'vote', ...m }));
game.on('fx', (m) => sendGames({ t: 'fx', ...m }));

const catalog = { items: ITEMS, worlds: Object.fromEntries(WORLDS.map((w) => [w.id, { name: w.name, hero: w.hero }])) };
function clientConfig() { return { quality: config.quality, sfx: config.sfx, music: config.music, musicVolume: config.musicVolume }; }
function status() {
  return {
    chat: { status: tiktok.status, detail: tiktok.detail, username: tiktok.username || config.tiktokUsername, stats: tiktok.stats },
    simulation: { running: sim.running, users: sim.users.length },
    game: { phase: game.paused ? 'paused' : game.phase, world: game.world?.name, worldId: game.world?.id, scene: game.scene?.title, chapter: game.chapter, stats: game.stats.toJSON(), inventory: game.inv.items.map((i) => ITEMS[i]?.name || i), round: game.round ? { kind: game.round.kind, total: game.voting.total, counts: game.voting.counts(), endsAt: game.phaseEnd } : null },
    participants: game.people.count, screens: [...clients].filter((c) => c.role === 'game').length, perf, config,
    worlds: game.worlds.summary(), ranking: game.ranking.publicTop(10),
  };
}

function handleAdmin(ws, m) {
  const a = m.action, p = m.payload || {};
  log.info(`Painel: ${a}`);
  switch (a) {
    case 'start': game.start(p.world || undefined); break;
    case 'restart': game.start(game.world?.id); break;
    case 'pause': game.pause(); break;
    case 'resume': game.resume(); break;
    case 'skip': game.skip(); break;
    case 'clearRanking': game.ranking.clear(); game.broadcast(); save.saveNow('ranking', game.ranking.toJSON()); break;
    case 'connect': if (p.username !== undefined) config.tiktokUsername = String(p.username).replace(/^@/, '').trim(); if (p.apiKey !== undefined) config.eulerApiKey = String(p.apiKey).trim(); saveConfig(); tiktok.connect(config.tiktokUsername, config.eulerApiKey); break;
    case 'disconnect': tiktok.disconnect(); break;
    case 'config': {
      config = mergeConfig(config, p); game.cfg = config; saveConfig();
      updateSimulation(); sendGames({ t: 'config', config: clientConfig() });
      break;
    }
    case 'testMessage': onChat({ id: 'admin_' + (p.user || 'teste'), uniqueId: p.user || 'teste', name: p.user || 'Teste do Painel', avatar: '/avatar/sim/3.svg', text: String(p.text || ''), msgId: 'adm' + Date.now(), time: Date.now() }, 'painel'); break;
    case 'reloadScreens': sendGames({ t: 'reload' }); break;
    case 'history': send(ws, { t: 'history', decisions: game.decisions.slice(-60).reverse(), points: game.ranking.history.slice(-60).reverse(), chat: chatLog.slice(-40).reverse(), logs: log.tail(60) }); return;
  }
  sendAdmins({ t: 'status', ...status() });
}

// ---------------- HTTP ----------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const PUB = path.join(ROOT, 'public');
const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p = decodeURIComponent(url.pathname);
    if (p === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
    const av = p.match(/^\/avatar\/sim\/(\d+)\.svg$/);
    if (av) { res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=86400' }); return res.end(simAvatarSvg(+av[1])); }
    if (p === '/' ) p = '/index.html';
    if (p === '/admin' || p === '/painel') p = '/admin.html';
    const file = path.normalize(path.join(PUB, p));
    if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
      const ext = path.extname(file).toLowerCase();
      const heavy = ['.glb', '.gltf', '.bin', '.png', '.woff2', '.jpg'].includes(ext) || p.startsWith('/vendor/');
      res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'content-length': st.size, 'cache-control': heavy ? 'public, max-age=604800' : 'no-cache' });
      fs.createReadStream(file).pipe(res);
    });
  } catch (e) { log.error('Erro HTTP', e); res.writeHead(500); res.end(); }
});
server.on('clientError', (err, socket) => { try { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch {} });

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
wss.on('connection', (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  ws.role = q.get('role') === 'admin' ? 'admin' : 'game';
  if (ws.role === 'admin' && ADMIN_KEY && q.get('key') !== ADMIN_KEY) { send(ws, { t: 'denied' }); return ws.close(); }
  clients.add(ws); ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('close', () => clients.delete(ws));
  ws.on('error', () => {});
  ws.on('message', (buf) => {
    let m; try { m = JSON.parse(buf); } catch { return; }
    if (m.t === 'perf' && ws.role === 'game') { perf = { fps: m.fps, quality: m.quality, at: Date.now() }; return; }
    if (m.t === 'cmd' && ws.role === 'admin') { try { handleAdmin(ws, m); } catch (e) { log.error('Erro no comando do painel', e); } }
  });
  if (ws.role === 'game') send(ws, { t: 'hello', catalog, config: clientConfig(), s: game.publicState() });
  else send(ws, { t: 'status', ...status() });
});
// mantém conexões vivas e remove as mortas
setInterval(() => { for (const ws of clients) { if (!ws.isAlive) { ws.terminate(); clients.delete(ws); continue; } ws.isAlive = false; try { ws.ping(); } catch {} } }, 20000);
setInterval(() => sendAdmins({ t: 'status', ...status() }), 2000);

// ---------------- salvamento ----------------
function saveConfig() { save.saveNow('config', config); }
function persist() { save.save('game', () => ({ savedAt: Date.now(), ...game.toJSON() }), 2000); save.save('ranking', () => game.ranking.toJSON(), 3000); }
setInterval(() => game.people.prune(3 * 3600 * 1000, new Set(game.ranking.top(50).map((s) => s.id))), 10 * 60 * 1000);

function shutdown() {
  log.info('Encerrando… salvando progresso');
  save.flush({ game: () => ({ savedAt: Date.now(), ...game.toJSON() }), ranking: () => game.ranking.toJSON(), config: () => config });
  process.exit(0);
}
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
process.on('uncaughtException', (e) => log.error('Erro inesperado (o jogo continua rodando)', e));
process.on('unhandledRejection', (e) => log.error('Promessa rejeitada (o jogo continua rodando)', e));

// ---------------- início ----------------
game.ranking.load(save.load('ranking', null));
const saved = save.load('game', null);
server.listen(PORT, () => {
  log.info(`A Última Escolha rodando!  Jogo: http://localhost:${PORT}   Painel: http://localhost:${PORT}/admin`);
  const fresh = saved && Date.now() - (saved.savedAt || 0) < 12 * 3600 * 1000;
  if (fresh && game.restore(saved)) { /* continua de onde parou */ }
  else if (config.autoStart) game.start();
  if (config.autoConnect && config.tiktokUsername) tiktok.connect(config.tiktokUsername, config.eulerApiKey);
  updateSimulation();
});
