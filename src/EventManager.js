// EventManager.js — eventos surpresa escolhidos conforme o contexto (mundo, cenário, atributos)
import { checkCond } from './StoryEngine.js';
export class EventManager {
  constructor(events) { this.events = events || []; this.recent = []; }
  reset() { this.recent = []; }
  pick(world, ctx, set) {
    const pool = this.events.filter((e) => (!e.worlds || e.worlds.includes(world.id)) && (!e.notWorlds || !e.notWorlds.includes(world.id))
      && (!e.outdoor || !(world.indoorSets || []).includes(set)) && checkCond(e.cond, ctx) && !this.recent.includes(e.id));
    if (!pool.length) return null;
    const total = pool.reduce((s, e) => s + (e.weight ?? 1), 0);
    let r = Math.random() * total, ev = pool[0];
    for (const e of pool) { r -= e.weight ?? 1; if (r <= 0) { ev = e; break; } }
    this.recent.push(ev.id); if (this.recent.length > 4) this.recent.shift();
    const flavor = ev.flavor?.[world.id] || {};
    return { ...ev, ...flavor };
  }
}
