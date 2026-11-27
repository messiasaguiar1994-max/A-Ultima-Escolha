// music.js — trilha sonora gerada na hora (sem arquivos, sem direitos autorais).
// Cada mundo tem o seu estilo; na votação a música acelera e fica mais tensa.
let ctx = null, out = null, padBus = null, padFilter = null, sendBus = null, noiseBuf = null;
let enabled = false, volume = 0.6, timer = null;
let style = null, worldId = null, mood = 'calm';
let nextTime = 0, step = 0, bar = 0, motif = null, motifBar = -1;

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// padrões de bateria: 16 passos por compasso; x = forte, o = fraco
const D = (k, s, h, t = '') => ({ k, s, h, t });
const STYLES = {
  medieval: {
    root: 50, scale: [0, 2, 3, 5, 7, 9, 10], prog: [0, 6, 5, 6], bpm: 96,
    pad: { wave: 'sawtooth', cut: 900, vol: 0.05 }, bass: { wave: 'triangle', vol: 0.22 },
    arp: { wave: 'triangle', oct: 12, mode: 'updown', vol: 0.07, dec: 0.35 }, lead: { wave: 'square', oct: 24, vol: 0.035, dec: 0.3 },
    calm: D('x.......x.......', '', '....o.......o...', '......o.......o.'), tense: D('x...x...x...x...', '....x.......x...', 'o.o.o.o.o.o.o.o.', '..........o.o.oo'),
  },
  terror: {
    root: 45, scale: [0, 1, 3, 5, 7, 8, 10], prog: [0, 1, 0, 5], bpm: 66,
    pad: { wave: 'sawtooth', cut: 420, vol: 0.06 }, bass: { wave: 'sine', vol: 0.3 },
    arp: { wave: 'sine', oct: 24, mode: 'random', vol: 0.05, dec: 1.2, every: 4 }, lead: { wave: 'sine', oct: 36, vol: 0.03, dec: 1.4, sparse: true },
    calm: D('x..x............', '', '', ''), tense: D('x..x....x..x....', '', '..o...o...o...o.', '............o.o.'),
  },
  sobrevivencia: {
    root: 52, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 2, 6], bpm: 104,
    pad: { wave: 'triangle', cut: 800, vol: 0.06 }, bass: { wave: 'triangle', vol: 0.24 },
    arp: { wave: 'triangle', oct: 12, mode: 'up', vol: 0.06, dec: 0.25, every: 2 }, lead: { wave: 'triangle', oct: 24, vol: 0.05, dec: 0.4 },
    calm: D('x.....x...x.....', '', '', '....o.......o..o'), tense: D('x..x..x.x..x..x.', '....x.......x...', 'o.o.o.o.o.o.o.o.', '..o...o.oo..o.oo'),
  },
  futurista: {
    root: 48, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 3, 5, 4], bpm: 116,
    pad: { wave: 'sawtooth', cut: 1400, vol: 0.045 }, bass: { wave: 'sawtooth', vol: 0.13, eighths: true },
    arp: { wave: 'square', oct: 12, mode: 'up', vol: 0.04, dec: 0.18, every: 1 }, lead: { wave: 'sawtooth', oct: 24, vol: 0.03, dec: 0.35 },
    calm: D('x.......x.......', '....o.......o...', '..o...o...o...o.'), tense: D('x...x...x...x...', '....x.......x...', 'oxoxoxoxoxoxoxox'),
  },
  misterio: {
    root: 50, scale: [0, 2, 3, 5, 7, 8, 11], prog: [0, 3, 4, 0], bpm: 84,
    pad: { wave: 'triangle', cut: 700, vol: 0.06 }, bass: { wave: 'triangle', vol: 0.22, walk: true },
    arp: { wave: 'triangle', oct: 12, mode: 'random', vol: 0.07, dec: 0.15, every: 2 }, lead: { wave: 'sine', oct: 24, vol: 0.05, dec: 0.5 },
    calm: D('x.......x.......', '', '..o...o...o...o.'), tense: D('x.....x.x.......', '....o.......o...', 'o.o.o.o.o.o.o.o.'),
  },
  fantasia: {
    root: 53, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 1, 5, 4], bpm: 92,
    pad: { wave: 'triangle', cut: 1600, vol: 0.06 }, bass: { wave: 'sine', vol: 0.25 },
    arp: { wave: 'sine', oct: 24, mode: 'updown', vol: 0.07, dec: 0.6, every: 1 }, lead: { wave: 'triangle', oct: 24, vol: 0.06, dec: 0.6 },
    calm: D('x.......x.......', '', '....o.......o...'), tense: D('x...x...x...x...', '....x.......x...', 'o.o.o.o.o.o.o.o.', '..............oo'),
  },
  pos_apocaliptico: {
    root: 52, scale: [0, 1, 3, 5, 7, 8, 10], prog: [0, 1, 6, 0], bpm: 100,
    pad: { wave: 'sawtooth', cut: 600, vol: 0.05 }, bass: { wave: 'sawtooth', vol: 0.14, eighths: true },
    arp: { wave: 'square', oct: 12, mode: 'up', vol: 0.035, dec: 0.2, every: 2 }, lead: { wave: 'sawtooth', oct: 12, vol: 0.03, dec: 0.5 },
    calm: D('x.......x.x.....', '....o.......o...', ''), tense: D('x.x...x.x.x...x.', '....x.......x...', 'o.o.o.o.o.o.o.o.'),
  },
  comedia: {
    root: 48, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 3, 4, 0], bpm: 126,
    pad: null, bass: { wave: 'triangle', vol: 0.26, oompah: true },
    arp: { wave: 'square', oct: 12, mode: 'stab', vol: 0.04, dec: 0.12 }, lead: { wave: 'sine', oct: 24, vol: 0.07, dec: 0.2 },
    calm: D('x.......x.......', '....o.......o...', ''), tense: D('x...x...x...x...', '....x.......x...', 'o.o.o.o.o.o.o.o.'),
  },
};

