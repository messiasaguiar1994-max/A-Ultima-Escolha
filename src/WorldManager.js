// WorldManager.js — mundos disponíveis e rotação entre aventuras
export class WorldManager {
  constructor(worlds) { this.list = worlds; this.index = -1; this.current = null; }
  get(id) { return this.list.find((w) => w.id === id); }
  set(id, index) { this.current = this.get(id); this.index = index ?? this.list.indexOf(this.current); }
  /** worldId explícito > modo fixo > aleatório > sequência */
  choose(worldId, cfg) {
    let w = worldId && this.get(worldId);
    if (!w && cfg.worldMode === 'fixed') w = this.get(cfg.world);
    if (!w && cfg.worldMode === 'random') { const pool = this.list.filter((x) => x !== this.current); w = pool[Math.floor(Math.random() * pool.length)]; }
    if (!w) {
      if (this.index < 0) { const first = this.get(cfg.world); this.index = first ? this.list.indexOf(first) : 0; }
      else this.index = (this.index + 1) % this.list.length;
      w = this.list[this.index];
    }
    this.current = w; this.index = this.list.indexOf(w);
    return w;
  }
  summary() { return this.list.map((w) => ({ id: w.id, name: w.name, hero: w.hero, scenes: w.nodes.length })); }
}
