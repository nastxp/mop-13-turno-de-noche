import type { HatStyle } from '../data/crew';

export interface PeerLook { uniform: string; hat: HatStyle }
export interface Peer { pid: number; name: string; look: PeerLook; host?: boolean }
export interface RoomInfo { code: string; pid: number; host: boolean; peers: Peer[] }

/** La beta portátil comparte servidor con la web. La edición de Steam usa salas privadas. */
export const DESKTOP = import.meta.env.MODE === 'desktop';
export const steam = DESKTOP ? window.mopDesktop?.steam : undefined;
export const activity = (key:string) => steam?.send({ t:'activity', key });
export const MP_AVAILABLE = import.meta.env.MODE !== 'artifact' && import.meta.env.MODE !== 'offline' && (!DESKTOP || !!window.mopDesktop);

const publicRoot = () => DESKTOP ? window.mopDesktop!.server : location.href;
const url = (p: string) => new URL(p, location.href);

/**
 * Sesión multijugador: transporte (WebSocket o sondeo largo) + sala con código.
 * El servidor solo repite mensajes; el anfitrión es quien simula la nave.
 */
export class NetSession {
  role: 'host' | 'client' = 'client';
  pid = 0;
  code = '';
  peers = new Map<number, Peer>();
  transport: 'ws' | 'poll' | 'steam' | null = null;
  private stopSteam?: () => void;
  open = false;
  /** invitado: mensaje del anfitrión */
  onRx: ((d: any) => void) | null = null;
  /** anfitrión: mensaje de un invitado */
  onUp: ((from: number, d: any) => void) | null = null;
  onPeer: ((p: Peer, on: boolean) => void) | null = null;
  onClosed: ((reason: string) => void) | null = null;
  /** señalización del chat de voz (entre cualquier pareja de la sala) */
  onSig: ((from: number, d: any) => void) | null = null;
  private ws: WebSocket | null = null;
  private sid = '';
  private outbox: string[] = [];
  private flushTimer = 0;
  private sending: Promise<void> | null = null;
  private receive?: AbortController;
  private sendFailures = 0;
  private pending: { resolve: (r: RoomInfo) => void; reject: (e: Error) => void } | null = null;
  private closedByUs = false;
  private ticket = '';
  private playing = false;
  private recovering = false;
  onRecovery?: (attempt: number) => void;

  inGame(enabled: boolean) {
    this.playing = enabled;
    if (this.ticket && !this.recovering) this.raw({t: 'hold', enabled});
  }

  private async restore() {
    this.recovering = true;
    const peers = [...this.peers.values()];
    const request = { t: 'resume', pid: this.pid, code: this.code, ticket: this.ticket };
    const until = performance.now() + 21000;
    for (const [i, wait] of [300, 900, 2000, 3600].entries()) {
      if (this.closedByUs || performance.now() >= until) break;
      this.onRecovery?.(i + 1);
      await new Promise(resolve => setTimeout(resolve, wait));
      if (this.closedByUs) return;
      try {
        this.sendFailures = 0;
        await this.connect();
        if (this.closedByUs) { this.leave(); return; }
        await this.request(request);
        if (this.closedByUs) return;
        this.recovering = false;
        for (const p of peers) if (!this.peers.has(p.pid)) this.onPeer?.(p, false);
        for (const p of this.peers.values())
          if (!peers.some(q => q.pid === p.pid)) this.onPeer?.(p, true);
        this.onRecovery?.(0);
        return;
      } catch {
        const ws = this.ws;
        this.lost();
        ws?.close();
      }
    }
    this.recovering = false;
    if (!this.closedByUs) this.onClosed?.('No se pudo recuperar el turno. Comprueba la conexión y vuelve a la sala.');
  }

  get isHost() { return this.role === 'host'; }
  get size() { return this.peers.size; }

  async connect(): Promise<void> {
    if (this.open) return;
    if (steam) {
      this.transport = 'steam';
      this.stopSteam = steam.listen(m => { if (m.t !== 'invitation') this.handle(m); });
      this.open = true;
      return;
    }
    try { await this.connectWs(3500); this.transport = 'ws'; }
    catch { await this.connectPoll(); this.transport = 'poll'; }
    this.open = true;
  }

