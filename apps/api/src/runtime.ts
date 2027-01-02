import type { PrismaClient, Prisma } from '@prisma/client';
import type WebSocket from 'ws';
import { DEFAULT_MUSIC_SETTINGS, MusicSettingsSchema, type ChatReply, type ChatStatus, type CommandId, type DjMoment, type MusicSettings, type Notice, type PublicState, type ServerMessage, type Shortcut, type WidgetDesign } from '@kash/contracts';
import { Dj, DjChat, MusicEngine, type Actor, type Resolver, type Snapshot } from '@kash/music-engine';
import { decrypt, encrypt } from './crypto.ts';
import { EventSubChat, type TwitchApi } from './twitch.ts';
import type { Env } from './env.ts';
import type { DjVoices } from './djVoices.ts';

export interface Client { ws: WebSocket; kind: 'overlay' | 'dashboard'; role?: 'player' | 'mirror'; id?: string; silent?: boolean }  // id: one per open overlay page, kept across reconnects. silent: had its turn as player and the song did not move

export interface Deps { db: PrismaClient; env: Env; resolver: Resolver; twitch: TwitchApi; djVoices: DjVoices; log: (m: string, x?: unknown) => void }

/** Loads the stored settings, upgrading older rows with any keys added since (defaults fill the gaps). */
export function readSettings(raw: unknown): MusicSettings {
  const r = (raw ?? {}) as Partial<MusicSettings>;
  const d = DEFAULT_MUSIC_SETTINGS;
  const merged = { ...d, ...r, rules: { ...d.rules, ...r.rules }, permissions: { ...d.permissions, ...r.permissions },
    commands: { ...d.commands, ...r.commands }, fallback: { ...d.fallback, ...r.fallback }, dj: { ...d.dj, ...r.dj } };
  const ok = MusicSettingsSchema.safeParse(merged);
  return ok.success ? ok.data : structuredClone(d);
}

/** said in the chats before an update, so people know why the music stops; `news` is what changed, in a few words */
export function updateNotice(news = '') {
  const what = news.replace(/\s+/g, ' ').trim();
  return `⏳ Um minutinho! O Jamaica Studio está atualizando. A música pode travar por alguns segundos e já volta sozinha.${what ? ` 🆕 ${what.length > 300 ? `${what.slice(0, 299)}…` : what}` : ''}`;
}
const NOTICE_AGAIN_MS = 5 * 60_000;
const MAX_REPLIES_WAITING = 10;
/** a player whose song does not move for this long gives its place to another open overlay (long enough for most ads) */
export const HANDOVER_MS = 20_000;
/** the widget that was playing came back (an update, a network drop) and the song does not move: builds its player again, a few times */
export const COMEBACK_MS = 12_000;
const COMEBACK_TRIES = 2;
/** time for the page to take the old player away before it builds another */
export const REBUILD_MS = 700;

export class ChannelRuntime {
  engine!: MusicEngine;
  clients = new Set<Client>();
  chat: EventSubChat | null = null;
  chatReplies = false;
  chatStatus: ChatStatus = 'disconnected';
  private saveTimer: NodeJS.Timeout | null = null;
  private statusWrite: Promise<unknown> = Promise.resolve();
  private watch: NodeJS.Timeout | null = null;
  private lastProgress = { playId: -1, position: 0 };
  private lastPlayer: string | null = null;  // page that last moved the song; saved, so an update of the server gives the sound back to it
  private proven: Client | null = null;      // the player, once it moved the song since this server started
  private back: { by: Client; at: number; tries: number } | null = null;  // came back and has not moved the song yet
  private moved: { by: Client; at: number } | null = null;  // since when this player should be moving the song
  private replies: Promise<unknown> = Promise.resolve();
  private replying = 0;
  private replySeq = 0;
  private dj = new Dj();
  readonly djChat = new DjChat();

  constructor(readonly userId: string, readonly login: string, private twitchId: string, private d: Deps) {}

