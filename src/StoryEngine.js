// StoryEngine.js — motor narrativo: escolhe cenas, libera opções por condição, resolve consequências e evita repetição
export function checkCond(c, ctx) {
  if (!c) return true;
  const { stats, inv } = ctx;
  if (Array.isArray(c)) return c.every((x) => checkCond(x, ctx));
  if (c.item && !inv.has(c.item)) return false;
  if (c.anyItem && !c.anyItem.some((i) => inv.has(i))) return false;
  if (c.noItem && inv.has(c.noItem)) return false;
  if (c.hasItems && inv.count() < c.hasItems) return false;
  for (const k of ['life', 'energy', 'courage', 'coins', 'danger', 'progress']) {
    if (c[k] !== undefined && stats.get(k) < c[k]) return false;
    if (c[k + 'Below'] !== undefined && stats.get(k) >= c[k + 'Below']) return false;
  }
  if (c.flag && !ctx.flags.has(c.flag)) return false;
  if (c.noFlag && ctx.flags.has(c.noFlag)) return false;
  if (c.chance !== undefined && Math.random() > c.chance) return false;
  return true;
}

function weighted(list, w = (x) => x.w ?? 1) {
  const total = list.reduce((s, x) => s + Math.max(0, w(x)), 0);
  if (total <= 0) return list[Math.floor(Math.random() * list.length)];
  let r = Math.random() * total;
  for (const x of list) { r -= Math.max(0, w(x)); if (r <= 0) return x; }
  return list[list.length - 1];
}

export class StoryEngine {
  constructor(log) { this.log = log; this.recent = []; this.seen = new Map(); this.done = new Set(); }
  reset() { this.recent = []; this.seen = new Map(); this.done = new Set(); }

  /** Lista de opções visíveis de uma cena (requisitos cumpridos, custo pagável, limite configurado). */
  availableOptions(node, ctx, maxOptions = 3) {
    const opts = (node.options || []).map((o, i) => ({ o, i })).filter(({ o }) => checkCond(o.req, ctx) && (!o.cost || checkCond(o.cost, ctx)));
    // opções especiais (liberadas por item) têm prioridade quando é preciso cortar
    opts.sort((a, b) => (b.o.req ? 1 : 0) - (a.o.req ? 1 : 0) || a.i - b.i);
    let chosen = opts.slice(0, Math.max(2, maxOptions)).sort((a, b) => a.i - b.i);
    if (chosen.length < 2) {
      chosen.push({ o: FALLBACK_OPTIONS[0], i: 90 }, { o: FALLBACK_OPTIONS[1], i: 91 });
      chosen = chosen.slice(0, Math.max(2, maxOptions));
    }
    return chosen.map(({ o, i }, k) => ({ ...o, key: String(k + 1), index: i }));
  }

  /** Escolhe a consequência de uma opção: resultados com condição cumprida (if) têm prioridade. */
  resolve(option, ctx) {
    const outs = option.outcomes || [{ text: option.text || 'O herói segue em frente.' }];
    const special = outs.filter((o) => o.if && checkCond(o.if, ctx));
    const pool = special.length ? special : outs.filter((o) => !o.if);
    return { ...weighted(pool.length ? pool : outs) };
  }

  /** Próxima cena: forçada (next), chefe/final por progresso, ou sorteio ponderado sem repetição. */
  pickNext(world, ctx, forcedId) {
    const byId = (id) => world.nodes.find((n) => n.id === id) || ctx.shared?.find((n) => n.id === id);
    if (forcedId) { const n = byId(forcedId); if (n) return this.mark(n); this.log?.warn(`Cena "${forcedId}" não existe — sorteando outra`); }
    const p = ctx.stats.get('progress');
    if (world.boss && (p >= 100 || p >= 85) && this.recent[this.recent.length - 1] !== world.boss.id) return this.mark(world.boss);
    const all = [...world.nodes, ...(ctx.shared || []).map((n) => ({ ...n, shared: true }))];
    let pool = all.filter((n) => !n.tags?.includes('start') || p < 5)
      .filter((n) => (n.min ?? 0) <= p && p <= (n.max ?? 100))
      .filter((n) => !(n.once && this.done.has(n.id)))
      .filter((n) => !this.recent.includes(n.id))
      .filter((n) => checkCond(n.cond, ctx))
      .filter((n) => !n.followUp);
    if (p < 5) { const starts = pool.filter((n) => n.tags?.includes('start')); if (starts.length) pool = starts; }
    if (!pool.length) pool = all.filter((n) => !n.followUp && !n.tags?.includes('start') && !this.recent.slice(-2).includes(n.id));
    if (!pool.length) pool = all;
    const n = weighted(pool, (x) => (x.weight ?? 1) * (x.shared ? 0.45 : 1) / (1 + 2.5 * (this.seen.get(x.id) || 0)));
    return this.mark(n);
  }
  mark(n) {
    this.recent.push(n.id); if (this.recent.length > 6) this.recent.shift();
    this.seen.set(n.id, (this.seen.get(n.id) || 0) + 1);
    this.done.add(n.id);
    return n;
  }
  toJSON() { return { recent: this.recent, seen: [...this.seen], done: [...this.done] }; }
  load(d) { if (!d) return; this.recent = d.recent || []; this.seen = new Map(d.seen || []); this.done = new Set(d.done || []); }
}

export const FALLBACK_OPTIONS = [
  { label: 'Seguir em frente', desc: 'Continuar a jornada com cuidado', outcomes: [{ text: 'O herói respira fundo e segue em frente, atento a cada som.', energy: -3, progress: 4 }] },
  { label: 'Descansar um pouco', desc: 'Recuperar o fôlego', outcomes: [{ text: 'Uma pausa rápida devolve as forças ao herói.', energy: 15, anim: 'sad', after: 'standUp' }] },
];
