// TikTokChatConnector.js — camada independente que recebe o chat do TikTok LIVE e entrega eventos normalizados.
// Não conhece nada da história: só emite 'chat' {id, uniqueId, name, avatar, text, time, msgId} e 'status'.
import { EventEmitter } from 'node:events';

export class TikTokChatConnector extends EventEmitter {
  constructor(log) {
    super();
    this.log = log;
    this.username = '';
    this.status = 'offline';       // offline | connecting | connected | waiting | error
    this.detail = '';
    this.conn = null;
    this.retry = 0;
    this.retryTimer = null;
    this.wanted = false;           // usuário pediu para ficar conectado
    this.seen = new Set(); this.seenQ = [];
    this.lastMsgAt = 0;
    this.stats = { messages: 0, duplicates: 0, connects: 0 };
    this.watchdog = setInterval(() => this.checkHealth(), 30000);
  }

  setStatus(status, detail = '') {
    this.status = status; this.detail = detail;
    this.emit('status', { status, detail, username: this.username });
  }

  async connect(username, apiKey = this.apiKey) {
    this.apiKey = apiKey;
    username = String(username || '').trim().replace(/^@/, '');
    if (!username) { this.setStatus('offline', 'Informe o @ da conta no painel'); return; }
    this.username = username; this.wanted = true;
    clearTimeout(this.retryTimer);
    await this.teardown();
    this.setStatus('connecting', `Conectando a @${username}…`);
    let lib;
    try { lib = await import('tiktok-live-connector'); }
    catch (e) { this.log.error('Biblioteca tiktok-live-connector não encontrada. Rode "npm install".', e); this.setStatus('error', 'Biblioteca do TikTok ausente'); return; }
    const { TikTokLiveConnection, WebcastEvent, ControlEvent } = lib;
    const opts = { processInitialData: false, fetchRoomInfoOnConnect: true, enableExtendedGiftInfo: false };
    const key = this.apiKey || process.env.EULER_API_KEY; if (key) opts.signApiKey = key;
    const conn = new TikTokLiveConnection(username, opts);
    this.conn = conn;
    conn.on(WebcastEvent.CHAT, (data) => this.onChat(data));
    conn.on(ControlEvent.DISCONNECTED, (info) => {
      if (this.conn !== conn) return;
      this.log.warn(`Chat desconectado (${info?.reason || info?.code || 'sem motivo'})`);
      this.scheduleReconnect('Conexão perdida');
    });
    conn.on(WebcastEvent.STREAM_END, () => {
      if (this.conn !== conn) return;
      this.log.info('A transmissão terminou');
      this.scheduleReconnect('Live encerrada — aguardando nova live');
    });
    conn.on(ControlEvent.ERROR, (err) => this.log.debug('Erro do conector', err?.info || err?.message || err));
    try {
      const st = await conn.connect();
      if (this.conn !== conn) return;
      this.retry = 0; this.stats.connects++; this.lastMsgAt = Date.now();
      this.log.info(`Conectado ao chat de @${username} (sala ${st?.roomId || '?'})`);
      this.setStatus('connected', `Conectado a @${username}`);
    } catch (e) {
      if (this.conn !== conn) return;
      const msg = String(e?.message || e);
      const offline = /offline|not live|isn't live|UserOffline|LIVE has ended|status 4|Room ID/i.test(msg) || e?.constructor?.name === 'UserOfflineError';
      this.log.warn(`Falha ao conectar em @${username}: ${msg}`);
      this.scheduleReconnect(offline ? `@${username} não está ao vivo agora` : 'Erro ao conectar');
    }
  }

  scheduleReconnect(reason) {
    if (!this.wanted) { this.setStatus('offline', reason); return; }
    const wait = Math.min(60000, 5000 * 2 ** Math.min(this.retry, 4));
    this.retry++;
    this.setStatus('waiting', `${reason}. Nova tentativa em ${Math.round(wait / 1000)}s`);
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.connect(this.username), wait);
  }

  async teardown() {
    const c = this.conn; this.conn = null;
    if (c) { try { c.removeAllListeners?.(); await c.disconnect(); } catch {} }
  }

  async disconnect() {
    this.wanted = false; clearTimeout(this.retryTimer);
    await this.teardown();
    this.setStatus('offline', 'Desconectado pelo painel');
  }

  /** Se não chega nada há muito tempo estando "conectado", força reconexão (conexão zumbi). */
  checkHealth() {
    if (this.status === 'connected' && this.wanted && Date.now() - this.lastMsgAt > 10 * 60 * 1000) {
      this.log.warn('Nenhuma mensagem há 10 minutos — reconectando por segurança');
      this.connect(this.username);
    }
  }

  onChat(data) {
    try {
      const ev = normalizeChat(data);
      if (!ev) return;
      this.lastMsgAt = Date.now();
      if (ev.msgId) {
        if (this.seen.has(ev.msgId)) { this.stats.duplicates++; return; }
        this.seen.add(ev.msgId); this.seenQ.push(ev.msgId);
        if (this.seenQ.length > 5000) this.seen.delete(this.seenQ.shift());
      }
      this.stats.messages++;
      this.emit('chat', ev);
    } catch (e) { this.log.error('Erro ao ler mensagem do chat', e); }
  }
}

/** Aceita os formatos antigo e novo da biblioteca. */
export function normalizeChat(d) {
  if (!d) return null;
  const u = d.user || d;
  const id = String(u.userId || u.id || u.idStr || d.userId || u.uniqueId || u.displayId || d.uniqueId || '');
  const uniqueId = String(u.uniqueId || u.displayId || d.uniqueId || '');
  const name = String(u.nickname || d.nickname || uniqueId || 'Espectador').slice(0, 40);
  const pic = u.profilePictureUrl || d.profilePictureUrl
    || u.profilePicture?.url?.[0] || u.profilePicture?.urls?.[0]
    || u.avatarThumb?.urlList?.[0] || u.avatarMedium?.urlList?.[0] || u.avatarLarge?.urlList?.[0]
    || u.profilePictureMedium?.url?.[0] || '';
  const text = String(d.comment ?? d.content ?? '').slice(0, 200);
  const msgId = String(d.common?.msgId || d.msgId || '');
  const created = Number(d.common?.createTime || d.createTime || 0);
  if (!id || !text) return null;
  return { id, uniqueId, name, avatar: String(pic), text, msgId, time: created > 1e12 ? created : created > 1e9 ? created * 1000 : Date.now() };
}
