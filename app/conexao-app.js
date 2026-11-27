// Conversa com o servidor no Render, que lê a live do TikTok e repassa os comentários.
function limpar(s) {
  s = String(s || '').trim().replace(/\/+$/, '');
  if (s && !/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s;
}

export class ConexaoApp {
  constructor(getServidor) {
    this.getServidor = getServidor;
    this.ws = null; this.quer = false; this.falhas = 0; this.timer = null; this.usuario = '';
    this.onChat = () => {}; this.onStatus = () => {};
    this.vistos = new Set();
  }
  get servidor() { return limpar(this.getServidor()); }
  avisar(estado, texto) { this.estado = estado; this.onStatus({ estado, texto }); }
  foto(url) { return url && this.servidor ? `${this.servidor}/foto?u=${encodeURIComponent(url)}` : url || ''; }

  conectar(usuario) {
    this.usuario = String(usuario || '').replace(/^@/, '').trim();
    if (!this.usuario) return this.avisar('erro', 'Coloque o seu @ do TikTok.');
    if (!this.servidor) return this.avisar('erro', 'Coloque o endereço do servidor (Avançado).');
    this.quer = true; this.falhas = 0;
    fetch(`${this.servidor}/status`, { cache: 'no-store' }).catch(() => {}); // acorda o servidor grátis
    this.abrir();
  }

  abrir() {
    clearTimeout(this.timer);
    if (this.ws) { try { this.ws.onclose = null; this.ws.close(); } catch { /* */ } }
    this.avisar('conectando', this.falhas ? 'Acordando o servidor… (pode levar até 1 minuto)' : 'Ligando no servidor…');
    let ws;
    try { ws = new WebSocket(this.servidor.replace(/^http/i, 'ws') + '/ws'); } catch { return this.depois(); }
    this.ws = ws;
    ws.onopen = () => { this.falhas = 0; ws.send(JSON.stringify({ type: 'connect', username: this.usuario })); };
    ws.onmessage = (e) => {
      let d; try { d = JSON.parse(e.data); } catch { return; }
      if (d.type === 'status') {
        const mapa = { connected: 'conectado', connecting: 'conectando', error: 'erro', idle: 'desconectado', ended: 'desconectado' };
        this.avisar(mapa[d.state] || d.state, d.msg || '');
      } else if (d.type === 'chat' && d.user) {
        if (d.msgId) { if (this.vistos.has(d.msgId)) return; this.vistos.add(d.msgId); if (this.vistos.size > 3000) this.vistos = new Set([...this.vistos].slice(-1500)); }
        const u = d.user;
        this.onChat({ id: String(u.id), uniqueId: String(u.id), name: u.nome || 'Espectador', avatar: this.foto(u.foto), text: String(d.texto || ''), msgId: d.msgId || '', time: Date.now() });
      }
    };
    ws.onclose = () => {
      if (!this.quer) return;
      this.falhas++;
      this.avisar('conectando', this.falhas < 15 ? 'Acordando o servidor… (pode levar até 1 minuto)' : 'Servidor fora do ar. Confira o endereço em Avançado.');
      this.depois();
    };
    ws.onerror = () => {};
  }
  depois() { clearTimeout(this.timer); if (this.quer) this.timer = setTimeout(() => this.abrir(), 4000); }
  desconectar() {
    this.quer = false; clearTimeout(this.timer);
    if (this.ws) { try { this.ws.send(JSON.stringify({ type: 'disconnect' })); } catch { /* */ } try { this.ws.onclose = null; this.ws.close(); } catch { /* */ } }
    this.ws = null;
    this.avisar('desconectado', 'Desconectado.');
  }
}