  private connectWs(timeout: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const u = new URL('./mp', publicRoot());
      u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
      let done = false;
      let ws: WebSocket;
      try { ws = new WebSocket(u.href); } catch (e) { reject(e); return; }
      const t = setTimeout(() => { if (!done) { done = true; try { ws.close(); } catch { /* */ } reject(new Error('timeout')); } }, timeout);
      ws.onopen = () => { if (done) return; done = true; clearTimeout(t); this.ws = ws; resolve(); };
      ws.onerror = () => { if (done) return; done = true; clearTimeout(t); reject(new Error('ws')); };
      ws.onmessage = (e) => { if (this.ws !== ws) return; try { this.handle(JSON.parse(String(e.data))); } catch { /* mensaje inválido */ } };
      ws.onclose = () => { if (this.ws === ws) this.lost(); };
    });
  }

  private async connectPoll() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const r = await fetch(url('./mp/open'), { method: 'POST', signal: controller.signal });
      if (!r.ok) throw new Error();
      const { sid } = await r.json();
      if (typeof sid !== 'string' || !sid) throw new Error();
      this.sid = sid;
    } catch { throw new Error('Las salas no están disponibles. Vuelve a intentarlo o juega en solitario desde el menú.'); }
    finally { clearTimeout(timeout); }
    this.recvLoop();
  }

  private async recvLoop() {
    const sid = this.sid;
    let failures = 0;
    while (sid && this.sid === sid) {
      const controller = this.receive = new AbortController();
      // El servidor responde en 25 s aunque no haya mensajes.
      const timeout = setTimeout(() => controller.abort(), 34000);
      try {
        const r = await fetch(url(`./mp/recv?sid=${sid}`), { cache: 'no-store', signal: controller.signal });
        if (this.sid !== sid) return;
        if (r.status === 410) return this.lost();
        if (!r.ok) throw Error('recv');
        const messages = await r.json();
        if (!Array.isArray(messages)) throw Error('recv');
        for (const m of messages) {
          if (this.sid !== sid) return;
          this.handle(m);
        }
        failures = 0;
      } catch {
        if (this.sid !== sid) return;
        if (++failures >= 3) return this.lost();
        await new Promise(res => setTimeout(res, failures * 600));
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  private lost() {
    const wasOpen = this.open;
    this.open = false;
    this.ws = null;
    this.sid = '';
    this.receive?.abort();
    clearTimeout(this.flushTimer);
    this.flushTimer = 0;
    this.outbox = [];
    const reason = 'Se ha perdido la conexión con el servidor.';
    if (this.pending) {
      this.pending.reject(new Error(reason));
      this.pending = null;
    } else if (wasOpen && !this.closedByUs && !this.recovering) {
      if (this.playing && this.ticket) void this.restore();
      else this.onClosed?.(reason);
    }
  }

  private raw(obj: unknown) {
    if (this.recovering && (obj as {t: string}).t !== 'resume') return;
    if (this.transport === 'steam') { steam?.send(obj); return; }
    const s = JSON.stringify(obj);
    if (this.ws) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(s); return; }
    if (!this.sid) return;
    this.outbox.push(s);
    if (!this.flushTimer && !this.sending) this.flushTimer = window.setTimeout(() => this.flush(), 40);
  }

  /** Mantener el orden de los lotes para que el fin del turno llegue después del último estado. */
  private async flush() {
    this.flushTimer = 0;
    const sid = this.sid;
    if (!this.outbox.length || !sid || this.sending) return;
    const body = '[' + this.outbox.join(',') + ']';
    this.outbox = [];
    this.sending = fetch(url(`./mp/send?sid=${sid}`), {
      method: 'POST', body, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
    }).then(r => {
      if (this.sid !== sid) return;
      if (r.status === 410) return this.lost();
      if (!r.ok) throw Error('send');
      this.sendFailures = 0;
    }).catch(() => {
      // Reenviar el lote podría aplicar dos veces una acción ya recibida.
      if (this.sid === sid && ++this.sendFailures >= 3) this.lost();
    });
    await this.sending;
    this.sending = null;
    if (this.sid === sid && this.outbox.length && !this.flushTimer)
      this.flushTimer = window.setTimeout(() => this.flush(), 40);
  }

  /** bytes pendientes de enviar (para no saturar conexiones lentas) */
  backlog(): number { return this.ws ? this.ws.bufferedAmount : this.outbox.reduce((a, s) => a + s.length, 0); }

  private handle(m: any) {
    switch (m.t) {
      case 'room': {
        this.ticket = typeof m.ticket === 'string' ? m.ticket : '';
        this.code = m.code;
        this.pid = m.pid;
        this.role = m.host ? 'host' : 'client';
        this.peers.clear();
        for (const p of m.peers as Peer[]) this.peers.set(p.pid, p);
        this.pending?.resolve(m);
        this.pending = null;
        break;
      }
      case 'err':
        this.pending?.reject(new Error(m.msg));
        this.pending = null;
        break;
      case 'peer': {
        const p: Peer = { pid: m.pid, name: m.name, look: m.look, host: m.host };
        if (m.on) this.peers.set(p.pid, p); else this.peers.delete(p.pid);
        this.onPeer?.(p, !!m.on);
        break;
      }
      case 'rx': this.onRx?.(m.d); break;
      case 'sig': this.onSig?.(m.from, m.d); break;
      case 'up': this.onUp?.(m.from, m.d); break;
      case 'closed':
        this.peers.clear();
        if (this.pending) {
          this.pending.reject(new Error('No se pudo completar la conexión con la sala.'));
          this.pending = null;
        } else this.onClosed?.('El anfitrión ha cerrado la partida.');
        break;
    }
  }

  private request(msg: object): Promise<RoomInfo> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = null;
        reject(new Error('El servidor no responde.'));
      }, this.transport === 'steam' ? 28000 : 8000);
      this.pending = {
        resolve: room => { clearTimeout(timer); resolve(room); },
        reject: error => { clearTimeout(timer); reject(error); },
      };
      this.raw(msg);
    });
  }

  async create(name: string, look: PeerLook) { await this.connect(); return this.request({ t: 'create', name, look }); }
  async join(code: string, name: string, look: PeerLook) { await this.connect(); return this.request({ t: 'join', code: code.toUpperCase(), name, look }); }

  /** anfitrión → invitados ('all' o un pid concreto) */
  sendTo(to: number | 'all', d: unknown) { this.raw({ t: 'tx', to, d }); }
  /** invitado → anfitrión */
  sendUp(d: unknown) { this.raw({ t: 'up', d }); }
  /** chat de voz: a un conserje concreto o a toda la sala */
  sendSig(to: number | 'all', d: unknown) { this.raw({ t: 'sig', to, d }); }

  leave() {
    this.closedByUs = true;
    this.ticket = '';
    this.playing = false;
    this.stopSteam?.();
    this.stopSteam = undefined;
    try { this.raw({ t: 'bye' }); } catch { /* */ }
    if (this.ws) { try { this.ws.close(); } catch { /* */ } }
    else if (this.sid) {
      const sid = this.sid;
      this.receive?.abort();
      // El cierre del servidor abandona la sala aunque haya un envío pendiente.
      (this.sending ?? this.flush()).then(() => fetch(url(`./mp/close?sid=${sid}`),
        { method: 'POST', signal: AbortSignal.timeout(8000) }).catch(() => {}));
    }
    clearTimeout(this.flushTimer);
    this.ws = null;
    this.sid = '';
    this.open = false;
    this.peers.clear();
  }
}

/** sesión activa (una por pestaña) y su chat de voz */
export const mp: { session: NetSession | null; voice: import('./Voice').VoiceChat | null } = { session: null, voice: null };

export function shareLink(code: string) {
  const u = new URL(publicRoot());
  u.search = `?sala=${code}`;
  u.hash = '';
  return u.href;
}
