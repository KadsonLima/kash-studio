import { z } from 'zod';
import type { WidgetDesign } from './design.ts';

export type TrackSource = 'chat' | 'panel' | 'playlist' | 'fallback';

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
  commandNames: { request: string; skip: string; remove: string; votesNeeded: number };
  playerConnected: boolean;
  pauseWhenHidden: boolean;
}

export type ServerMessage =
  | { type: 'hello'; role: 'player' | 'mirror' | 'dashboard'; state: PublicState; design: WidgetDesign | null; assetBase: string }
  | { type: 'state'; state: PublicState }
  | { type: 'design'; design: WidgetDesign }
  | { type: 'role'; role: 'player' | 'mirror' }
  | { type: 'progress'; playId: number; position: number; duration: number }
  | { type: 'notice'; notice: Notice }
  | { type: 'seek'; playId: number; position: number }
  | { type: 'revoked' };

// the only things an overlay may tell the server; validated on every message
export const PlayerMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('started'), playId: z.number().int(), duration: z.number().min(0).max(86400), title: z.string().max(300) }),
  z.object({ type: z.literal('progress'), playId: z.number().int(), position: z.number().min(0).max(86400), duration: z.number().min(0).max(86400) }),
  z.object({ type: z.literal('ended'), playId: z.number().int() }),
  z.object({ type: z.literal('error'), playId: z.number().int(), code: z.number().int() }),
  z.object({ type: z.literal('paused'), playId: z.number().int(), paused: z.boolean() }),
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