  async load() {
    const saved = (s: unknown) => (s as { player?: { id: string | null; playId: number; position: number } } | null)?.player;
    const ch = await this.d.db.channel.upsert({ where: { userId: this.userId }, create: { userId: this.userId, settings: DEFAULT_MUSIC_SETTINGS as unknown as Prisma.InputJsonValue }, update: {} });
    this.engine = new MusicEngine({
      channelLogin: this.login, settings: readSettings(ch.settings), resolver: this.d.resolver,
      snapshot: (ch.state as unknown as Snapshot | null) ?? null,
      effects: {
        changed: () => { this.scheduleSave(); this.broadcast({ type: 'state', state: this.state() }); },
        event: (type, data) => this.logEvent(type, data),
        notice: (n, cmd) => this.notice(n, cmd),
        reply: (text, cmd) => this.reply(text, cmd),
        seek: (playId, position) => this.broadcast({ type: 'seek', playId, position }, 'overlay'),
        dj: moment => { this.djChat.heardVoice(); this.speak(moment); },
        djChat: moment => { if (this.djChat.music(this.engine.settings.dj) && this.speak(moment)) this.djChat.answered(); },
      },
    });
    const was = saved(ch.state);
    if (was) { this.lastPlayer = was.id; this.lastProgress = { playId: was.playId, position: was.position }; }
    await this.loadFallback();
    const tw = await this.d.db.twitchAccount.findUnique({ where: { userId: this.userId } });
    this.chatReplies = !!tw?.chatReplies;
    if (tw?.chatEnabled) this.startChat();
    return this;
  }

  state(): PublicState { return this.engine.publicState(); }

  async loadFallback() {
    const f = this.engine.settings.fallback;
    if (!f.enabled || !f.playlistId) return this.engine.setFallback([]);
    const pl = await this.d.db.playlist.findFirst({ where: { id: f.playlistId, userId: this.userId } });
    const ids = ((pl?.items ?? []) as { videoId: string; title?: string }[]).map(i => ({ videoId: i.videoId, title: i.title }));
    if (f.shuffle) for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.engine.setFallback(ids);
  }

  async saveSettings(s: MusicSettings) {
    const before = JSON.stringify(this.engine.settings.fallback);
    // engine first: a change made elsewhere while the database writes must build on these settings, not be lost
    this.engine.updateSettings(structuredClone(s));
    await this.flush(true);
    if (JSON.stringify(s.fallback) !== before) await this.loadFallback();  // other settings must not reshuffle the lap
    this.logEvent('settings.updated', {});
  }

