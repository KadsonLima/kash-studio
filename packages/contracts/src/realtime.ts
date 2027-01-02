import { z } from 'zod';
import type { DjVoice } from './dj.ts';
import type { WidgetDesign } from './design.ts';

export type TrackSource = 'chat' | 'panel' | 'playlist' | 'fallback' | 'related';
/** nobody asked for it: the backup playlist or a song similar to the last one */
export const isAuto = (s: TrackSource) => s === 'fallback' || s === 'related';

export interface PublicTrack {
  key: string;            // unique per queue entry (the same video can be queued twice)
  videoId: string;
  title: string;
  requester: { login: string; name: string } | null;
  source: TrackSource;
  groupId?: string;       // all tracks of one playlist request share it
  durationSec?: number;
}

export interface Notice { id: number; kind: 'success' | 'error'; text: string }

// what overlays and the dashboard receive; nothing private (no settings, no tokens, no blocklists)
export interface PublicState {
  current: PublicTrack | null;
  playId: number;          // bumps every time a track (re)starts; the player echoes it back so stale events are dropped
  paused: boolean;
  volume: number;
  queue: PublicTrack[];
  requestsOpen: boolean;
  votes: { count: number; needed: number };
  ranking: { name: string; count: number }[];
  lyrics: [number, string][] | null;
  lyricsStatus: 'off' | 'searching' | 'found' | 'none';
  lyricsOffset: number;    // seconds the streamer moved the lyrics of this video; positive = later
  commandNames: { request: string; skip: string; remove: string; votesNeeded: number };
  playerConnected: boolean;
  pauseWhenHidden: boolean;
}

// 'error:*' stays until the chat really connects again, so the panel can explain the cause and the fix
export const CHAT_STATUSES = [
  'connected', 'reconnecting', 'disconnected',
  'error:config',      // Twitch refuses the app's client id/secret: only the server operator can fix it
  'error:token',       // the streamer's login is no longer valid: log in again
  'error:permission',  // the login lacks the chat permission: log in again
  'error:revoked',     // the streamer removed the app at Twitch: log in again
  'error:subscribe',   // Twitch unreachable or refusing for another reason: we keep trying
] as const;
export type ChatStatus = (typeof CHAT_STATUSES)[number];

/** what a command answered in the Twitch chat. off: the owner turned answers off, so nothing was sent */
export interface ChatReply { id: number; text: string; status: 'sent' | 'off' | 'failed'; problem?: string }

export type ServerMessage =
  | { type: 'hello'; role: 'player' | 'mirror' | 'dashboard'; position: number; state: PublicState;  // position: where the current track is, so a reloaded overlay resumes
      design: WidgetDesign | null; assetBase: string }
  | { type: 'state'; state: PublicState }
  | { type: 'design'; design: WidgetDesign }
  | { type: 'role'; role: 'player' | 'mirror'; position: number }
  | { type: 'progress'; playId: number; position: number; duration: number }
  | { type: 'notice'; notice: Notice }
  | { type: 'chat'; status: ChatStatus }  // dashboards only
  | { type: 'reply'; reply: ChatReply }   // dashboards only
  | { type: 'seek'; playId: number; position: number }
  | { type: 'dj'; line: string; volume: number; voice: DjVoice; url: string | null }  // only the overlay that plays the music. url: a recording made on the site; null = one of `voice` that comes with the page
  | { type: 'revoked' };

// the only things an overlay may tell the server; validated on every message
/** what the shortcuts can do, on the panel and from OBS (kash-atalhos.lua sends these names) */
export const SHORTCUTS = ['skip', 'back', 'rewind', 'forward', 'toggle', 'volumeUp', 'volumeDown'] as const;
export type Shortcut = (typeof SHORTCUTS)[number];

export const PlayerMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('started'), playId: z.number().int(), duration: z.number().min(0).max(86400), title: z.string().max(300) }),
  z.object({ type: z.literal('progress'), playId: z.number().int(), position: z.number().min(0).max(86400), duration: z.number().min(0).max(86400) }),
  z.object({ type: z.literal('ended'), playId: z.number().int() }),
  z.object({ type: z.literal('error'), playId: z.number().int(), code: z.number().int() }),
  z.object({ type: z.literal('paused'), playId: z.number().int(), paused: z.boolean() }),
  // a shortcut pressed in OBS. Every open widget may get the same press, so it carries an id and counts once
  z.object({ type: z.literal('shortcut'), id: z.string().regex(/^[\w-]{1,40}$/), action: z.enum(SHORTCUTS) }),
  z.object({ type: z.literal('ping') }),
]);
export type PlayerMessage = z.infer<typeof PlayerMessageSchema>;

// standard domain events (docs/ARCHITECTURE.md); persisted in MusicEvent and published on the channel bus
export const EVENT_TYPES = [
  'music.requested', 'music.started', 'music.paused', 'music.resumed', 'music.finished', 'music.skipped',
  'music.removed', 'music.failed', 'queue.updated', 'queue.cleared', 'volume.changed', 'vote.updated', 'ranking.reset',
  'settings.updated', 'theme.updated', 'widget.connected', 'widget.disconnected',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
