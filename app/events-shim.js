// EventEmitter mínimo para o motor do jogo rodar dentro do aplicativo
export class EventEmitter {
  constructor() { this._h = new Map(); }
  on(t, f) { if (!this._h.has(t)) this._h.set(t, []); this._h.get(t).push(f); return this; }
  emit(t, ...a) { for (const f of this._h.get(t) || []) f(...a); return true; }
  removeAllListeners() { this._h.clear(); }
}
