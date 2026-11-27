// net.js — conexão WebSocket com o servidor do jogo, com reconexão automática
export class Net {
  constructor(role = 'game', key = '') {
    this.role = role; this.key = key; this.handlers = new Map(); this.offset = 0; this.connected = false; this.retry = 0; this.pending = [];
    this.connect();
  }
  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws?role=${this.role}&key=${encodeURIComponent(this.key)}`);
    this.ws = ws;
    ws.onopen = () => { this.connected = true; this.retry = 0; this.emit('_open'); };
    ws.onclose = () => {
      this.connected = false; this.emit('_close');
      const wait = Math.min(8000, 800 * 2 ** this.retry++);
      setTimeout(() => this.connect(), wait);
    };
    ws.onerror = () => {};
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.serverNow) this.offset = m.serverNow - Date.now();
      this.emit(m.t, m);
    };
  }
  now() { return Date.now() + this.offset; }
  on(t, fn) {
    if (!this.handlers.has(t)) this.handlers.set(t, []);
    this.handlers.get(t).push(fn);
    // entrega mensagens que chegaram antes de a tela estar pronta (ex.: 'hello')
    const keep = [];
    for (const [pt, pm] of this.pending) { if (pt === t) { try { fn(pm); } catch (e) { console.error(e); } } else keep.push([pt, pm]); }
    this.pending = keep;
  }
  emit(t, m) {
    const hs = this.handlers.get(t);
    if (!hs || !hs.length) { if (t !== '_open' && t !== '_close') { this.pending.push([t, m]); if (this.pending.length > 50) this.pending.shift(); } return; }
    for (const fn of hs) { try { fn(m); } catch (e) { console.error(e); } }
  }
  send(obj) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(obj)); }
}
