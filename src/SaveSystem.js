// SaveSystem.js — salva o estado da aventura, ranking e configurações em data/*.json (escrita atômica)
import fs from 'node:fs';
import path from 'node:path';

export class SaveSystem {
  constructor(dir, log) { this.dir = dir; this.log = log; this.timers = new Map(); try { fs.mkdirSync(dir, { recursive: true }); } catch {} }
  p(name) { return path.join(this.dir, name + '.json'); }
  load(name, fallback = null) {
    try { return JSON.parse(fs.readFileSync(this.p(name), 'utf8')); }
    catch (e) {
      if (e.code !== 'ENOENT') { this.log?.warn(`Arquivo ${name}.json corrompido; usando padrão`, e.message); try { fs.renameSync(this.p(name), this.p(name) + '.bad'); } catch {} }
      return fallback;
    }
  }
  saveNow(name, data) {
    try {
      const tmp = this.p(name) + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data));
      fs.renameSync(tmp, this.p(name));
    } catch (e) { this.log?.error(`Falha ao salvar ${name}`, e); }
  }
  /** Salva no máximo a cada `ms` milissegundos por arquivo. */
  save(name, getData, ms = 1500) {
    if (this.timers.has(name)) return;
    this.timers.set(name, setTimeout(() => { this.timers.delete(name); this.saveNow(name, getData()); }, ms));
  }
  flush(map) { for (const [name, get] of Object.entries(map)) { clearTimeout(this.timers.get(name)); this.timers.delete(name); this.saveNow(name, get()); } }
}
