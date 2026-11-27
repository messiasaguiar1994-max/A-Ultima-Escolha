// sfx.js — efeitos sonoros sintetizados na hora (sem arquivos, sem direitos autorais)
let ctx = null, master = null, enabled = true, lastPop = 0;
function ac() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur = 0.15, type = 'sine', vol = 0.3, when = 0, slide = 0) {
  const c = ac(), t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur = 0.3, vol = 0.2, when = 0, lp = 800) {
  const c = ac(), t = c.currentTime + when, b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'lowpass'; f.frequency.value = lp; g.gain.value = vol; s.buffer = b; s.connect(f); f.connect(g); g.connect(master); s.start(t);
}
export const SFX = {
  set(on) { enabled = !!on; },
  play(name) {
    if (!enabled) return;
    try {
      switch (name) {
        case 'open': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.18, i * 0.07)); break;
        case 'pop': { const n = performance.now(); if (n - lastPop < 90) return; lastPop = n; tone(880 + Math.random() * 200, 0.08, 'sine', 0.12, 0, 1.5); break; }
        case 'tick': tone(1200, 0.05, 'square', 0.06); break;
        case 'close': tone(392, 0.35, 'triangle', 0.2, 0, 0.5); break;
        case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, 'triangle', 0.18, i * 0.09)); break;
        case 'item': [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.3, 'sine', 0.14, i * 0.06)); break;
        case 'coin': tone(1568, 0.08, 'square', 0.08); tone(2093, 0.2, 'square', 0.08, 0.07); break;
        case 'hurt': noise(0.35, 0.35, 0, 600); tone(140, 0.3, 'sawtooth', 0.15, 0, 0.5); break;
        case 'heal': [659, 784, 988].forEach((f, i) => tone(f, 0.35, 'sine', 0.12, i * 0.1)); break;
        case 'event': tone(220, 0.6, 'sawtooth', 0.08, 0, 2); tone(330, 0.6, 'triangle', 0.1, 0.15, 1.5); break;
        case 'defeat': [392, 349, 311, 262].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, i * 0.22)); break;
        case 'victory': [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.16, i * 0.12)); break;
        case 'rank': tone(784, 0.12, 'sine', 0.1); tone(1175, 0.2, 'sine', 0.1, 0.1); break;
        case 'whoosh': noise(0.5, 0.15, 0, 2200); break;
      }
    } catch { /* áudio indisponível */ }
  },
};
