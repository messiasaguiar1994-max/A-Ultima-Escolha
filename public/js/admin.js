// admin.js — painel de controle (separado da tela da transmissão)
import { Net } from './net.js';
const $ = (id) => document.getElementById(id);
const key = new URLSearchParams(location.search).get('key') || localStorage.getItem('ue_admin_key') || '';
const net = new Net('admin', key);
const cmd = (action, payload) => net.send({ t: 'cmd', action, payload });
let cfgLoaded = false, last = null;

const TIMES = { intro: 'Apresentação', vote: 'Votação normal', fast: 'Votação relâmpago', tiebreak: 'Desempate', predict: 'Previsão', riddle: 'Enigma', reveal: 'Revelação', consequence: 'Consequência', event: 'Evento', defeat: 'Derrota', victory: 'Vitória' };
const POINTS = { vote: 'Participar', streak: 'Bônus consecutivo', prediction: 'Acertar previsão', clue: 'Encontrar pista', riddle: 'Resolver enigma', riddleFirst: 'Bônus 1º no enigma', challenge: 'Desafio especial' };
const PHASES = { idle: 'Aguardando', intro: 'Apresentação', predict: 'Previsão', vote: 'Votação', tiebreak: 'Desempate', riddle: 'Enigma', reveal: 'Revelação', consequence: 'Consequência', event: 'Evento surpresa', defeat: 'Derrota', victory: 'Vitória', paused: 'PAUSADO' };
const CHAT = { connected: 'Conectado', connecting: 'Conectando…', waiting: 'Aguardando', offline: 'Desconectado', error: 'Erro' };

$('gameUrl').value = location.origin + '/';
$('openGame').href = '/';
$('btnCopy').onclick = () => { $('gameUrl').select(); navigator.clipboard?.writeText($('gameUrl').value); $('btnCopy').textContent = 'Copiado!'; setTimeout(() => ($('btnCopy').textContent = 'Copiar'), 1500); };
$('btnConnect').onclick = () => cmd('connect', { username: $('ttUser').value, apiKey: $('apiKey').value });
$('btnDisconnect').onclick = () => cmd('disconnect');
$('btnStart').onclick = () => { if (confirm('Começar uma nova aventura agora? A atual será encerrada.')) cmd('start', { world: $('worldSel').value }); };
$('btnRestart').onclick = () => { if (confirm('Reiniciar a aventura atual do começo?')) cmd('restart'); };
$('btnPause').onclick = () => cmd('pause');
$('btnResume').onclick = () => cmd('resume');
$('btnSkip').onclick = () => cmd('skip');
$('btnReload').onclick = () => cmd('reloadScreens');
$('btnClearRank').onclick = () => { if (confirm('Apagar todos os pontos da sessão?')) cmd('clearRanking'); };
$('btnSend').onclick = () => { cmd('testMessage', { user: $('tUser').value || 'Teste', text: $('tText').value }); $('tText').value = ''; };
$('tText').onkeydown = (e) => { if (e.key === 'Enter') $('btnSend').click(); };
$('simOn').onchange = () => cmd('config', { simulation: { enabled: $('simOn').checked, users: +$('simUsers').value, rate: +$('simRate').value } });
$('simUsers').onchange = $('simRate').onchange = () => cmd('config', { simulation: { enabled: $('simOn').checked, users: +$('simUsers').value, rate: +$('simRate').value } });
$('demoOffline').onchange = () => cmd('config', { demoWhenOffline: $('demoOffline').checked });
$('btnHist').onclick = () => cmd('history');
$('btnSaveCfg').onclick = () => {
  const times = {}; for (const k of Object.keys(TIMES)) times[k] = Math.round(+$('t_' + k).value * 1000);
  const points = {}; for (const k of Object.keys(POINTS)) points[k] = Math.round(+$('p_' + k).value);
  cmd('config', { times, points, maxOptions: +$('cMaxOpt').value, challenges: $('cChallenges').checked, events: $('cEvents').checked, eventChance: +$('cEventChance').value / 100, predictions: $('cPredictions').checked, worldMode: $('cWorldMode').value, world: $('worldSel').value, quality: $('cQuality').value, sfx: $('cSfx').checked, music: $('cMusic').checked, musicVolume: +$('cMusicVol').value / 100, autoStart: $('cAutoStart').checked, autoConnect: $('cAutoConnect').checked });
  $('cfgMsg').textContent = 'Salvo! (vale a partir da próxima rodada)'; setTimeout(() => ($('cfgMsg').textContent = ''), 3000);
};

