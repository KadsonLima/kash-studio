import WebSocket from 'ws';
import type { ChatStatus, Role } from '@kash/contracts';

// docs/TWITCH_INTEGRATION.md — EventSub channel.chat.message (read) + Send Chat Message API (write)
export const SCOPES = ['user:read:chat', 'user:write:chat'];
const ID_URL = 'https://id.twitch.tv/oauth2';
const HELIX = 'https://api.twitch.tv/helix';
const EVENTSUB_WS = 'wss://eventsub.wss.twitch.tv/ws';

export interface Tokens { accessToken: string; refreshToken: string; expiresAt: Date; scopes: string[] }
export interface TwitchUser { id: string; login: string; display_name: string; profile_image_url: string }

/** a refusal from Twitch, with the reason it gave (never contains credentials) */
export class TwitchError extends Error {
  constructor(readonly step: 'token' | 'subscribe', readonly status: number, readonly reason: string) { super(`twitch ${step} ${status} ${reason}`.trim()); }
}

/** Failures that retrying alone cannot fix. null = temporary (network, Twitch down, rate limit). */
export function chatProblem(e: unknown): ChatStatus | null {
  if (!(e instanceof TwitchError)) return null;
  if (e.step === 'token') {
    if (/invalid client/i.test(e.reason) || e.status === 403) return 'error:config';
    return e.status === 400 || e.status === 401 ? 'error:token' : null;
  }
  return e.status === 401 ? 'error:token' : e.status === 403 ? 'error:permission' : null;
}

export class TwitchApi {
  constructor(private clientId: string, private clientSecret: string) {}
  get configured() { return Boolean(this.clientId && this.clientSecret); }

  authorizeUrl(redirectUri: string, state: string) {
    const q = new URLSearchParams({ response_type: 'code', client_id: this.clientId, redirect_uri: redirectUri, scope: SCOPES.join(' '), state });
    return `${ID_URL}/authorize?${q}`;
  }

