// InventorySystem.js — mochila do herói (até 6 itens com utilidade real)
export const MAX_SLOTS = 6;
export class InventorySystem {
  constructor(catalog) { this.catalog = catalog; this.items = []; }
  has(id) { return this.items.includes(id); }
  count() { return this.items.length; }
  /** Adiciona; se a mochila estiver cheia, troca o item de menor valor (devolve o descartado). */
  add(id) {
    if (!this.catalog[id]) return { ok: false };
    if (this.items.length < MAX_SLOTS) { this.items.push(id); return { ok: true }; }
    const cheapest = [...this.items].sort((a, b) => (this.catalog[a].value || 1) - (this.catalog[b].value || 1))[0];
    if ((this.catalog[cheapest].value || 1) > (this.catalog[id].value || 1)) return { ok: false, full: true };
    this.remove(cheapest); this.items.push(id);
    return { ok: true, dropped: cheapest };
  }
  remove(id) { const i = this.items.indexOf(id); if (i >= 0) { this.items.splice(i, 1); return true; } return false; }
  removeRandom(exclude = []) { const c = this.items.filter((x) => !exclude.includes(x)); if (!c.length) return null; const id = c[Math.floor(Math.random() * c.length)]; this.remove(id); return id; }
  clear() { this.items = []; }
  toJSON() { return [...this.items]; }
}