function fillConfig(c, worlds) {
  $('cfgTimes').innerHTML = Object.entries(TIMES).map(([k, l]) => `<label>${l} <input type="number" id="t_${k}" min="1" max="300" step="1" value="${Math.round((c.times[k] || 0) / 1000)}"></label>`).join('');
  $('cfgPoints').innerHTML = Object.entries(POINTS).map(([k, l]) => `<label>${l} <input type="number" id="p_${k}" min="0" max="1000" value="${c.points[k] ?? 0}"></label>`).join('');
  $('cMaxOpt').value = c.maxOptions; $('cChallenges').checked = c.challenges; $('cEvents').checked = c.events; $('cEventChance').value = Math.round(c.eventChance * 100);
  $('cPredictions').checked = c.predictions; $('cWorldMode').value = c.worldMode; $('cQuality').value = c.quality; $('cSfx').checked = c.sfx; $('cMusic').checked = c.music !== false; $('cMusicVol').value = Math.round((c.musicVolume ?? 0.6) * 100); $('cAutoStart').checked = c.autoStart; $('cAutoConnect').checked = c.autoConnect;
  $('worldSel').innerHTML = worlds.map((w) => `<option value="${w.id}">${w.name} (${w.scenes} cenas)</option>`).join('');
  $('worldSel').value = c.world;
  $('ttUser').value = c.tiktokUsername || ''; $('apiKey').value = c.eulerApiKey || '';
  $('simOn').checked = c.simulation.enabled; $('simUsers').value = c.simulation.users; $('simRate').value = c.simulation.rate; $('demoOffline').checked = c.demoWhenOffline;
}

net.on('_open', () => { $('conn').textContent = 'Painel conectado'; $('conn').className = 'chip ok'; cmd('history'); });
net.on('_close', () => { $('conn').textContent = 'Sem conexão com o jogo — o servidor está ligado?'; $('conn').className = 'chip bad'; });
net.on('denied', () => { const k = prompt('Senha do painel:'); if (k) { localStorage.setItem('ue_admin_key', k); location.reload(); } });
net.on('status', (m) => {
  last = m;
  if (!cfgLoaded) { fillConfig(m.config, m.worlds); cfgLoaded = true; }
  $('chatDot').className = 'dot ' + m.chat.status; $('chatStatus').textContent = CHAT[m.chat.status] || m.chat.status; $('chatDetail').textContent = m.chat.detail || '';
  $('chatStats').textContent = `Mensagens recebidas: ${m.chat.stats.messages} · duplicadas descartadas: ${m.chat.stats.duplicates} · conexões: ${m.chat.stats.connects}` + (m.simulation.running ? ` · MODO DE TESTE ATIVO (${m.simulation.users} fictícios)` : '');
  const g = m.game;
  $('gPhase').textContent = PHASES[g.phase] || g.phase; $('gWorld').textContent = g.world || '—'; $('gScene').textContent = g.scene || '—'; $('gChapter').textContent = g.chapter;
  $('gVotes').textContent = g.round ? `${g.round.total} (${Object.entries(g.round.counts).map(([k, v]) => `#${k}: ${v}`).join(' · ')})` : '—';
  $('gPeople').textContent = m.participants;
  $('gScreens').textContent = `${m.screens} tela(s) · ${m.perf.fps ? m.perf.fps + ' FPS (' + m.perf.quality + ')' : 'sem dados'}`;
  const s = g.stats; $('gStats').innerHTML = ['life:Vida', 'energy:Energia', 'courage:Coragem', 'coins:Moedas', 'danger:Perigo', 'progress:Progresso'].map((x) => { const [k, l] = x.split(':'); return `<span class="stat">${l}: <b>${s[k]}</b></span>`; }).join('');
  $('gInv').textContent = 'Inventário: ' + (g.inventory.length ? g.inventory.join(', ') : 'vazio');
  $('rank').innerHTML = m.ranking.map((r) => `<li><img src="${r.avatar || ''}" referrerpolicy="no-referrer" onerror="this.style.display='none'">${esc(r.name)} — <b>${r.points}</b></li>`).join('') || '<li class="muted">Ninguém pontuou ainda</li>';
  window._endsAt = g.round?.endsAt;
});
setInterval(() => { const e = window._endsAt; $('gTimer').textContent = e ? Math.max(0, Math.ceil((e - net.now()) / 1000)) + 's' : '—'; }, 300);
net.on('history', (m) => {
  const t = (x) => new Date(x).toLocaleTimeString('pt-BR');
  $('hDecisions').innerHTML = m.decisions.map((d) => `<li>${t(d.t)} · <b>${esc(d.scene)}</b> → ${esc(d.choice || '…')} ${d.votes !== undefined ? `<span class="muted">(${d.votes} votos${d.auto ? ', automática' : ''})</span>` : ''}</li>`).join('');
  $('hPoints').innerHTML = m.points.map((p) => `<li>${t(p.t)} · ${esc(p.name)} <b>+${p.pts}</b> <span class="muted">${esc(p.reason)}</span></li>`).join('');
  $('hChat').innerHTML = m.chat.map((c) => `<li>${t(c.t)} · <b>${esc(c.name)}</b>: ${esc(c.text)} <span class="muted">[${c.src}]</span></li>`).join('');
  $('hLogs').innerHTML = m.logs.slice().reverse().map((l) => `<li>${esc(l)}</li>`).join('');
});
setInterval(() => cmd('history'), 10000);
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
