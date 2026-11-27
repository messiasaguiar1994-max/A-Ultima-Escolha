// SimulatedChat.js — modo de teste: espectadores fictícios com avatares, votos, trocas de voto, spam e mensagens aleatórias
import { EventEmitter } from 'node:events';

const FIRST = ['Ana', 'Bia', 'Carol', 'Duda', 'Gabi', 'Lara', 'Malu', 'Nina', 'Rafa', 'Sofia', 'Yasmin', 'Lívia', 'Clara', 'Júlia', 'Pedro', 'João', 'Lucas', 'Mateus', 'Thiago', 'Davi', 'Enzo', 'Caio', 'Igor', 'Kauã', 'Léo', 'Miguel', 'Nando', 'Otávio', 'Paulo', 'Vini'];
const SUF = ['', '_gamer', '.oficial', '77', '_rpg', '✨', 'zinha', '_br', '2026', '_dark', '.lima', '_fã', 'tv', '_ofc'];
const CHAT = ['vamos!!', 'kkkkk', 'boa', 'que medo', 'vai herói', 'nãooo', 'primeira vez aqui', 'amei essa live', 'quero ver o dragão', 'olá', 'top', '🔥🔥', 'socorro', 'aiai'];

export class SimulatedChat extends EventEmitter {
  constructor() { super(); this.users = []; this.timer = null; this.ctx = null; this.rate = 1; }
  makeUsers(n) {
    this.users = [];
    for (let i = 0; i < n; i++) {
      const name = FIRST[i % FIRST.length] + SUF[(i * 7) % SUF.length] + (i >= FIRST.length ? String(i) : '');
      this.users.push({ id: 'sim_' + i, uniqueId: name.toLowerCase().replace(/[^a-z0-9_.]/g, ''), name, avatar: `/avatar/sim/${i}.svg`, bias: Math.random(), loyal: Math.random() > 0.3 });
    }
  }
  /** ctx: função que devolve { keys:['1','2','3'], kind, answers } da rodada atual */
  start({ users = 40, rate = 1.2, context }) {
    this.stop(); this.makeUsers(users); this.rate = rate; this.ctx = context;
    const tick = () => {
      this.timer = setTimeout(tick, Math.max(60, 1000 / Math.max(0.2, this.rate) * (0.4 + Math.random() * 1.2)));
      this.step();
    };
    tick();
  }
  stop() { clearTimeout(this.timer); this.timer = null; }
  get running() { return !!this.timer; }
  step() {
    const ctx = this.ctx?.() || {};
    const u = this.users[Math.floor(Math.random() * this.users.length)];
    if (!u) return;
    let text;
    const r = Math.random();
    if (ctx.kind === 'riddle' && ctx.answers?.length) {
      text = r < 0.12 ? ctx.answers[0] : ['fogo', 'água', 'sombra', 'tempo', 'vento', 'eco', 'mapa', 'lua', 'nada'][Math.floor(Math.random() * 9)];
    } else if (ctx.keys?.length) {
      if (r < 0.08) text = CHAT[Math.floor(Math.random() * CHAT.length)];
      else if (r < 0.11) text = 'opção 9';
      else {
        // escolha com preferência pessoal (simula maioria e empates ocasionais)
        const k = ctx.keys;
        const idx = u.loyal ? Math.floor(u.bias * k.length) : Math.floor(Math.random() * k.length);
        text = k[Math.min(k.length - 1, idx)];
        if (Math.random() < 0.1) text += '!!';
      }
    } else text = CHAT[Math.floor(Math.random() * CHAT.length)];
    this.emit('chat', { id: u.id, uniqueId: u.uniqueId, name: u.name, avatar: u.avatar, text, msgId: 'sim' + Date.now() + Math.random(), time: Date.now() });
  }
}

/** Avatar de teste (SVG) com cor e iniciais. */
export function simAvatarSvg(i) {
  const cols = ['#e2557a', '#4f8cff', '#2fbf8f', '#f2a33a', '#9b6bff', '#ff6b4a', '#19b5c9', '#c9488f'];
  const c = cols[i % cols.length], c2 = cols[(i * 3 + 1) % cols.length];
  const L = FIRST[i % FIRST.length][0];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="96" height="96" fill="url(#g)"/><circle cx="48" cy="38" r="18" fill="#fff" opacity=".9"/><path d="M14 96c4-22 18-32 34-32s30 10 34 32z" fill="#fff" opacity=".9"/><text x="48" y="45" font-family="Arial" font-weight="900" font-size="20" text-anchor="middle" fill="${c}">${L}</text></svg>`;
}