  private scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; void this.flush(); }, 300);
  }
  async flush(strict = false) {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const settings = this.engine.settings;
    await this.d.db.channel.update({ where: { userId: this.userId }, data: {
      state: { ...this.engine.snapshot(), player: { id: this.lastPlayer, ...this.lastProgress } } as unknown as Prisma.InputJsonValue,
      settings: settings as unknown as Prisma.InputJsonValue,  // requestsOpen is toggled through the engine
    } }).catch(e => { if (strict) throw e; this.d.log('save state failed', String(e)); });
  }

  private logEvent(type: string, data: Record<string, unknown>) {
    if (['music.finished', 'music.skipped', 'music.failed'].includes(type) && this.lastProgress.playId === this.engine.publicState().playId)
      data.playedSec = Math.round(this.lastProgress.position);
    const { login, name, videoId, title, ...rest } = data as Record<string, any>;
    this.d.db.musicEvent.create({ data: { userId: this.userId, type, login: login ?? null, name: name ?? null, videoId: videoId ?? null,
      title: title ? String(title).slice(0, 300) : null, data: rest as Prisma.InputJsonValue } })
      .catch(e => this.d.log('event log failed', String(e)));
  }

  private notice(n: Notice, cmd?: CommandId) {
    const c = cmd ? this.engine.settings.commands[cmd] : null;
    if (!c || c.overlayNotify) this.broadcast({ type: 'notice', notice: n });
  }

  /** the DJ's voice comes out of the overlay that plays the music */
  /** the line it says, or null when the DJ is off or has nowhere to speak */
  speak(moment: DjMoment): string | null {
    const { dj } = this.engine.settings;
    const player = [...this.clients].find(c => c.role === 'player' && c.ws.readyState === 1);
    if (!dj.enabled || !player) return null;
    const have = this.d.djVoices.lines(dj.voice), line = this.dj.pick(moment, have);
    if (!line) return null;
    player.ws.send(JSON.stringify({ type: 'dj', line, volume: dj.volume, voice: this.d.djVoices.builtIn(dj.voice), url: have.get(line) ?? null } satisfies ServerMessage));
    return line;
  }

  /** a chat message: one of the commands, or "!dj ..." when the streamer lets the chat talk to him */
  async fromChat(a: Actor, text: string) {
    await this.engine.handleChat(a, text);
    if (this.engine.takes(a, text)) return;
    const moment = this.djChat.ask(a, text, this.engine.settings.dj);
    if (!moment || !this.speak(moment)) return;  // no widget open, or nothing recorded: the turn is still free
    this.djChat.answered(a);
    this.engine.toast(`🎙️ O DJ respondeu @${a.name}`);
  }

  /** one at a time, so answers keep their order; in a flood the extra ones are dropped instead of arriving late */
  private reply(text: string, cmd: CommandId) {
    const id = ++this.replySeq;
    const tell = (status: ChatReply['status'], problem?: string) => this.broadcast({ type: 'reply', reply: { id, text, status, problem } }, 'dashboard');
    if (!this.engine.settings.commands[cmd].chatReply || !this.chatReplies || !this.chat) return tell('off');
    if (this.replying >= MAX_REPLIES_WAITING) return tell('failed', 'muitas respostas ao mesmo tempo');
    this.replying++;
    this.replies = this.replies.then(async () => {
      const problem = await this.say(text);
      if (problem) this.d.log('send chat failed', problem);
      tell(problem ? 'failed' : 'sent', problem ?? undefined);
    }).catch(e => this.d.log('send chat failed', String(e))).finally(() => { this.replying--; });
  }

  // ───────── sockets ─────────
  broadcast(m: ServerMessage, only?: Client['kind']) {
    const s = JSON.stringify(m);
    for (const c of this.clients) if ((!only || c.kind === only) && c.ws.readyState === 1) c.ws.send(s);
  }

  /** first overlay is the player; others mirror (no second audio stream, no double reports) */
  attach(c: Client, design: WidgetDesign | null) {
    if (c.kind === 'overlay') {
      // the same page coming back after a network drop: its old socket may still look open. Take over its place,
      // otherwise the page that is playing would become a mirror of a dead one
      const old = c.id ? [...this.clients].find(x => x.kind === 'overlay' && x.id === c.id) : undefined;
      const wasPlayer = old?.role === 'player';
      if (old) { this.clients.delete(old); old.role = undefined; old.ws.terminate(); }
      c.role = !wasPlayer && [...this.clients].some(x => x.role === 'player') ? 'mirror' : 'player';
    }
    // after an update everybody comes back at once: the page that was playing gets the sound again, even if a frozen one was faster
    if (c.role === 'mirror' && c.id && c.id === this.lastPlayer && !this.proven) {
      const other = [...this.clients].find(x => x.role === 'player');
      if (other) { other.role = 'mirror'; other.ws.send(JSON.stringify({ type: 'role', role: 'mirror', position: this.position() } satisfies ServerMessage)); }
      c.role = 'player';
    }
    this.clients.add(c);
    if (c.role === 'player' && !this.engine.playerConnected) { this.engine.setPlayerConnected(true); this.logEvent('widget.connected', {}); }
    if (c.role === 'player' && c.id && c.id === this.lastPlayer) this.back = { by: c, at: Date.now(), tries: 0 };
    if (c.role === 'player') this.watch ??= setInterval(() => { this.comeBack(); this.handOver(); this.engine.checkStuck(); }, 5000).unref();
    c.ws.send(JSON.stringify({ type: 'hello', role: c.role ?? 'dashboard', position: this.position(), state: this.state(), design, assetBase: '/media/' } satisfies ServerMessage));
    if (c.kind === 'dashboard') c.ws.send(JSON.stringify({ type: 'chat', status: this.chatStatus } satisfies ServerMessage));
  }
  detach(c: Client) {
    this.clients.delete(c);
    if (this.proven === c) this.proven = null;
    if (c.role !== 'player') return;
    const overlays = [...this.clients].filter(x => x.kind === 'overlay'), next = overlays.find(x => !x.silent) ?? overlays[0];
    if (next) { next.role = 'player'; next.ws.send(JSON.stringify({ type: 'role', role: 'player', position: this.position() } satisfies ServerMessage)); }
    else { this.stopWatch(); this.engine.setPlayerConnected(false); this.logEvent('widget.disconnected', {}); }
  }
  /** Two widgets open in OBS and the one that plays is frozen (hidden scene, broken page): the other one takes over from the same point.
   *  Each gets one try until the song moves again, so when nobody can play it they do not keep swapping */
  private handOver(now = Date.now()) {
    const s = this.state(), player = [...this.clients].find(c => c.role === 'player');
    if (!player || !s.current || s.paused) { this.moved = null; return; }
    if (this.moved?.by !== player) { this.moved = { by: player, at: now }; return; }
    if (now - this.moved.at < HANDOVER_MS) return;
    const next = [...this.clients].find(c => c.kind === 'overlay' && c !== player && !c.silent && c.ws.readyState === 1);
    if (!next) return;
    this.d.log('player is not moving, another overlay takes over', { userId: this.userId });
    this.pass(player, next, now);
  }
  /** Presses "Destravar" by itself for who came back stuck. Nobody else is touched: building the player again cuts the sound */
  private comeBack(now = Date.now()) {
    const b = this.back, s = this.state();
    if (!b) return;
    if (b.by.role !== 'player' || !this.clients.has(b.by) || this.proven === b.by || b.tries >= COMEBACK_TRIES) { this.back = null; return; }
    if (!s.current || s.paused) { b.at = now; return; }
    if (now - b.at < COMEBACK_MS) return;
    b.at = now; b.tries++;
    this.d.log('came back stuck, building the player again', { userId: this.userId, tries: b.tries });
    this.unstick();
  }
  private tellRole(c: Client, role: 'player' | 'mirror') { if (c.ws.readyState === 1) c.ws.send(JSON.stringify({ type: 'role', role, position: this.position() } satisfies ServerMessage)); }
  private pass(player: Client, next: Client, now: number) {
    player.silent = true;
    this.proven = null;
    player.role = 'mirror'; next.role = 'player';
    this.tellRole(player, 'mirror'); this.tellRole(next, 'player');  // the old one stops first: never two sounds
    this.moved = { by: next, at: now };
  }
  /** The "Destravar" button: another open widget takes over now; with only one open, that one builds its player again.
   *  Pressing again goes on to the next. False when no widget is open */
  unstick(): boolean {
    const player = [...this.clients].find(c => c.role === 'player');
    if (!player) return false;
    const others = [...this.clients].filter(c => c.kind === 'overlay' && c !== player && c.ws.readyState === 1);
    if (others.length) {
      if (others.every(c => c.silent)) for (const c of others) c.silent = false;
      this.pass(player, others.find(c => !c.silent)!, Date.now());
    } else {
      this.moved = null;
      this.tellRole(player, 'mirror');  // the page drops the player...
      setTimeout(() => { if (player.role === 'player') this.tellRole(player, 'player'); }, REBUILD_MS).unref();  // ...and builds it again
    }
    return true;
  }
  private stopWatch() { if (this.watch) clearInterval(this.watch); this.watch = null; }
  /** where the current track is, as far as the last player told us */
  private position() { return this.lastProgress.playId === this.engine.publicState().playId ? this.lastProgress.position : 0; }
  private pressed: string[] = [];
  shortcut(id: string, action: Shortcut) {
    if (this.pressed.includes(id)) return;
    this.pressed = [...this.pressed.slice(-19), id];
    this.engine.shortcut(action);
  }
  progress(playId: number, position: number, duration: number) {
    if (playId !== this.engine.publicState().playId) return;
    if (playId !== this.lastProgress.playId ? position > 0 : position !== this.lastProgress.position) {
      const player = [...this.clients].find(c => c.role === 'player');
      if (player) { this.proven = player; if (this.lastPlayer !== (player.id ?? null)) { this.lastPlayer = player.id ?? null; this.scheduleSave(); } this.moved = { by: player, at: Date.now() }; for (const c of this.clients) c.silent = false; }
    }
    this.lastProgress = { playId, position };
    const m = JSON.stringify({ type: 'progress', playId, position, duration } satisfies ServerMessage);
    for (const c of this.clients) if (c.role !== 'player' && c.ws.readyState === 1) c.ws.send(m);
    this.engine.playerProgress(playId, position);
  }
  closeOverlays() {
    for (const c of this.clients) if (c.kind === 'overlay') { c.ws.send(JSON.stringify({ type: 'revoked' } satisfies ServerMessage)); c.ws.close(4001, 'revoked'); }
  }

  // ───────── twitch chat ─────────
  async token(force = false): Promise<string> {
    const tw = await this.d.db.twitchAccount.findUniqueOrThrow({ where: { userId: this.userId } });
    const key = this.d.env.ENCRYPTION_KEY;
    if (!force && tw.expiresAt.getTime() > Date.now() + 60_000) return decrypt(tw.accessTokenEnc, key);
    const t = await this.d.twitch.refresh(decrypt(tw.refreshTokenEnc, key));
    await this.d.db.twitchAccount.update({ where: { userId: this.userId }, data: {
      accessTokenEnc: encrypt(t.accessToken, key), refreshTokenEnc: encrypt(t.refreshToken, key), expiresAt: t.expiresAt, scopes: t.scopes } });
    return t.accessToken;
  }

  startChat() {
    if (this.chat || !this.d.twitch.configured) return;
    this.chat = new EventSubChat({
      api: this.d.twitch, broadcasterId: this.twitchId,
      getToken: f => this.token(f),
      onMessage: m => void this.fromChat({ login: m.login, name: m.name, roles: m.roles }, m.text).catch(e => this.d.log('chat command failed', String(e))),
      onStatus: status => this.setChatStatus(status),
      log: this.d.log,
    });
    this.chat.start();
  }
  stopChat() { this.chat?.stop(); this.chat = null; }
  /** after a new Twitch login: don't wait for the slow retry, and replace a chat stopped by a revocation */
  restartChat() { this.stopChat(); this.startChat(); }

  private setChatStatus(status: ChatStatus) {
    if (status === this.chatStatus) return;
    this.chatStatus = status;
    this.broadcast({ type: 'chat', status }, 'dashboard');
    // one write at a time, in order: a late 'reconnecting' must not overwrite 'connected'
    this.statusWrite = this.statusWrite.then(() => this.d.db.twitchAccount.updateMany({ where: { userId: this.userId }, data: { status } })).catch(() => {});
  }

  private lastVoiceMessage = { text: '', at: -Infinity };
  /** a message the streamer asked for by voice. Works with the automatic answers off: this one was asked for */
  async voiceMessage(text: string, now = Date.now()): Promise<string | null> {
    if (!(await this.d.db.twitchAccount.findUnique({ where: { userId: this.userId }, select: { userId: true } }))) return 'conecte a Twitch em Integrações para mandar mensagens no chat';
    // one sentence heard twice must not repeat it
    if (text === this.lastVoiceMessage.text && now - this.lastVoiceMessage.at < 5000) return 'essa mensagem acabou de ir para o chat';
    const before = this.lastVoiceMessage;
    this.lastVoiceMessage = { text, at: now };
    const problem = await this.say(text);
    if (problem) this.lastVoiceMessage = before;
    return problem;
  }

  /** using it now: a widget open, the chat connected, and the streamer lets the site write there */
  get reachable() { return !!this.chat && this.chatStatus === 'connected' && this.chatReplies && [...this.clients].some(c => c.kind === 'overlay' && c.ws.readyState === 1); }
  announce(text: string) { return this.say(text); }

  /** null when the message is in the chat, otherwise why it is not */
  private async say(text: string): Promise<string | null> {
    try {
      let r = await this.d.twitch.sendChat(await this.token(), this.twitchId, text);
      if (r.status === 401) r = await this.d.twitch.sendChat(await this.token(true), this.twitchId, text);
      return r.problem;
    } catch (e) { this.d.log('send chat failed', String(e)); return 'a Twitch não respondeu'; }
  }

  async shutdown() { this.stopWatch(); this.stopChat(); await this.statusWrite; await this.flush(); }
}

