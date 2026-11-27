// Logger.js — registro de eventos e erros em logs/jogo-AAAA-MM-DD.log (+ memória para o painel)
import fs from 'node:fs';
import path from 'node:path';

export class Logger {
  constructor(dir) {
    this.dir = dir; this.buffer = []; this.listeners = new Set();
    try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  }
  file() { const d = new Date(); const s = d.toISOString().slice(0, 10); return path.join(this.dir, `jogo-${s}.log`); }
  write(level, msg, extra) {
    const line = `[${new Date().toLocaleString('pt-BR')}] ${level.toUpperCase()} ${msg}${extra ? ' ' + (extra instanceof Error ? extra.stack || extra.message : JSON.stringify(extra)) : ''}`;
    this.buffer.push(line); if (this.buffer.length > 300) this.buffer.shift();
    if (level !== 'debug') console.log(line);
    try { fs.appendFileSync(this.file(), line + '\n'); } catch {}
    for (const l of this.listeners) { try { l(line); } catch {} }
  }
  info(m, e) { this.write('info', m, e); }
  warn(m, e) { this.write('warn', m, e); }
  error(m, e) { this.write('error', m, e); }
  debug(m, e) { if (process.env.DEBUG) this.write('debug', m, e); }
  tail(n = 80) { return this.buffer.slice(-n); }
}
