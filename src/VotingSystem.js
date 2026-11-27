// VotingSystem.js — votação coletiva: 1 voto por pessoa por rodada, troca de voto substitui o anterior, sem duplicidade
const WORDS = { um: '1', uma: '1', dois: '2', duas: '2', tres: '3', 'três': '3', quatro: '4' };
/** Entende "1", "1️⃣", "111", "opção 2", "vou no 3", "dois"... Mensagens com números diferentes ("1 e 2") não contam. */
export function parseChoice(text, keys) {
  const t = String(text || '').normalize('NFKC').toLowerCase()
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{20E3}\u{200D}]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const word = t.replace(/^(?:op[cç][aã]o|opc|op|alternativa|n[uú]mero|voto)\s+/, '').replace(/[!.?,\s]+$/, '');
  if (WORDS[word]) return keys.includes(WORDS[word]) ? WORDS[word] : null;
  if (t.length > 30) return null;
  const runs = t.match(/\d+/g);
  if (!runs || runs.length !== 1 || !/^(\d)\1*$/.test(runs[0])) return null;
  const d = runs[0][0];
  return keys.includes(d) ? d : null;
}

export class VotingSystem {
  constructor() { this.round = null; }
  /** options: [{key:'1',...}] */
  open({ id, kind = 'vote', options, startsAt = Date.now(), endsAt, meta = {} }) {
    this.round = { id, kind, options, keys: options.filter((o) => !o.locked).map((o) => o.key), startsAt, endsAt, open: true, votes: new Map(), order: [], meta, changes: 0, rejected: 0 };
    return this.round;
  }
  get isOpen() { return !!this.round?.open; }
  /** Retorna null se a mensagem não é voto válido; senão {choice, changed, prev, first} */
  cast(user, text) {
    const r = this.round;
    if (!r || !r.open) return null;
    const choice = parseChoice(text, r.keys);
    if (!choice) { r.rejected++; return null; }
    const prev = r.votes.get(user.id);
    if (prev && prev.choice === choice) return { choice, changed: false, prev: choice, repeat: true };
    r.votes.set(user.id, { choice, t: Date.now() });
    r.order = r.order.filter((x) => x !== user.id); r.order.push(user.id);
    if (r.order.length > 400) r.order.splice(0, r.order.length - 400);
    if (prev) r.changes++;
    return { choice, changed: !!prev, prev: prev?.choice || null, first: !prev };
  }
  counts() {
    const c = {}; for (const k of this.round?.keys || []) c[k] = 0;
    for (const v of this.round?.votes.values() || []) c[v.choice] = (c[v.choice] || 0) + 1;
    return c;
  }
  get total() { return this.round?.votes.size || 0; }
  close() {
    const r = this.round; if (!r) return null;
    r.open = false;
    const counts = this.counts();
    let max = 0; for (const k of r.keys) max = Math.max(max, counts[k]);
    const winners = max > 0 ? r.keys.filter((k) => counts[k] === max) : [];
    const byKey = {}; for (const k of r.keys) byKey[k] = [];
    for (const [uid, v] of r.votes) byKey[v.choice].push(uid);
    return { id: r.id, kind: r.kind, counts, total: r.votes.size, winners, byKey, voters: [...r.votes.keys()], changes: r.changes, rejected: r.rejected };
  }
  recentVoters(users, n = 12) {
    const r = this.round; if (!r) return [];
    return r.order.slice(-n).map((id) => { const u = users.get(id); const v = r.votes.get(id); return u && v ? { id, name: u.name, avatar: u.avatar, choice: v.choice } : null; }).filter(Boolean);
  }
}