const MOODS = { // como cada fase do jogo soa
  intro: 'calm', consequence: 'calm', reveal: 'calm', event: 'calm', idle: 'calm',
  vote: 'tense', predict: 'tense', riddle: 'tense', tiebreak: 'urgent',
  defeat: 'low', victory: 'win',
};

function setup() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(ctx.destination);
  out = ctx.createGain(); out.gain.value = 0; out.connect(comp);
  padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 900; padFilter.Q.value = 0.7;
  padBus = ctx.createGain(); padBus.connect(padFilter); padFilter.connect(out);
  // eco (dá espaço às notas, como num salão)
  const delay = ctx.createDelay(1.5), fb = ctx.createGain(), wet = ctx.createGain(), lp = ctx.createBiquadFilter();
  delay.delayTime.value = 0.42; fb.gain.value = 0.32; wet.gain.value = 0.35; lp.type = 'lowpass'; lp.frequency.value = 2400;
  sendBus = ctx.createGain(); sendBus.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(wet); wet.connect(out);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}

function note(midi, t, dur, wave, vol, { dest = out, send = 0, attack = 0.005, detune = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave; o.frequency.value = mtof(midi); if (detune) o.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(sendBus); }
  o.start(t); o.stop(t + dur + 0.05);
}
function hit(t, kind, vol) {
  if (kind === 'k') { // bumbo
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.32); return;
  }
  if (kind === 't') { // tambor grave (tom)
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(95, t + 0.18);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.27); return;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf;
  if (kind === 's') { f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8; } else { f.type = 'highpass'; f.frequency.value = 7000; }
  const len = kind === 's' ? 0.18 : 0.05;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02);
}

const deg = (st, d, oct = 0) => { const n = st.scale.length; const o = Math.floor(d / n); return st.root + st.scale[((d % n) + n) % n] + 12 * o + oct; };
const chordOf = (st, b) => { const r = st.prog[b % st.prog.length]; return [r, r + 2, r + 4]; };

function newMotif() { // pequena melodia que se repete (fica na cabeça)
  const m = []; let d = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < 8; i++) {
    if (i && Math.random() < 0.3) { m.push(null); continue; }
    d += [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]; d = Math.max(0, Math.min(9, d)); m.push(d);
  }
  return m;
}

