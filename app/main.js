// Aplicativo Android: o jogo inteiro roda dentro do celular.
// O servidor no Render (pasta "servidor") só lê a live e repassa os comentários.
import { SceneRenderer } from '../public/js/scene/SceneRenderer.js';
import { Assets } from '../public/js/scene/Assets.js';
import { UIManager } from '../public/js/ui/UIManager.js';
import { AnimationManager } from '../public/js/ui/AnimationManager.js';
import { SFX } from '../public/js/sfx.js';
import { Music } from '../public/js/music.js';
import { GameManager } from '../src/GameManager.js';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config.js';
import { WORLDS, ITEMS, EVENTS, SHARED } from '../src/content/index.js';
import { SimulatedChat, simAvatarSvg } from '../src/SimulatedChat.js';
import { ConexaoApp } from './conexao-app.js';

const $ = (id) => document.getElementById(id);
const ld = (p, t) => { $('ldFill').style.width = p + '%'; if (t) $('ldTxt').textContent = t; };
const SERVIDOR_PADRAO = 'https://a-ultima-escolha.onrender.com';

// ---------- armazenamento no celular ----------
const ler = (k, d) => { try { const v = localStorage.getItem('ue:' + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const gravar = (k, v) => { try { localStorage.setItem('ue:' + k, JSON.stringify(v)); } catch { /* cheio */ } };

/** Substitui a conexão com o servidor do PC: tudo acontece aqui mesmo. */
class CanalLocal {
  constructor() { this.h = new Map(); this.pending = []; }
  now() { return Date.now(); }
  send() {}
  on(t, f) {
    if (!this.h.has(t)) this.h.set(t, []); this.h.get(t).push(f);
    const keep = []; for (const [pt, pm] of this.pending) (pt === t ? f(pm) : keep.push([pt, pm])); this.pending = keep;
  }
  emit(t, m) { const hs = this.h.get(t); if (!hs) { this.pending.push([t, m]); return; } for (const f of hs) { try { f(m); } catch (e) { console.error(e); } } }
}

async function boot() {
  const prefs = ler('prefs', { usuario: '', servidor: SERVIDOR_PADRAO, qualidade: 'medio', mundo: 'rotate', simUsuarios: 40, musica: '0.55' });
  if (prefs.musica === undefined) prefs.musica = '0.55';
  const ligarMusica = () => { const v = +prefs.musica; Music.set(v > 0, v); };
  document.addEventListener('pointerdown', () => { Music.unlock(); ligarMusica(); }, { once: true });
  if (!prefs.servidor) prefs.servidor = SERVIDOR_PADRAO;
  const net = new CanalLocal();
  const ui = new UIManager(net);
  const R = new SceneRenderer($('scene3d'), { quality: prefs.qualidade || 'medio', viewOffset: 0.2 });
  const dir = new AnimationManager(R, ui, net);
  ld(15, 'Carregando personagens…');
  await Assets.preload(['chars/Knight.glb', 'chars/Skeleton_Warrior.glb', 'chars/Skeleton_Minion.glb']);
  ld(60, 'Montando o cenário…');
  await R.loadSet('forest_crossroads', { seed: 1 });
  R.shot('main', { cut: true });
  ld(100, 'Pronto!');
  const loop = () => { requestAnimationFrame(loop); R.frame(); dir.frame(); };
  loop();
  setTimeout(() => $('loading').classList.add('hide'), 300);

  let last = null;
  net.on('hello', (m) => { dir.setCatalog(m.catalog); SFX.set(true); ligarMusica(); dir.apply(m.s, null); last = m.s; });
  net.on('state', (m) => { dir.apply(m.s, last); last = m.s; });
  net.on('vote', (m) => dir.onVote(m));
  net.on('fx', (m) => dir.onFx(m));

  // qualidade automática: se travar, baixa um nível
  let lento = 0;
  setInterval(() => {
    lento = R.fps.value < 22 ? lento + 1 : Math.max(0, lento - 1);
    if (lento >= 6 && R.qualityName !== 'leve') { const n = R.qualityName === 'alto' ? 'medio' : 'leve'; R.setQuality(n); prefs.qualidade = n; gravar('prefs', prefs); lento = 0; atualizarMenu(); }
  }, 2000);

  // ---------- motor do jogo (o mesmo do PC) ----------
  const config = mergeConfig(DEFAULT_CONFIG, ler('config', {}));
  config.worldMode = prefs.mundo === 'rotate' ? 'rotate' : 'fixed';
  if (prefs.mundo !== 'rotate') config.world = prefs.mundo;
  const log = { info() {}, warn: (m) => console.warn(m), error: (m, e) => console.error(m, e), debug() {} };
  const game = new GameManager({ log, config, worlds: WORLDS, shared: SHARED, items: ITEMS, events: EVENTS });
  const catalog = { items: ITEMS, worlds: Object.fromEntries(WORLDS.map((w) => [w.id, { name: w.name, hero: w.hero }])) };
  game.ranking.load(ler('ranking', null));
  const salvo = ler('jogo', null);
  if (!(salvo && Date.now() - (salvo.savedAt || 0) < 12 * 3600 * 1000 && game.restore(salvo))) game.start(prefs.mundo === 'rotate' ? undefined : prefs.mundo);
  net.emit('hello', { catalog, config: {}, s: game.publicState() });
  game.on('state', (s) => net.emit('state', { s }));
  game.on('vote', (m) => net.emit('vote', m));
  game.on('fx', (m) => net.emit('fx', m));
  setInterval(() => { gravar('jogo', { savedAt: Date.now(), ...game.toJSON() }); gravar('ranking', game.ranking.toJSON()); }, 5000);

  // ---------- espectadores simulados (teste) ----------
  const sim = new SimulatedChat();
  const ctx = () => { const r = game.voting.round; if (game.phase === 'riddle') return { kind: 'riddle', answers: game.node?.riddle?.answers || [] }; return r?.open ? { kind: r.kind, keys: r.keys } : {}; };
  sim.on('chat', (e) => game.onChat(e));
  const ligarSim = (on) => {
    if (on) { sim.start({ users: prefs.simUsuarios || 40, rate: 1.6, context: ctx }); sim.users.forEach((u, i) => { u.avatar = 'data:image/svg+xml,' + encodeURIComponent(simAvatarSvg(i)); }); }
    else sim.stop();
  };

  // ---------- live de verdade (via servidor no Render) ----------
  const conexao = new ConexaoApp(() => prefs.servidor);
  const ultimos = [];
  let recebidos = 0, estadoLive = { estado: 'desconectado', texto: '' }, msgTimer = null;
  const badge = $('liveBadge');
  const escT = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function desenharBadge(msg) {
    if (!conexao.quer) { badge.classList.add('escondido'); return; }
    badge.classList.remove('escondido');
    const cor = { conectado: '🟢', conectando: '🟡', erro: '🔴' }[estadoLive.estado] || '⚪';
    const txt = estadoLive.estado === 'conectado' ? `Live conectada · ${recebidos} comentário${recebidos === 1 ? '' : 's'}` : estadoLive.texto;
    badge.innerHTML = `<div class="lbStatus">${cor} ${escT(txt)}</div>` + (msg ? `<div class="lbMsg">💬 ${escT(msg.name)}: ${escT(msg.text)}</div>` : '');
  }
  conexao.onChat = (ev) => {
    recebidos++;
    game.onChat(ev);
    ultimos.unshift(ev); if (ultimos.length > 3) ultimos.pop();
    mostrarChat();
    desenharBadge(ev); clearTimeout(msgTimer); msgTimer = setTimeout(() => desenharBadge(), 4000);
  };
  conexao.onStatus = (st) => {
    estadoLive = st;
    const el = $('mStatus'); el.className = 'mStatus ' + st.estado;
    el.textContent = st.estado === 'conectado' ? `${st.texto} (${recebidos} comentários recebidos)` : st.texto;
    desenharBadge();
  };

  // ---------- menu do aplicativo ----------
  const menu = $('menuApp');
  $('mUsuario').value = prefs.usuario || '';
  $('mServidor').value = prefs.servidor || '';
  $('mMundo').innerHTML = '<option value="rotate">Todos, em sequência</option>' + WORLDS.map((w) => `<option value="${w.id}">${w.name}</option>`).join('');
  function atualizarMenu() {
    $('mMundo').value = prefs.mundo || 'rotate';
    $('mQualidade').value = R.qualityName;
    $('mMusica').value = String(prefs.musica);
    $('mPausar').textContent = game.paused ? '▶ Continuar' : '⏸ Pausar';
  }
  function mostrarChat() {
    const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    $('mChat').innerHTML = ultimos.length ? '💬 Últimos comentários:<br>' + ultimos.map((m) => `<b>${esc(m.name)}:</b> ${esc(m.text)}`).join('<br>') : '';
  }
  function salvarCampos() {
    prefs.usuario = $('mUsuario').value.trim().replace(/^@/, '').replace(/.*tiktok\.com\/@?/, '').replace(/\/.*$/, '');
    prefs.servidor = $('mServidor').value.trim() || SERVIDOR_PADRAO;
    gravar('prefs', prefs);
    return prefs.usuario;
  }
  const fecharMenu = () => menu.classList.add('escondido');
  const abrirMenu = () => { atualizarMenu(); mostrarChat(); menu.classList.remove('escondido'); };

  $('mConectar').onclick = () => {
    if (!salvarCampos()) { $('mUsuario').focus(); $('mStatus').textContent = 'Digite o seu @ do TikTok.'; return; }
    if (sim.running) { ligarSim(false); game.ranking.clear(); game.start(prefs.mundo === 'rotate' ? undefined : prefs.mundo); }
    conexao.conectar(prefs.usuario);
    fecharMenu();
  };
  $('mTestar').onclick = () => { salvarCampos(); ligarSim(true); fecharMenu(); };
  $('mDesligar').onclick = () => { conexao.desconectar(); ligarSim(false); };
  $('mVoltar').onclick = fecharMenu;
  $('mNova').onclick = () => { game.start(prefs.mundo === 'rotate' ? undefined : prefs.mundo); fecharMenu(); };
  $('mPausar').onclick = () => { if (game.paused) game.resume(); else game.pause(); atualizarMenu(); };
  $('mPular').onclick = () => { game.skip(); fecharMenu(); };
  $('mZerar').onclick = () => { if (confirm('Apagar todos os pontos do ranking?')) { game.ranking.clear(); game.broadcast(); gravar('ranking', game.ranking.toJSON()); } };
  $('mMundo').onchange = () => {
    prefs.mundo = $('mMundo').value; gravar('prefs', prefs);
    game.cfg.worldMode = prefs.mundo === 'rotate' ? 'rotate' : 'fixed';
    if (prefs.mundo !== 'rotate') { game.cfg.world = prefs.mundo; game.start(prefs.mundo); }
  };
  $('mQualidade').onchange = () => { prefs.qualidade = $('mQualidade').value; gravar('prefs', prefs); R.setQuality(prefs.qualidade); };
  $('mMusica').onchange = () => { prefs.musica = $('mMusica').value; gravar('prefs', prefs); ligarMusica(); };
  $('btMenuJogo').onclick = (e) => { e.stopPropagation(); abrirMenu(); };
  // tocar 3 vezes rápido na tela abre o menu
  let toques = [];
  $('stage').addEventListener('pointerdown', () => {
    const agora = Date.now();
    toques = toques.filter((t) => agora - t < 700); toques.push(agora);
    if (toques.length >= 3) { toques = []; abrirMenu(); }
  });
  atualizarMenu();
  window.READY = true;
}
boot();
