// CharacterStats.js — atributos do protagonista com limites seguros
export const STAT_KEYS = ['life', 'energy', 'courage', 'coins', 'danger', 'progress'];
const LIMITS = { life: [0, 100], energy: [0, 100], courage: [0, 100], coins: [0, 9999], danger: [0, 100], progress: [0, 100] };
export class CharacterStats {
  constructor() { this.reset(); }
  reset(base = {}) { this.v = { life: 100, energy: 100, courage: 50, coins: 10, danger: 10, progress: 0, ...base }; }
  get(k) { return this.v[k]; }
  /** Aplica alterações e devolve o que realmente mudou. */
  apply(fx = {}) {
    const changed = {};
    for (const k of STAT_KEYS) {
      if (typeof fx[k] !== 'number' || !fx[k]) continue;
      const [lo, hi] = LIMITS[k];
      const before = this.v[k];
      this.v[k] = Math.max(lo, Math.min(hi, Math.round(before + fx[k])));
      if (this.v[k] !== before) changed[k] = this.v[k] - before;
    }
    return changed;
  }
  set(k, val) { const [lo, hi] = LIMITS[k]; this.v[k] = Math.max(lo, Math.min(hi, Math.round(val))); }
  get dead() { return this.v.life <= 0; }
  toJSON() { return { ...this.v }; }
}
