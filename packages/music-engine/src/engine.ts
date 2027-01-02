import type { CommandId, DjMoment, EventType, MusicSettings, Notice, Permission, PublicState, PublicTrack, Role, Shortcut, TrackSource } from '@kash/contracts';
import { COMMAND_IDS, isAuto } from '@kash/contracts';
import { cleanTitle } from './lyrics.ts';
import { isSpotifyCollection, looksLikeLink, spotifyTrackId, youtubePlaylistId, youtubeVideoId } from './links.ts';

export interface VideoInfo { title: string; durationSec?: number; live?: boolean }
/** the feature is not configured on this server */
export class SearchUnavailable extends Error {}
/** configured, but it did not answer (quota used up, YouTube down): says nothing about the song */
export class SearchFailed extends Error {}

// everything that touches the network lives behind this, so the engine stays pure and testable
export interface Resolver {
  /** null = no result; throws SearchUnavailable when name search is not configured, SearchFailed when it did not answer */
  search(query: string): Promise<{ videoId: string } | null>;
  /** per id: info, null = cannot be embedded/removed/private; ids missing from the map are unknown (allowed) */
  videos(ids: string[]): Promise<Map<string, VideoInfo | null>>;
  spotifyTitle(trackId: string): Promise<string | null>;
  /** throws SearchUnavailable when playlists are not configured */
  playlist(listId: string, max: number): Promise<string[]>;
  /** songs similar to this one, best first; empty when nothing is known about it */
  related(videoId: string, title: string): Promise<({ videoId: string } & VideoInfo)[]>;
  lyrics(title: string, durationSec: number, videoId: string): Promise<[number, string][] | null>;
}

export interface FallbackItem { videoId: string; title?: string }

export interface Actor { login: string; name: string; roles: Set<Role> }

export interface Track extends PublicTrack { priority?: boolean; counted?: boolean }  // counted: already in the ranking

export interface Snapshot {
  queue: Track[];
  current: Track | null;
  paused: boolean;
  volume: number;
  playId: number;
  history: Track[];
  fallbackIndex: number;
  ranking: Record<string, { name: string; count: number }>;
  seed?: FallbackItem;                      // the last song somebody chose: similar songs start from it
  recent?: FallbackItem[];                  // what played lately, so similar songs do not repeat
  lyricsOffsets?: Record<string, number>;  // by video, so an adjusted song stays adjusted
}

export interface Effects {
  changed(): void;                                      // persist snapshot + broadcast state
  event(type: EventType, data: Record<string, unknown>): void;
  notice(n: Notice, command?: CommandId): void;         // overlay toast
  reply(text: string, command: CommandId): void;        // answer in the Twitch chat (if enabled)
  seek(playId: number, position: number): void;
  dj?(moment: DjMoment): void;                          // the DJ's voice, if the streamer turned it on
  djChat?(moment: DjMoment): void;                      // the same, for what the chat did: speaks now and then
}

export interface EngineOptions {
  channelLogin: string;
  settings: MusicSettings;
  resolver: Resolver;
  effects: Effects;
  snapshot?: Snapshot | null;
  now?: () => number;
}