/** One runtime per channel, created on demand and kept while the process lives. */
export class Runtimes {
  private map = new Map<string, Promise<ChannelRuntime>>();
  constructor(private d: Deps) {}

  get(userId: string): Promise<ChannelRuntime> {
    let p = this.map.get(userId);
    if (!p) {
      p = this.d.db.user.findUniqueOrThrow({ where: { id: userId } })
        .then(u => new ChannelRuntime(u.id, u.login, u.twitchId, this.d).load());
      p.catch(() => this.map.delete(userId));
      this.map.set(userId, p);
    }
    return p;
  }
  forget(userId: string) { this.map.delete(userId); }
  async loaded() { return Promise.all([...this.map.values()]); }

  /** resume chat listeners after a restart */
  async boot() {
    const accounts = await this.d.db.twitchAccount.findMany({ where: { chatEnabled: true, user: { blocked: false } }, select: { userId: true } });
    await Promise.all(accounts.map(a => this.get(a.userId).catch(e => this.d.log('boot channel failed', String(e)))));
  }
  private noticeAt = -Infinity;
  /** warns the channels that are using the site that it is about to be updated; twice in a row counts as one */
  async announceUpdate(news = '', now = Date.now()) {
    if (now - this.noticeAt < NOTICE_AGAIN_MS) return { sent: 0, failed: 0, repeated: true };
    this.noticeAt = now;
    const problems = await Promise.all((await this.loaded()).filter(r => r.reachable).map(r => r.announce(updateNotice(news))));
    return { sent: problems.filter(p => p === null).length, failed: problems.filter(p => p !== null).length, repeated: false };
  }
  async shutdown() { for (const r of await this.loaded()) await r.shutdown(); }
}
