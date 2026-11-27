// ParticipantManager.js — cadastro dos espectadores da sessão (nome, foto, atividade)
export class ParticipantManager {
  constructor() { this.users = new Map(); }
  upsert(ev) {
    let u = this.users.get(ev.id);
    if (!u) { u = { id: ev.id, uniqueId: ev.uniqueId, name: ev.name, avatar: ev.avatar, firstSeen: Date.now(), lastSeen: 0, messages: 0 }; this.users.set(ev.id, u); }
    if (ev.name) u.name = ev.name;
    if (ev.avatar) u.avatar = ev.avatar;
    if (ev.uniqueId) u.uniqueId = ev.uniqueId;
    u.lastSeen = Date.now(); u.messages++;
    return u;
  }
  get(id) { return this.users.get(id); }
  public(u) { return u ? { id: u.id, name: u.name, avatar: u.avatar } : null; }
  get count() { return this.users.size; }
  /** Limpa quem não aparece há muito tempo (controle de memória em lives longas). */
  prune(maxAgeMs = 3 * 3600 * 1000, keep = new Set()) {
    const now = Date.now();
    for (const [id, u] of this.users) if (now - u.lastSeen > maxAgeMs && !keep.has(id)) this.users.delete(id);
  }
}
