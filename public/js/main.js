// main.js — inicialização da tela do jogo (a que vai para a transmissão)
import { SceneRenderer } from './scene/SceneRenderer.js';
import { Assets } from './scene/Assets.js';
import { Net } from './net.js';
import { UIManager } from './ui/UIManager.js';
import { AnimationManager } from './ui/AnimationManager.js';
import { SFX } from './sfx.js';
import { Music } from './music.js';

const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const ld = (p, t) => { $('ldFill').style.width = p + '%'; if (t) $('ldTxt').textContent = t; };

async function boot() {
  const net = q.get('mock') ? fakeNet() : new Net('game', q.get('key') || '');
  const ui = new UIManager(net);
  const quality = q.get('q') || localStorage.getItem('ue_quality') || 'medio';
  const R = new SceneRenderer($('scene3d'), { quality, viewOffset: 0.2 });
  const dir = new AnimationManager(R, ui, net);
  window.GAME = { R, ui, dir, net };
  ld(15, 'Carregando personagens…');
  await Assets.preload(['chars/Knight.glb', 'chars/Skeleton_Warrior.glb']);
  ld(60, 'Montando o cenário…');
  await R.loadSet('forest_crossroads', { seed: 1 });
  R.shot('main', { cut: true });
  ld(100, 'Pronto!');
  const loop = () => { requestAnimationFrame(loop); R.frame(); dir.frame(); };
  loop();
  setTimeout(() => $('loading').classList.add('hide'), 300);
  document.addEventListener('pointerdown', () => { SFX.play('pop'); Music.unlock(); }, { once: true });

  let last = null;
  net.on('hello', (m) => {
    dir.setCatalog(m.catalog || {});
    if (m.config?.quality && !q.get('q') && m.config.quality !== R.qualityName) R.setQuality(m.config.quality);
    SFX.set(m.config?.sfx !== false);
    Music.set(m.config?.music !== false, m.config?.musicVolume ?? 0.6);
    dir.apply(m.s, null); last = m.s;
  });
  net.on('state', (m) => { dir.apply(m.s, last); last = m.s; });
  net.on('vote', (m) => dir.onVote(m));
  net.on('fx', (m) => dir.onFx(m));
  net.on('config', (m) => {
    if (m.config.quality && !q.get('q') && m.config.quality !== R.qualityName) { R.setQuality(m.config.quality); localStorage.setItem('ue_quality', m.config.quality); }
    SFX.set(m.config.sfx !== false);
    Music.set(m.config.music !== false, m.config.musicVolume ?? 0.6);
  });
  net.on('reload', () => location.reload());
  net.on('_close', () => ui.setNet('offline', 'Reconectando ao servidor…'));
  net.on('_open', () => ui.setNet('connected', ''));
  // qualidade automática: se ficar travando (menos de 22 FPS por ~12s), baixa um nível
  let slow = 0;
  setInterval(() => {
    if (q.get('q')) return;
    const f = R.fps.value;
    slow = f < 22 ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 6 && R.qualityName !== 'leve') {
      const next = R.qualityName === 'alto' ? 'medio' : 'leve';
      R.setQuality(next); localStorage.setItem('ue_quality', next); slow = 0;
      console.info('Qualidade reduzida automaticamente para', next);
    }
  }, 2000);
  // relatório de desempenho para o painel
  setInterval(() => net.send?.({ t: 'perf', fps: Math.round(R.fps.value), quality: R.qualityName }), 5000);
  window.READY = true;
  if (q.get('mock')) setTimeout(() => { window.SHOT_READY = true; }, 4000);
}

/** Modo de visualização sem servidor (?mock=1) — usado para conferir o visual. */
function fakeNet() {
  const h = new Map();
  const n = {
    now: () => Date.now(), send() {}, on(t, f) { if (!h.has(t)) h.set(t, []); h.get(t).push(f); },
    emit(t, m) { for (const f of h.get(t) || []) f(m); },
  };
  const go = async () => {
    if (!window.READY) return setTimeout(go, 200);
    const { MOCK } = await import('./mock.js');
    MOCK(n, q.get('mock'));
  };
  go();
  return n;
}

boot();