const HISTORY = 20, RECENT = 100;
const RELATED_MIN_SEC = 60;       // shorter ones are clips, not songs
const RELATED_RETRY_MS = 60_000;  // after finding nothing (or no answer)
/** a playing track whose position does not move for this long is stuck (ads and slow networks take less) */
export const STUCK_MS = 90_000;
// after this many in a row the player is the problem (e.g. autoplay blocked), not the songs: stop eating the queue
const MAX_STUCK_IN_A_ROW = 2;
/** the same song published twice (clip, lyric video, live) counts as one */
const songName = (t = '') => cleanTitle(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
let keySeq = 0;
const newKey = () => `${Date.now().toString(36)}${(++keySeq).toString(36)}`;
export const emptySnapshot = (): Snapshot =>
  ({ queue: [], current: null, paused: false, volume: 50, playId: 0, history: [], fallbackIndex: 0, ranking: {} });

export class MusicEngine {
  settings: MusicSettings;
  private s: Snapshot;
  private votes = new Set<string>();
  private lyrics: [number, string][] | null = null;
  private lyricsFor = -1;      // playId already searched
  private searching = false;
  private cooldowns = new Map<string, number>();
  private fallback: FallbackItem[] = [];
  private related: { seed: string; items: FallbackItem[] } | null = null;
  private relatedLoading = '';
  private relatedRetryAt = 0;
  private beat = { position: -1, at: 0 };
  private stuckInRow = 0;
  private startedFor = -1;     // last playId the player said it was playing
  private noticeSeq = 0;
  playerConnected = false;
  private readonly channel: string;
  private readonly r: Resolver;
  private readonly fx: Effects;
  private readonly now: () => number;

  constructor(o: EngineOptions) {
    this.channel = o.channelLogin.toLowerCase();
    this.settings = o.settings;
    this.r = o.resolver;
    this.fx = o.effects;
    this.now = o.now ?? Date.now;
    this.s = o.snapshot ? structuredClone(o.snapshot) : emptySnapshot();
    this.beat.at = this.now();
    if (this.s.current) this.startedFor = this.s.playId;  // restarted mid-song: that one was already playing
  }

  snapshot(): Snapshot { return structuredClone(this.s); }

  publicState(): PublicState {
    const c = this.settings.commands;
    return {
      current: this.s.current, playId: this.s.playId, paused: this.s.paused, volume: this.s.volume,
      queue: this.s.queue, requestsOpen: this.settings.rules.requestsOpen,
      votes: { count: this.votes.size, needed: this.settings.rules.votesToSkip },
      ranking: Object.values(this.s.ranking).sort((a, b) => b.count - a.count).slice(0, 10),
      lyrics: this.settings.lyricsEnabled ? this.lyrics : null,
      lyricsStatus: !this.settings.lyricsEnabled ? 'off' : this.lyrics ? 'found' : this.searching || this.lyricsFor !== this.s.playId ? 'searching' : 'none',
      lyricsOffset: (this.s.current && this.s.lyricsOffsets?.[this.s.current.videoId]) || 0,
      commandNames: { request: c.request.name, skip: c.skip.name, remove: c.remove.name, votesNeeded: this.settings.rules.votesToSkip },
      playerConnected: this.playerConnected,
      pauseWhenHidden: this.settings.pauseWhenHidden,
    };
  }

  // ───────────── permissions ─────────────
  can(a: Actor, p: Permission): boolean {
    if (a.login === this.channel || a.roles.has('broadcaster')) return true;
    const allowed = this.settings.permissions[p];
    return allowed.includes('everyone') || allowed.some(r => a.roles.has(r));
  }

  // the owner passes every permission check, which must not make all of their requests jump the queue
  private hasPriority(a: Actor) { return a.login !== this.channel && !a.roles.has('broadcaster') && this.can(a, 'priority'); }

  /** toast on the overlay + answer in the chat, where there is room for more (chat) */
  private say(kind: Notice['kind'], text: string, command?: CommandId, chat = text) {
    this.fx.notice({ id: ++this.noticeSeq, kind, text }, command);
    if (command) this.fx.reply(chat, command);
  }

  // ───────────── chat ─────────────
  /** true when the message is one of the channel's commands, or comes from somebody blocked: nobody else should use it */
  takes(a: Actor, message: string) { return !!this.commandFor((message.trim().split(/\s+/)[0] ?? '').toLowerCase()) || this.settings.rules.blockedUsers.some(u => u.toLowerCase() === a.login); }
  /** a warning on the widget only */
  toast(text: string) { this.fx.notice({ id: ++this.noticeSeq, kind: 'success', text }); }

  async handleChat(a: Actor, message: string): Promise<void> {
    const [word = '', ...rest] = message.trim().split(/\s+/);
    const id = this.commandFor(word.toLowerCase());
    if (!id) return;
    let cmd: CommandId = id;
    if (cmd === 'remove' && /^playlist$/i.test(rest[0] ?? '')) cmd = 'removePlaylist';
    if (this.settings.rules.blockedUsers.some(u => u.toLowerCase() === a.login)) return;

    const cd = this.settings.commands[cmd].cooldownSec;
    if (cd && !this.can(a, 'bypassCooldown')) {
      const k = `${cmd}:${a.login}`, last = this.cooldowns.get(k) ?? 0;
      if (this.now() - last < cd * 1000) return;  // silent, like most bots: no spam answering spam
      this.cooldowns.set(k, this.now());
    }
    const arg = rest.join(' ');
    switch (cmd) {
      case 'request': return this.request(a, arg, 'chat');
      case 'skip': return this.skipBy(a);
      case 'remove': return this.removeOwn(a);
      case 'removePlaylist': return this.removePlaylist(a);
      case 'pause': case 'resume': {
        const to = cmd === 'pause' && !this.s.paused;
        if (!this.can(a, 'pause') || !this.s.current || this.s.paused === to) return;
        this.setPaused(to);
        return this.fx.reply(to ? `⏸️ @${a.name} pausou a música` : `▶️ @${a.name} continuou a música`, cmd);
      }
      case 'volume': {
        if (!this.can(a, 'volume')) return;
        const v = Number(rest[0]);
        if (!rest[0] || !Number.isInteger(v) || v < 0 || v > 100) return this.say('error', `🔊 Volume está em ${this.s.volume} · use ${this.settings.commands.volume.name} 0 a 100`, 'volume');
        this.setVolume(v);
        return this.say('success', `🔊 Volume ${v}`, 'volume');
      }
      case 'clear': if (this.can(a, 'clear')) this.clear(); return;
      case 'queue': {
        const q = this.s.queue;
        return this.say('success', q.length ? `📜 Fila (${q.length}): ` + q.slice(0, 3).map((t, i) => `${i + 1}. ${t.title || t.videoId}${t.requester ? ` (@${t.requester.name})` : ''}`).join(' · ') : '📜 A fila está vazia', 'queue');
      }
      case 'nowPlaying': {
        const c = this.s.current;
        return this.say('success', c ? `🎵 Tocando: ${c.title || c.videoId}${c.requester ? ` — pedido por @${c.requester.name}` : ''} · youtu.be/${c.videoId}` : '🎵 Nada tocando agora', 'nowPlaying');
      }
      case 'top': {
        const top = this.publicState().ranking.slice(0, 3);
        return this.say('success', top.length ? '🏆 ' + top.map((t, i) => `${['👑', '🥈', '🥉'][i]} ${t.name} (${t.count})`).join(' ') : '🏆 Ninguém no ranking ainda', 'top');
      }
      case 'help': {
        const on = COMMAND_IDS.filter(c => this.settings.commands[c].enabled && c !== 'help').map(c => this.settings.commands[c].name);
        return this.say('success', `🎶 Comandos: ${on.join(' ')}`, 'help');
      }
    }
  }

  private commandFor(word: string): CommandId | null {
    for (const id of COMMAND_IDS) {
      const c = this.settings.commands[id];
      if (c.enabled && (c.name === word || c.aliases.includes(word))) return id;
    }
    return null;
  }

  // ───────────── requests ─────────────
  async request(a: Actor, text: string, source: TrackSource, byVoice = false): Promise<void> {
    const rules = this.settings.rules, bypass = this.can(a, 'bypassLimits');
    const fail = (t: string) => this.say('error', `@${a.name}, ${t}`, 'request');
    const refuse = (t: string) => { if (byVoice) this.fx.dj?.('requestRefused'); fail(t); };  // this song will not do, another may
    if (!this.can(a, 'request')) return;
    if (!rules.requestsOpen && !bypass) return fail('os pedidos estão fechados agora');
    text = text.trim();
    if (!text) return fail(`manda o nome ou o link: ${this.settings.commands.request.name} nome da música`);
    if (isSpotifyCollection(text)) return fail('do Spotify só dá pra pedir música avulsa, não playlist/álbum');

    let videoId: string | null;
    try {
      const sp = spotifyTrackId(text);
      if (sp) {
        const title = await this.r.spotifyTitle(sp);
        videoId = title ? (await this.r.search(title))?.videoId ?? null : null;
        if (!videoId) return refuse('não consegui achar essa música. Tente um link direto do YouTube');
      } else if (!looksLikeLink(text)) {
        if (this.hitsKeyword(text)) return refuse('essa música está bloqueada aqui');
        videoId = (await this.r.search(text))?.videoId ?? null;
        if (!videoId) return refuse('não consegui achar essa música. Tente um link direto do YouTube');
      } else {
        videoId = youtubeVideoId(text);
        const list = youtubePlaylistId(text);
        if (!videoId && list) return this.requestPlaylist(a, list, source);
        if (!videoId) return fail(`manda o nome ou o link: ${this.settings.commands.request.name} nome da música`);
      }
    } catch (e) {
      if (e instanceof SearchUnavailable) return fail('a busca por nome está desligada aqui, manda o link do YouTube');
      if (e instanceof SearchFailed) return fail('a busca do YouTube não respondeu agora. Manda o link do YouTube que funciona');
      throw e;
    }

    const info = (await this.r.videos([videoId])).get(videoId);
    if (info === null) return refuse('esse vídeo não pode ser tocado aqui');
    const title = info?.title ?? '';
    if (rules.blockedVideos.includes(videoId) || this.hitsKeyword(title)) return refuse('essa música está bloqueada aqui');
    if (info?.live) return refuse('transmissão ao vivo não dá pra pedir, só música com fim');
    if (info?.durationSec !== undefined) {
      if (info.durationSec > rules.maxDurationSec) return refuse(`essa passa de ${Math.round(rules.maxDurationSec / 60)} min`);
      if (info.durationSec < rules.minDurationSec) return refuse(`essa é curta demais (mínimo ${rules.minDurationSec}s)`);
    }
    // re-checked after the awaits: other requests may have landed meanwhile
    if (this.taken().has(videoId)) return fail('essa já está na fila');
    if (!bypass && this.countOf(a.login) >= rules.maxPerUser) return fail(`você já tem ${rules.maxPerUser} na fila, espera tocar`);
    if (!bypass && this.s.queue.length >= rules.maxQueue) return fail('a fila está cheia');

    const t: Track = { key: newKey(), videoId, title, requester: { login: a.login, name: a.name }, source, durationSec: info?.durationSec };
    this.enqueue([t], this.hasPriority(a));
    const added = `🎵 @${a.name} adicionou: ${title || 'nova música'}`;
    const moment = this.startsNow() ? 'requestNow' : 'request';
    if (byVoice) this.fx.dj?.(moment); else if (source === 'chat') this.fx.djChat?.(moment);
    this.say('success', added, 'request', `${added} · ${this.startsNow() ? 'já vai tocar' : `${this.s.queue.indexOf(t) + 1}ª da fila`}`);
    this.fx.event('music.requested', { login: a.login, name: a.name, videoId, title, source });
    this.afterEnqueue();
  }

  private async requestPlaylist(a: Actor, list: string, source: TrackSource) {
    const rules = this.settings.rules, bypass = this.can(a, 'bypassLimits');
    const fail = (t: string) => this.say('error', `@${a.name}, ${t}`, 'request');
    if (!this.can(a, 'requestPlaylist')) return fail('você não pode pedir playlists aqui');
    const slots = () => Math.min(rules.maxPlaylistItems, bypass ? rules.maxPlaylistItems : rules.maxPerUser - this.countOf(a.login),
                                 bypass ? Infinity : rules.maxQueue - this.s.queue.length);
    if (slots() <= 0) return fail('você já atingiu o limite de pedidos na fila');
    let ids: string[];
    try { ids = await this.r.playlist(list, rules.maxPlaylistItems * 2); }
    catch (e) { if (e instanceof SearchUnavailable) return fail('playlists estão desligadas aqui'); throw e; }
    if (!ids.length) return fail('não consegui ler essa playlist (é pública?)');
    const blocked = this.taken();
    const candidates = [...new Set(ids)].filter(id => !blocked.has(id) && !rules.blockedVideos.includes(id)).slice(0, slots());
    if (!candidates.length) return fail('as músicas dessa playlist já estão na fila');
    const infos = await this.r.videos(candidates);
    const groupId = newKey(), taken = this.taken(), fresh: Track[] = [];
    const room = slots();
    for (const id of candidates) {
      const info = infos.get(id);
      if (fresh.length >= room || info === null || info?.live || taken.has(id)) continue;
      if (info?.durationSec !== undefined && (info.durationSec > rules.maxDurationSec || info.durationSec < rules.minDurationSec)) continue;
      if (info && this.hitsKeyword(info.title)) continue;
      fresh.push({ key: newKey(), videoId: id, title: info?.title ?? '', requester: { login: a.login, name: a.name }, source: 'playlist', groupId });
      if (!rules.allowDuplicates) taken.add(id);
    }
    if (!fresh.length) return fail('nenhuma música dessa playlist pode tocar aqui');
    this.enqueue(fresh, this.hasPriority(a));
    if (source === 'chat') this.fx.djChat?.(this.startsNow() ? 'requestNow' : 'request');
    const added = `🎶 @${a.name} adicionou ${fresh.length} ${fresh.length === 1 ? 'música' : 'músicas'} da playlist`;
    const names = fresh.slice(0, 3).map(t => t.title).filter(Boolean), more = fresh.length - names.length;
    this.say('success', added, 'request', names.length ? `${added}: ${names.join(' · ')}${more ? ` e mais ${more}` : ''}` : added);
    this.fx.event('music.requested', { login: a.login, name: a.name, playlist: list, count: fresh.length, source });
    this.afterEnqueue();
  }

  private hitsKeyword(text: string) {
    const t = text.toLowerCase();
    return this.settings.rules.blockedKeywords.some(k => t.includes(k.toLowerCase()));
  }
  private taken() {
    return new Set(this.settings.rules.allowDuplicates ? [] : [this.s.current, ...this.s.queue].filter(t => t && !isAuto(t.source)).map(t => t!.videoId));
  }
  private countOf(login: string) { return this.s.queue.filter(t => t.requester?.login === login).length; }

  private enqueue(tracks: Track[], priority: boolean) {
    if (!priority) { this.s.queue.push(...tracks); return; }
    tracks.forEach(t => (t.priority = true));
    const at = this.s.queue.findLastIndex(t => t.priority) + 1;  // after earlier priority requests, before everyone else
    this.s.queue.splice(at, 0, ...tracks);
  }

  private startsNow() { const cur = this.s.current; return !cur || (isAuto(cur.source) && this.settings.fallback.interruptForRequests); }
  private afterEnqueue() {
    if (this.startsNow()) this.next('finished');
    else this.changed();
  }

  // ───────────── playback ─────────────
  setFallback(items: FallbackItem[]) {
    this.fallback = items;
    if (this.s.fallbackIndex >= items.length) this.s.fallbackIndex = 0;
    if (!this.s.current && items.length && this.settings.fallback.enabled) this.next('finished');
  }

  private nextFallback(): Track | null {
    if (!this.settings.fallback.enabled || !this.fallback.length) return null;
    for (let tries = this.fallback.length; tries > 0; tries--) {
      const { videoId, title = '' } = this.fallback[this.s.fallbackIndex % this.fallback.length];
      this.s.fallbackIndex = (this.s.fallbackIndex + 1) % this.fallback.length;
      if (this.settings.rules.blockedVideos.includes(videoId) || this.hitsKeyword(title)) continue;
      return { key: newKey(), videoId, title, requester: null, source: 'fallback' };
    }
    return null;
  }

  /** drops a video from the fallback lap without losing the place of the ones after it */
  private dropFallback(videoId: string) {
    const before = this.fallback.slice(0, this.s.fallbackIndex).filter(f => f.videoId === videoId).length;
    this.fallback = this.fallback.filter(f => f.videoId !== videoId);
    this.s.fallbackIndex = this.fallback.length ? (this.s.fallbackIndex - before) % this.fallback.length : 0;
  }

  /** move to the next track. reason only tags the event of the track that is leaving */
  next(reason: 'finished' | 'skipped' | 'failed') {
    const old = this.s.current;
    if (old) {
      this.fx.event(reason === 'finished' ? 'music.finished' : reason === 'skipped' ? 'music.skipped' : 'music.failed',
        { videoId: old.videoId, title: old.title, login: old.requester?.login, source: old.source });
      this.s.history.push(old);
      if (this.s.history.length > HISTORY) this.s.history.shift();
    }
    const t = this.s.queue.shift() ?? this.nextFallback() ?? this.nextRelated();
    this.start(t);
    if (!t) void this.loadRelated();
  }

  // ───────────── similar songs ─────────────
  private blocked(v: FallbackItem) { return this.settings.rules.blockedVideos.includes(v.videoId) || this.hitsKeyword(v.title ?? ''); }
  /** the song to look around: the last one somebody chose, unless it was blocked */
  private seed(): FallbackItem | undefined {
    const s = this.s.seed ?? this.s.history.at(-1);
    return s && this.blocked(s) ? this.s.history.findLast(t => !this.blocked(t)) ?? s : s;
  }
  private nextRelated(): Track | null {
    if (!this.settings.relatedWhenEmpty || !this.related || this.related.seed !== this.seed()?.videoId) return null;
    const played = new Set((this.s.recent ?? []).flatMap(r => [r.videoId, songName(r.title)]));
    for (let v = this.related.items.shift(); v; v = this.related.items.shift()) {
      if (this.blocked(v) || played.has(v.videoId) || (v.title && played.has(songName(v.title)))) continue;
      return { key: newKey(), videoId: v.videoId, title: v.title ?? '', requester: null, source: 'related' };
    }
    const last = this.s.recent?.at(-1);  // used up: go on from where it got to
    if (last) this.s.seed = last;
    return null;
  }
  /** fetched while the song before is still playing when possible, so there is no silence; starts one if nothing plays */
  private async loadRelated() {
    const seed = this.seed();
    if (!this.settings.relatedWhenEmpty || !seed || this.relatedLoading === seed.videoId || this.now() < this.relatedRetryAt) return;
    if (this.related?.seed !== seed.videoId) {
      this.relatedLoading = seed.videoId;
      const found = await this.r.related(seed.videoId, seed.title ?? '').catch(() => []);
      if (this.relatedLoading !== seed.videoId) return;  // a newer song took over
      this.relatedLoading = '';
      const { minDurationSec: min, maxDurationSec: max } = this.settings.rules;
      const items = found.filter(v => !v.live && (v.durationSec === undefined || (v.durationSec >= Math.max(min, RELATED_MIN_SEC) && v.durationSec <= max)));
      if (!items.length) { this.relatedRetryAt = this.now() + RELATED_RETRY_MS; return; }
      this.related = { seed: seed.videoId, items };
    }
    if (this.s.current || this.s.queue.length) return;
    const t = this.nextRelated();
    if (t) this.start(t); else this.relatedRetryAt = this.now() + RELATED_RETRY_MS;
  }

  private start(t: Track | null) {
    this.s.current = t;
    this.s.paused = false;
    this.s.playId++;
    this.votes.clear();
    this.lyrics = null;
    this.searching = false;
    this.beat = { position: -1, at: this.now() };
    if (t && !isAuto(t.source)) {
      // counts when the track starts, not on request, so request-and-remove does not climb the ranking (legacy rule)
      if (t.requester && t.requester.login !== this.channel && t.source !== 'panel' && !t.counted) {
        t.counted = true;  // going back to it does not count again
        const r = (this.s.ranking[t.requester.login] ??= { name: t.requester.name, count: 0 });
        r.name = t.requester.name; r.count++;
      }
    }
    if (t) {
      const song = { videoId: t.videoId, title: t.title };
      this.s.recent = [...(this.s.recent ?? []), song].slice(-RECENT);
      if (t.source !== 'related') { this.s.seed = song; this.relatedRetryAt = 0; }
    }
    if (t) this.fx.event('music.started', { videoId: t.videoId, title: t.title, login: t.requester?.login, name: t.requester?.name, source: t.source });
    this.changed();
  }

  back() {
    this.s.history = this.s.history.filter(t => !this.blocked(t));  // a blocked song does not come back
    if (!this.s.history.length) return this.seekTo(0);
    const cur = this.s.current;
    if (cur && !isAuto(cur.source)) this.s.queue.unshift(cur);
    this.start(this.s.history.pop()!);
  }

  private seekTo(position: number) {
    if (!this.s.current) return;
    this.beat = { position, at: this.now() };  // two quick presses add up before the player reports again
    this.fx.seek(this.s.playId, position);
  }
  /** back or forward inside the song; never past its end, which would skip it */
  seekBy(sec: number) {
    const cur = this.s.current;
    if (!cur || this.beat.position < 0) return;
    this.seekTo(Math.max(0, Math.min(this.beat.position + sec, Math.max(this.beat.position, (cur.durationSec ?? Infinity) - 3))));
  }
  shortcut(a: Shortcut) {
    switch (a) {
      case 'skip': return this.skip();
      case 'back': return this.back();
      case 'rewind': return this.seekBy(-10);
      case 'forward': return this.seekBy(10);
      case 'toggle': return this.setPaused(!this.s.paused);
      case 'volumeUp': return this.setVolume(this.s.volume + 5);
      case 'volumeDown': return this.setVolume(this.s.volume - 5);
    }
  }

  private skipBy(a: Actor) {
    const cur = this.s.current;
    if (!cur) return;
    if (this.can(a, 'skipDirect') || cur.requester?.login === a.login) {
      this.say('success', `⏭️ @${a.name} pulou a música`, 'skip');
      this.fx.djChat?.('skip');
      return this.next('skipped');
    }
    if (!this.can(a, 'voteSkip')) return;
    const voted = this.votes.has(a.login);
    this.votes.add(a.login);
    this.fx.event('vote.updated', { login: a.login, count: this.votes.size, needed: this.settings.rules.votesToSkip });
    if (this.votes.size >= this.settings.rules.votesToSkip) {
      this.say('success', '⏭️ O chat votou e pulou a música', 'skip');
      this.fx.djChat?.('skip');
      return this.next('skipped');
    }
    if (!voted) this.fx.reply(`🗳️ @${a.name} votou para pular (${this.votes.size}/${this.settings.rules.votesToSkip})`, 'skip');
    this.changed();
  }

  private removeOwn(a: Actor) {
    if (!this.can(a, 'removeOwn')) return;
    const i = this.s.queue.map(t => t.requester?.login).lastIndexOf(a.login);
    if (i < 0) return this.say('error', `@${a.name}, você não tem pedido na fila`, 'remove');
    const [t] = this.s.queue.splice(i, 1);
    this.fx.event('music.removed', { videoId: t.videoId, title: t.title, by: a.login });
    this.say('success', `🗑️ @${a.name} tirou o pedido da fila`, 'remove', `🗑️ @${a.name} tirou da fila: ${t.title || 'o pedido'}`);
    this.changed();
  }

  // last playlist of the user (with removeOthers: anyone's); if it is playing, skip it
  private removePlaylist(a: Actor) {
    const any = this.can(a, 'removeOthers');
    const target = [this.s.current, ...this.s.queue].filter(t => t?.groupId && (any || t.requester?.login === a.login)).pop();
    if (!target) return this.say('error', `@${a.name}, não tem playlist ${any ? '' : 'sua '}na fila`, 'removePlaylist');
    const playing = this.s.current?.groupId === target.groupId;
    const before = this.s.queue.length;
    this.s.queue = this.s.queue.filter(t => t.groupId !== target.groupId);
    this.say('success', `🗑️ @${a.name} tirou a playlist (${before - this.s.queue.length + (playing ? 1 : 0)} músicas)`, 'removePlaylist');
    this.fx.event('music.removed', { groupId: target.groupId, by: a.login });
    if (playing) this.next('skipped'); else this.changed();
  }

  // ───────────── panel (owner) actions ─────────────
  skip() { if (this.s.current) this.next('skipped'); }
  setPaused(p: boolean) {
    if (!this.s.current || this.s.paused === p) return;
    this.s.paused = p;
    this.beat.at = this.now();
    this.fx.event(p ? 'music.paused' : 'music.resumed', {});
    this.changed();
  }
  setVolume(v: number) {
    this.s.volume = Math.max(0, Math.min(100, Math.round(v)));
    this.fx.event('volume.changed', { volume: this.s.volume });
    this.changed();
  }
  clear() {
    this.s.queue = [];
    this.fx.event('queue.cleared', {});
    this.say('success', '🧹 Fila limpa', 'clear');
    this.changed();
  }
  remove(key: string) {
    const t = this.s.queue.find(t => t.key === key);
    if (!t) return false;
    this.s.queue = this.s.queue.filter(x => x !== t);
    this.fx.event('music.removed', { videoId: t.videoId, title: t.title, by: this.channel });
    this.changed();
    return true;
  }
  /** keys must be a permutation of the current queue (stale reorders are rejected) */
  reorder(keys: string[]) {
    const byKey = new Map(this.s.queue.map(t => [t.key, t]));
    if (keys.length !== byKey.size || !keys.every(k => byKey.has(k)) || new Set(keys).size !== keys.length) return false;
    this.s.queue = keys.map(k => byKey.get(k)!);
    this.fx.event('queue.updated', {});
    this.changed();
    return true;
  }
  moveToTop(key: string) {
    const t = this.s.queue.find(t => t.key === key);
    if (!t) return false;
    return this.reorder([key, ...this.s.queue.filter(x => x !== t).map(x => x.key)]);
  }
  playNow(key: string) {
    if (!this.moveToTop(key)) return false;
    this.next('skipped');
    return true;
  }
  setRequestsOpen(open: boolean) { this.settings.rules.requestsOpen = open; this.changed(); }
  resetRanking() { this.s.ranking = {}; this.fx.event('ranking.reset', {}); this.changed(); }
  updateSettings(s: MusicSettings) {
    const fallbackWasOn = this.settings.fallback.enabled, relatedWasOn = this.settings.relatedWhenEmpty;
    this.settings = s;
    if ((this.s.current?.source === 'fallback' && !s.fallback.enabled) || (this.s.current?.source === 'related' && !s.relatedWhenEmpty)) this.next('skipped');
    else if (((!fallbackWasOn && s.fallback.enabled) || (!relatedWasOn && s.relatedWhenEmpty)) && !this.s.current) this.next('finished');
    else this.changed();
  }

  // ───────────── player reports (overlay) ─────────────
  // every report carries the playId it refers to; reports for an older track are ignored (dedupe + no replays)
  async playerStarted(playId: number, duration: number, title: string) {
    const cur = this.s.current;
    if (playId !== this.s.playId || !cur) return;
    this.startedFor = playId;
    if (!cur.title && title) cur.title = title.slice(0, 300);
    if (duration) cur.durationSec = Math.round(duration);
    const r = this.settings.rules;
    if (!isAuto(cur.source) && duration > r.maxDurationSec) {
      this.say('error', `⏱️ Passa de ${Math.round(r.maxDurationSec / 60)} min, pulando`);
      return this.next('skipped');
    }
    this.changed();
    if (!this.s.queue.length && !this.settings.fallback.enabled) void this.loadRelated();
    await this.loadLyrics();
  }
  /** once per track; also runs from the progress reports, so it works when turned on (or restarted) mid-song */
  private async loadLyrics() {
    const cur = this.s.current, playId = this.s.playId;
    if (!this.settings.lyricsEnabled || !cur?.title || !cur.durationSec || this.lyricsFor === playId) return;
    this.lyricsFor = playId;
    this.searching = true;
    const lines = await this.r.lyrics(cur.title, cur.durationSec, cur.videoId).catch(() => null);
    if (playId !== this.s.playId) return;
    this.searching = false;
    this.lyrics = lines?.length ? lines : null;
    this.changed();
  }
  setLyricsOffset(sec: number) {
    const id = this.s.current?.videoId;
    if (!id) return;
    const { [id]: _old, ...rest } = this.s.lyricsOffsets ?? {};
    this.s.lyricsOffsets = Object.fromEntries([...Object.entries(rest), ...(sec ? [[id, sec] as const] : [])].slice(-300));
    this.changed();
  }
  /** the player's position, about once a second */
  playerProgress(playId: number, position: number) {
    const cur = this.s.current;
    if (playId !== this.s.playId || !cur) return;
    if (Math.abs(position - this.beat.position) > 0.2) {
      if (this.beat.position >= 0) this.stuckInRow = 0;  // it really moved, so the player works
      this.beat = { position, at: this.now() };
    }
    void this.loadLyrics();
    // livestreams that got past the request check (no API key) never end by themselves
    const max = this.settings.rules.maxDurationSec;
    if (!isAuto(cur.source) && position > max + 30) {
      this.say('error', `⏱️ Passou de ${Math.round(max / 60)} min, pulando`);
      this.next('skipped');
    }
  }
  /** called every few seconds while a player is connected: skips a track that is not moving */
  checkStuck() {
    if (!this.s.current && this.playerConnected && !this.settings.fallback.enabled) void this.loadRelated();
    if (!this.s.current || this.s.paused || !this.playerConnected) { this.beat.at = this.now(); return; }
    if (this.now() - this.beat.at < STUCK_MS || this.stuckInRow >= MAX_STUCK_IN_A_ROW) return;
    this.stuckInRow++;
    this.say('error', '⏭️ A música travou, pulando');
    this.next('failed');
  }
  playerEnded(playId: number) { if (playId === this.s.playId && this.s.current) this.next('finished'); }
  playerError(playId: number) {
    const cur = this.s.current;
    if (playId !== this.s.playId || !cur) return;
    // drop it from the fallback list so a blocked video does not come back every lap
    if (cur.source === 'fallback') this.dropFallback(cur.videoId);
    else if (cur.source !== 'related') this.say('error', '⚠️ Esse vídeo não deixa tocar fora do YouTube, pulando');
    this.next('failed');
  }
  /** changing songs makes YouTube pause the old one, and that can arrive tagged as the new one: only a song that started can be paused */
  playerPaused(playId: number, paused: boolean) { if (playId === this.s.playId && (!paused || this.startedFor === playId)) this.setPaused(paused); }

  setPlayerConnected(on: boolean) { if (this.playerConnected !== on) { this.playerConnected = on; this.beat.at = this.now(); this.changed(); } }

  private changed() { this.fx.changed(); }
}