function scheduleStep(t) {
  const st = style; if (!st) return;
  const s16 = step % 16, b = bar, m = mood;
  const tense = m === 'tense' || m === 'urgent', low = m === 'low';
  const spb = 60 / tempo() / 4; // duração de 1 passo
  const ch = chordOf(st, b);
  // fundo (pad) a cada compasso
  if (s16 === 0 && st.pad) {
    padFilter.frequency.setTargetAtTime(st.pad.cut * (tense ? 1.5 : m === 'win' ? 1.8 : low ? 0.6 : 1), t, 0.4);
    for (const d of ch) for (const det of [-7, 7]) note(deg(st, d, -12), t, spb * 16 + 0.4, st.pad.wave, st.pad.vol, { dest: padBus, attack: 0.5, detune: det });
  }
  if (low) { if (s16 === 0) note(deg(st, ch[0], -24), t, spb * 16, 'sine', 0.2, { attack: 0.3 }); return; }
  // baixo
  const bs = st.bass;
  if (bs) {
    let play = false, d = ch[0];
    if (bs.oompah) { play = s16 % 4 === 0; if (s16 % 8 === 4) d = ch[2] - 7; }
    else if (bs.eighths) play = tense ? s16 % 2 === 0 : s16 % 4 === 0;
    else if (bs.walk) { play = s16 % 4 === 0; d = ch[0] + [0, 2, 4, 5][s16 / 4 | 0]; }
    else play = tense ? (s16 % 4 === 0 || s16 === 6 || s16 === 14) : (s16 === 0 || s16 === 8);
    if (play) note(deg(st, d, -24), t, spb * (bs.eighths ? 1.6 : 3.5), bs.wave, bs.vol, { attack: 0.01 });
  }
  // arpejo
  const ar = st.arp;
  const every = Math.max(1, (ar.every || 2) / (tense ? 2 : 1));
  if (ar.mode === 'stab') {
    if (s16 % 8 === 4 || (tense && s16 % 4 === 2)) for (const d of ch) note(deg(st, d, ar.oct), t, ar.dec, ar.wave, ar.vol);
  } else if (s16 % every === 0) {
    const i = (s16 / every) | 0;
    let d;
    if (ar.mode === 'up') d = ch[i % 3] + 7 * ((i / 3 | 0) % 2);
    else if (ar.mode === 'updown') { const seq = [0, 1, 2, 3, 2, 1]; const k = seq[i % 6]; d = k === 3 ? ch[0] + 7 : ch[k]; }
    else d = ch[Math.floor(Math.random() * 3)] + (Math.random() < 0.3 ? 7 : 0);
    if (!(ar.every >= 4 && Math.random() < 0.4)) note(deg(st, d, ar.oct), t, ar.dec, ar.wave, ar.vol * (s16 % 4 === 0 ? 1 : 0.75), { send: 0.6 });
  }
  // melodia: aparece em metade dos compassos, mais vezes na vitória
  if (b !== motifBar && s16 === 0 && b % 8 === 0) { motif = newMotif(); motifBar = b; }
  const melodyOn = m === 'win' || (b % 4 >= 2);
  if (melodyOn && motif && s16 % 2 === 0) {
    const md = motif[s16 / 2];
    if (md !== null && md !== undefined && !(st.lead.sparse && Math.random() < 0.5)) {
      note(deg(st, md + (b % 2 ? 0 : 0), st.lead.oct - 12), t, st.lead.dec + (tense ? 0 : 0.15), st.lead.wave, st.lead.vol * (m === 'win' ? 1.4 : 1), { send: 0.5, attack: 0.02 });
    }
  }
  // bateria
  const dr = tense || m === 'win' ? st.tense : st.calm;
  const pick = (p) => (p && p[s16] !== '.' && p[s16] ? (p[s16] === 'x' ? 1 : 0.5) : 0);
  let v;
  if ((v = pick(dr.k))) hit(t, 'k', 0.5 * v);
  if ((v = pick(dr.s))) hit(t, 's', 0.22 * v);
  if ((v = pick(dr.h))) hit(t, 'h', 0.07 * v);
  if ((v = pick(dr.t))) hit(t, 't', 0.3 * v);
  if (m === 'urgent' && s16 % 2 === 1) hit(t, 'h', 0.05); // desempate: mais agitado
}

function tempo() { const b = style?.bpm || 100; return mood === 'urgent' ? b * 1.25 : mood === 'tense' ? b * 1.12 : mood === 'low' ? b * 0.8 : b; }

function tick() {
  if (!ctx || !style) return;
  if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.05; // voltou do segundo plano
  while (nextTime < ctx.currentTime + 0.3) {
    try { scheduleStep(nextTime); } catch { /* ignora */ }
    nextTime += 60 / tempo() / 4;
    step++; if (step % 16 === 0) bar++;
  }
}

function applyVolume() { if (out) out.gain.setTargetAtTime(enabled ? 0.55 * volume : 0, ctx.currentTime, 0.4); }

export const Music = {
  /** liga/desliga; volume de 0 a 1 */
  set(on, vol) {
    enabled = !!on; if (vol !== undefined) volume = Math.max(0, Math.min(1, vol));
    if (enabled && !setup()) return;
    if (!ctx) return;
    if (enabled) { if (ctx.state === 'suspended') ctx.resume(); if (!timer) { nextTime = ctx.currentTime + 0.1; timer = setInterval(tick, 50); } }
    applyVolume();
    if (!enabled && timer) setTimeout(() => { if (!enabled) { clearInterval(timer); timer = null; } }, 1500);
  },
  get on() { return enabled; },
  /** chamado a cada atualização do jogo: escolhe o estilo do mundo e o clima da fase */
  update(s) {
    const w = s?.world?.id; const nw = STYLES[w] || STYLES.medieval;
    if (w !== worldId) { worldId = w; style = nw; motifBar = -1; bar = 0; step = 0; }
    mood = MOODS[s?.phase] || 'calm';
    if (s?.paused) mood = 'low';
  },
  /** o navegador só deixa tocar som depois de um toque na tela */
  unlock() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
};
