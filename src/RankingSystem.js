// RankingSystem.js — pontuação individual da sessão, sequência de participação e histórico
export class RankingSystem {
  constructor() { this.scores = new Map(); this.lastMainRound = new Map(); this.mainRoundIndex = 0; this.history = []; this.prevTop = []; }
  ensure(u) {
    let s = this.scores.get(u.id);
    if (!s) { s = { id: u.id, name: u.name, avatar: u.avatar, points: 0, rounds: 0, streak: 0, best: 0 }; this.scores.set(u.id, s); }
    s.name = u.name || s.name; s.avatar = u.avatar || s.avatar;
    return s;
  }
  add(u, pts, reason) {
    if (!u || !pts) return;
    const s = this.ensure(u); s.points += pts;
    this.history.push({ t: Date.now(), id: u.id, name: s.name, pts, reason });
    if (this.history.length > 2000) this.history.splice(0, this.history.length - 2000);
  }
  /** Pontos de participação: uma vez por rodada principal, com bônus por rodadas consecutivas. */
  awardParticipation(users, cfg) {
    this.mainRoundIndex++;
    const idx = this.mainRoundIndex;
    for (const u of users) {
      const s = this.ensure(u);
      const consecutive = this.lastMainRound.get(u.id) === idx - 1;
      s.streak = consecutive ? s.streak + 1 : 1; s.best = Math.max(s.best, s.streak); s.rounds++;
      this.lastMainRound.set(u.id, idx);
      this.add(u, cfg.vote, 'Participou da votação');
      if (consecutive) this.add(u, cfg.streak, 'Votação consecutiva');
    }
  }
  top(n = 10) { return [...this.scores.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)).slice(0, n); }
  publicTop(n = 10) { return this.top(n).map((s) => ({ id: s.id, name: s.name, avatar: s.avatar, points: s.points, streak: s.streak })); }
  /** Detecta quem subiu no top 10 desde a última verificação. */
  rankChanges() {
    const now = this.top(10).map((s) => s.id);
    const ups = [];
    now.forEach((id, i) => { const before = this.prevTop.indexOf(id); if (before === -1 ? i < 3 : i < before && i < 5) ups.push({ id, pos: i + 1 }); });
    this.prevTop = now;
    return ups.slice(0, 3);
  }
  clear() { this.scores.clear(); this.lastMainRound.clear(); this.history = []; this.prevTop = []; this.mainRoundIndex = 0; }
  toJSON() { return { scores: [...this.scores.values()], last: [...this.lastMainRound], idx: this.mainRoundIndex, history: this.history.slice(-500) }; }
  load(d) {
    if (!d) return;
    this.scores = new Map((d.scores || []).map((s) => [s.id, s]));
    this.lastMainRound = new Map(d.last || []); this.mainRoundIndex = d.idx || 0; this.history = d.history || [];
    this.prevTop = this.top(10).map((s) => s.id);
  }
}