  private async token(body: Record<string, string>): Promise<Tokens> {
    const r = await fetch(`${ID_URL}/token`, { method: 'POST', body: new URLSearchParams({ client_id: this.clientId, client_secret: this.clientSecret, ...body }) });
    if (!r.ok) throw new TwitchError('token', r.status, String((await r.json().catch(() => null) as { message?: string } | null)?.message ?? ''));
    const j = await r.json() as { access_token: string; refresh_token: string; expires_in: number; scope?: string[] };
    return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresAt: new Date(Date.now() + j.expires_in * 1000), scopes: j.scope ?? [] };
  }
  exchangeCode(code: string, redirectUri: string) { return this.token({ code, grant_type: 'authorization_code', redirect_uri: redirectUri }); }
  refresh(refreshToken: string) { return this.token({ refresh_token: refreshToken, grant_type: 'refresh_token' }); }

  /** Twitch requires validating user tokens hourly while in use. false = revoked/expired */
  async validate(accessToken: string) {
    const r = await fetch(`${ID_URL}/validate`, { headers: { Authorization: `OAuth ${accessToken}` } });
    return r.ok;
  }
  async revoke(accessToken: string) {
    await fetch(`${ID_URL}/revoke`, { method: 'POST', body: new URLSearchParams({ client_id: this.clientId, token: accessToken }) }).catch(() => {});
  }

  async helix(method: string, path: string, accessToken: string, body?: unknown) {
    return fetch(`${HELIX}${path}`, {
      signal: AbortSignal.timeout(10_000),
      method, body: body ? JSON.stringify(body) : undefined,
      headers: { 'Client-Id': this.clientId, Authorization: `Bearer ${accessToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    });
  }
  async me(accessToken: string): Promise<TwitchUser> {
    const r = await this.helix('GET', '/users', accessToken);
    if (!r.ok) throw new Error(`twitch users ${r.status}`);
    return (await r.json() as { data: TwitchUser[] }).data[0];
  }
  async sendChat(accessToken: string, broadcasterId: string, message: string) {
    const r = await this.helix('POST', '/chat/messages', accessToken, { broadcaster_id: broadcasterId, sender_id: broadcasterId, message: message.slice(0, 500) });
    if (!r.ok) return { status: r.status, problem: `a Twitch recusou a mensagem (${r.status})` };
    // 200 does not mean it was shown: AutoMod, chat modes and repeated messages are only told in the body
    const sent = (await r.json() as { data?: { is_sent: boolean; drop_reason?: { message?: string } | null }[] }).data?.[0];
    return { status: r.status, problem: sent?.is_sent ? null : `a Twitch segurou a mensagem${sent?.drop_reason?.message ? `: ${sent.drop_reason.message}` : ''}` };
  }
}

export interface ChatMessage { id: string; login: string; name: string; text: string; roles: Set<Role> }

// badge set ids → our roles. founder = early subscriber
export function rolesFromBadges(badges: { set_id: string }[]): Set<Role> {
  const map: Record<string, Role> = { broadcaster: 'broadcaster', moderator: 'moderator', lead_moderator: 'moderator', vip: 'vip', subscriber: 'subscriber', founder: 'subscriber' };
  return new Set(badges.map(b => map[b.set_id]).filter(Boolean));
}

export interface ChatClientDeps {
  api: TwitchApi;
  broadcasterId: string;
  getToken(forceRefresh?: boolean): Promise<string>;   // runtime refreshes + persists
  onMessage(m: ChatMessage): void;
  onStatus(status: ChatStatus): void;
  log: (msg: string, extra?: unknown) => void;
  url?: string;                                         // tests point this at a mock server
  subscribe?: (sessionId: string, token: string) => Promise<Response>;
}

const GIVE_UP_QUIETLY_AFTER = 6;        // failed attempts (about 1 min) before a temporary failure is shown
const BLOCKED_RETRY_MS = 10 * 60_000;   // someone has to act first, so don't hammer Twitch

/** One EventSub WebSocket per channel. Reconnects with backoff; follows session_reconnect; drops duplicate message ids. */
export class EventSubChat {
  private ws: WebSocket | null = null;
  private stopped = false;
  private watchdog: NodeJS.Timeout | null = null;
  private retry = 0;
  private problem: ChatStatus | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private seen: string[] = [];
  private subscribed = false;
  private validateTimer: NodeJS.Timeout | null = null;

  constructor(private d: ChatClientDeps) {}

  start() {
    this.stopped = false;
    this.connect(this.d.url ?? EVENTSUB_WS, false);
    this.validateTimer = setInterval(() => this.validateHourly(), 3600_000);
  }
  stop(status: ChatStatus = 'disconnected') {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.watchdog) clearTimeout(this.watchdog);
    if (this.validateTimer) clearInterval(this.validateTimer);
    this.ws?.close();
    this.ws = null;
    this.d.onStatus(status);
  }

  private async validateHourly() {
    try {
      const t = await this.d.getToken();
      if (!(await this.d.api.validate(t))) await this.d.getToken(true);
      if (this.problem && this.subscribed) { this.problem = null; this.d.onStatus('connected'); }
    } catch (e) {
      const p = chatProblem(e);
      if (p) { this.problem = p; this.d.onStatus(p); }  // a network blip here does not affect the open chat
      this.d.log('twitch token validation failed', String(e));
    }
  }

  private arm(seconds: number) {
    if (this.watchdog) clearTimeout(this.watchdog);
    // no message (not even keepalive) within the window → the connection is dead
    this.watchdog = setTimeout(() => this.ws?.terminate(), (seconds + 5) * 1000);
  }

  private connect(url: string, isReconnect: boolean) {
    const ws = new WebSocket(url);
    const previous = this.ws;
    ws.on('message', raw => this.onFrame(ws, raw.toString(), isReconnect ? previous : null));
    ws.on('close', code => {
      if (ws !== this.ws) return;  // an old socket replaced by session_reconnect
      if (this.watchdog) clearTimeout(this.watchdog);
      if (this.stopped) return;
      this.subscribed = false;
      const wait = this.problem ? BLOCKED_RETRY_MS : Math.min(60_000, 1000 * 2 ** this.retry++);
      // keep showing the cause: 'reconnecting' alone hid a refused client secret for days
      this.d.onStatus(this.problem ?? (this.retry > GIVE_UP_QUIETLY_AFTER ? 'error:subscribe' : 'reconnecting'));
      this.d.log('eventsub closed, reconnecting', { code, wait });
      this.retryTimer = setTimeout(() => this.connect(this.d.url ?? EVENTSUB_WS, false), wait);
    });
    ws.on('error', e => this.d.log('eventsub socket error', String(e)));
    if (!isReconnect) this.ws = ws;
  }

  private async onFrame(ws: WebSocket, raw: string, replacing: WebSocket | null) {
    let msg: any;
    try { msg = JSON.parse(raw); } catch { return; }
    const type = msg?.metadata?.message_type;
    if (type === 'session_welcome') {
      this.arm(msg.payload.session.keepalive_timeout_seconds ?? 10);
      if (replacing) {           // session_reconnect: subscriptions carry over, just swap sockets
        this.ws = ws;
        replacing.close();
        return;
      }
      try {
        await this.subscribe(msg.payload.session.id);
        this.retry = 0;
        this.problem = null;
        this.subscribed = true;
        this.d.onStatus('connected');
      } catch (e) {
        this.problem = chatProblem(e);
        this.d.log('eventsub subscribe failed', String(e));
        ws.close();
      }
    } else if (type === 'session_keepalive') {
      this.arm(10);
    } else if (type === 'session_reconnect') {
      this.connect(msg.payload.session.reconnect_url, true);
    } else if (type === 'revocation') {
      this.d.log('eventsub subscription revoked', msg.payload?.subscription?.status);
      this.stop('error:revoked');
    } else if (type === 'notification' && msg.payload?.subscription?.type === 'channel.chat.message') {
      this.arm(10);
      const id = msg.metadata.message_id as string;
      if (this.seen.includes(id)) return;  // Twitch may redeliver
      this.seen.push(id);
      if (this.seen.length > 500) this.seen.shift();
      const e = msg.payload.event;
      this.d.onMessage({ id, login: String(e.chatter_user_login).toLowerCase(), name: String(e.chatter_user_name), text: String(e.message?.text ?? ''), roles: rolesFromBadges(e.badges ?? []) });
    }
  }

  private async subscribe(sessionId: string) {
    const doIt = async (force: boolean) => {
      const token = await this.d.getToken(force);
      return this.d.subscribe ? this.d.subscribe(sessionId, token) : this.d.api.helix('POST', '/eventsub/subscriptions', token, {
        type: 'channel.chat.message', version: '1',
        condition: { broadcaster_user_id: this.d.broadcasterId, user_id: this.d.broadcasterId },
        transport: { method: 'websocket', session_id: sessionId },
      });
    };
    let r = await doIt(false);
    if (r.status === 401) r = await doIt(true);
    if (!r.ok && r.status !== 409) throw new TwitchError('subscribe', r.status, (await r.text()).slice(0, 300));
  }
}
