import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { DJ_ASKS, DJ_TALK_MOMENTS, DJ_VOICE_MOMENTS, MusicSettingsSchema, ROLES, SHORTCUTS, type MusicSettings } from '@kash/contracts';
import { youtubePlaylistId, youtubeVideoId, bareListId, SearchUnavailable } from '@kash/music-engine';
import { HttpError, requireUser } from '../auth.ts';
import { limitsFor } from '../plans.ts';
import type { AppCtx } from '../app.ts';

const Key = z.string().regex(/^[\w-]{1,40}$/);

export function musicRoutes(app: FastifyInstance, { db, runtimes, resolver, djVoices }: AppCtx) {
  const rt = async (req: Parameters<typeof requireUser>[0]) => runtimes.get(requireUser(req).id);
  const owner = (login: string, name: string) => ({ login, name, roles: new Set(['broadcaster' as const]) });

  app.get('/api/music/state', async req => (await rt(req)).state());

  app.post('/api/music/control', async req => {
    const b = z.object({ action: z.enum(['skip', 'back', 'pause', 'resume', 'volume', 'clear', 'open', 'close', 'resetRanking']), value: z.number().min(0).max(100).optional() }).parse(req.body);
    const r = await rt(req), e = r.engine;
    switch (b.action) {
      case 'skip': e.skip(); break;
      case 'back': e.back(); break;
      case 'pause': e.setPaused(true); break;
      case 'resume': e.setPaused(false); break;
      case 'volume': if (b.value === undefined) throw new HttpError(400, 'value obrigatório'); e.setVolume(b.value); break;
      case 'clear': e.clear(); break;
      case 'open': e.setRequestsOpen(true); break;
      case 'close': e.setRequestsOpen(false); break;
      case 'resetRanking': e.resetRanking(); break;
    }
    return r.state();
  });

  app.post('/api/music/shortcut', async req => {
    const { action } = z.object({ action: z.enum(SHORTCUTS) }).parse(req.body), r = await rt(req);
    r.engine.shortcut(action);
    return r.state();
  });

  // the song is on screen but does not move: another open widget takes over, or the only one reloads its player
  app.post('/api/music/unstick', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async req => {
    if (!(await rt(req)).unstick()) throw new HttpError(409, 'O widget de música não está aberto no OBS');
    return { ok: true };
  });

  // the DJ answering a voice command, or small talk
  app.post('/api/music/dj', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async req => {
    const { moment } = z.object({ moment: z.enum([...DJ_VOICE_MOMENTS, ...DJ_TALK_MOMENTS]) }).parse(req.body);
    const r = await rt(req);
    r.djChat.heardVoice();
    const line = r.speak(moment);
    return { ok: true, spoke: !!line, asks: !!line && DJ_ASKS.has(line) };
  });

  // only sends what is saved in the settings
  app.post('/api/music/voice-message', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async req => {
    const { say } = z.object({ say: z.string().max(30) }).parse(req.body), r = await rt(req);
    const m = r.engine.settings.voiceMessages.find(x => x.say === say);
    if (!m) throw new HttpError(404, 'essa mensagem não existe mais');
    const problem = await r.voiceMessage(m.text);
    if (problem) throw new HttpError(409, problem);
    return { ok: true };
  });

  app.put('/api/music/lyrics-offset', async req => {
    const { offset } = z.object({ offset: z.number().min(-60).max(60) }).parse(req.body);
    const r = await rt(req);
    r.engine.setLyricsOffset(Math.round(offset * 10) / 10);
    return r.state();
  });

  // manual add from the panel: same path as chat, as the channel owner
  app.post('/api/music/request', async req => {
    const { text, voice } = z.object({ text: z.string().trim().min(1).max(500), voice: z.boolean().default(false) }).parse(req.body);
    const u = requireUser(req), r = await runtimes.get(u.id);
    await r.engine.request(owner(u.login, u.displayName), text, 'panel', voice);
    return r.state();
  });

  // test console: run a chat line as if a viewer with these badges typed it (owner only, own channel only)
  app.post('/api/music/simulate', async req => {
    const b = z.object({ login: z.string().regex(/^\w{1,25}$/), roles: z.array(z.enum(ROLES)).max(5), text: z.string().max(500) }).parse(req.body);
    const r = await rt(req);
    await r.fromChat({ login: b.login.toLowerCase(), name: b.login, roles: new Set(b.roles) }, b.text);
    return r.state();
  });

  app.post('/api/music/queue/:key/:op', async req => {
    const p = z.object({ key: Key, op: z.enum(['remove', 'top', 'play']) }).parse(req.params);
    const r = await rt(req), e = r.engine;
    const ok = p.op === 'remove' ? e.remove(p.key) : p.op === 'top' ? e.moveToTop(p.key) : e.playNow(p.key);
    if (!ok) throw new HttpError(404, 'item não está mais na fila');
    return r.state();
  });

  app.put('/api/music/queue/order', async req => {
    const { keys } = z.object({ keys: z.array(Key).max(600) }).parse(req.body);
    const r = await rt(req);
    if (!r.engine.reorder(keys)) throw new HttpError(409, 'a fila mudou, recarregue');
    return r.state();
  });

  // block a song: add to the blocklist, drop every queued copy and skip it if it is playing. blocked: false undoes it
  app.post('/api/music/block', async req => {
    const { videoId, blocked } = z.object({ videoId: z.string().regex(/^[\w-]{11}$/), blocked: z.boolean().default(true) }).parse(req.body);
    const r = await rt(req);
    const s = structuredClone(r.engine.settings);
    s.rules.blockedVideos = [...s.rules.blockedVideos.filter(v => v !== videoId), ...(blocked ? [videoId] : [])].slice(-500);
    await r.saveSettings(s);
    if (!blocked) return r.state();
    for (const t of r.state().queue.filter(t => t.videoId === videoId)) r.engine.remove(t.key);
    if (r.state().current?.videoId === videoId) r.engine.skip();
    return r.state();
  });

  app.get('/api/music/settings', async req => (await rt(req)).engine.settings);
  const saveSettings = async (r: Awaited<ReturnType<typeof rt>>, s: MusicSettings) => {
    if (s.fallback.playlistId && !(await db.playlist.findFirst({ where: { id: s.fallback.playlistId, userId: r.userId } })))
      throw new HttpError(400, 'playlist reserva não encontrada');
    await r.saveSettings(s);
    return r.engine.settings;
  };
  app.put('/api/music/settings', async req => { const s = MusicSettingsSchema.parse(req.body); return saveSettings(await rt(req), s); });
  // only what changed, on top of the current settings: a page open for a while must not undo what was changed elsewhere
  app.patch('/api/music/settings', async req => {
    const patch = z.record(z.string(), z.unknown()).parse(req.body), r = await rt(req);
    const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
    const next: Record<string, unknown> = { ...r.engine.settings };
    for (const [k, v] of Object.entries(patch)) next[k] = plain(v) && plain(next[k]) ? { ...(next[k] as object), ...v } : v;
    const s = MusicSettingsSchema.parse(next);
    if (s.dj.voice !== r.engine.settings.dj.voice && !djVoices.exists(s.dj.voice)) throw new HttpError(400, 'essa voz não está mais disponível');
    return saveSettings(r, s);
  });

  // ───────── history & statistics (from the event log) ─────────
  app.get('/api/music/history', async req => {
    const u = requireUser(req);
    const { limit, before } = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50), before: z.coerce.bigint().optional() }).parse(req.query);
    const rows = await db.musicEvent.findMany({ where: { userId: u.id, type: 'music.started', ...(before && { id: { lt: before } }) }, orderBy: { id: 'desc' }, take: limit });
    return rows.map(e => ({ id: String(e.id), at: e.at, videoId: e.videoId, title: e.title, login: e.login, name: e.name, source: (e.data as any)?.source }));
  });

  app.get('/api/music/stats', async req => {
    const u = requireUser(req);
    const q = z.object({ from: z.coerce.date(), to: z.coerce.date(), tz: z.string().max(60).default('UTC') }).parse(req.query);
    const tz = Intl.supportedValuesOf('timeZone').includes(q.tz) || q.tz === 'UTC' ? q.tz : 'UTC';
    const where = { userId: u.id, at: { gte: q.from, lt: q.to } };
    const [byType, topUsers, topSongs, participants, played, hours] = await Promise.all([
      db.musicEvent.groupBy({ by: ['type'], where, _count: true }),
      db.musicEvent.groupBy({ by: ['login'], where: { ...where, type: 'music.requested', login: { not: null } }, _count: true, orderBy: { _count: { login: 'desc' } }, take: 10 }),
      db.musicEvent.groupBy({ by: ['videoId'], where: { ...where, type: 'music.started', videoId: { not: null } }, _count: true, orderBy: { _count: { videoId: 'desc' } }, take: 10 }),
      db.musicEvent.findMany({ where: { ...where, type: 'music.requested', login: { not: null } }, distinct: ['login'], select: { login: true } }),
      db.$queryRaw<{ s: number | null }[]>`SELECT SUM((data->>'playedSec')::float) AS s FROM "MusicEvent" WHERE "userId" = ${u.id} AND at >= ${q.from} AND at < ${q.to} AND type IN ('music.finished','music.skipped','music.failed')`,
      db.$queryRaw<{ h: number; n: bigint }[]>`SELECT EXTRACT(HOUR FROM at AT TIME ZONE 'UTC' AT TIME ZONE ${tz})::int AS h, COUNT(*) AS n FROM "MusicEvent" WHERE "userId" = ${u.id} AND at >= ${q.from} AND at < ${q.to} AND type = 'music.requested' GROUP BY 1 ORDER BY 1`,
    ]);
    const titles = await db.musicEvent.findMany({ where: { userId: u.id, videoId: { in: topSongs.map(s => s.videoId!) }, title: { not: null } }, distinct: ['videoId'], select: { videoId: true, title: true } });
    const names = await db.musicEvent.findMany({ where: { userId: u.id, login: { in: topUsers.map(s => s.login!) }, name: { not: null } }, distinct: ['login'], select: { login: true, name: true } });
    const count = (t: string) => byType.find(b => b.type === t)?._count ?? 0;
    return {
      totals: { requests: count('music.requested'), plays: count('music.started'), skips: count('music.skipped'), votes: count('vote.updated'), failures: count('music.failed'),
                playedSec: Math.round(Number(played[0]?.s ?? 0)), participants: participants.length },
      topUsers: topUsers.map(t => ({ login: t.login, name: names.find(n => n.login === t.login)?.name ?? t.login, count: t._count })),
      topSongs: topSongs.map(t => ({ videoId: t.videoId, title: titles.find(x => x.videoId === t.videoId)?.title ?? t.videoId, count: t._count })),
      byHour: Array.from({ length: 24 }, (_, h) => Number(hours.find(x => x.h === h)?.n ?? 0)),
    };
  });

  // ───────── playlists (fallback) ─────────
  const MAX_ITEMS = 500;
  const Item = z.object({ videoId: z.string().regex(/^[\w-]{11}$/), title: z.string().max(300) });
  const mine = async (userId: string, id: string) => {
    const p = await db.playlist.findFirst({ where: { id, userId } });
    if (!p) throw new HttpError(404, 'playlist não encontrada');
    return p;
  };

  app.get('/api/playlists', async req => db.playlist.findMany({ where: { userId: requireUser(req).id }, orderBy: { createdAt: 'asc' } }));
  app.post('/api/playlists', async req => {
    const u = requireUser(req);
    const { name } = z.object({ name: z.string().trim().min(1).max(80) }).parse(req.body);
    if (await db.playlist.count({ where: { userId: u.id } }) >= limitsFor(u).playlists) throw new HttpError(403, 'limite de playlists do seu plano');
    return db.playlist.create({ data: { userId: u.id, name, items: [] } });
  });
  app.put('/api/playlists/:id', async req => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = z.object({ name: z.string().trim().min(1).max(80), items: z.array(Item).max(500) }).parse(req.body);
    await mine(u.id, id);
    const p = await db.playlist.update({ where: { id }, data: b });
    const r = await runtimes.get(u.id);
    if (r.engine.settings.fallback.playlistId === id) await r.loadFallback();
    return p;
  });
  // add a video link or import a whole YouTube playlist
  app.post('/api/playlists/:id/import', async req => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { url } = z.object({ url: z.string().trim().min(1).max(500) }).parse(req.body);
    const p = await mine(u.id, id);
    const items = p.items as z.infer<typeof Item>[];
    const vid = youtubeVideoId(url), list = youtubePlaylistId(url) ?? (vid ? null : bareListId(url));
    if (items.length >= MAX_ITEMS) throw new HttpError(400, `esta playlist já tem ${MAX_ITEMS} músicas, o máximo`);
    let ids: string[] = [];
    // a link copied while a song plays carries both the song and its playlist: here the playlist is what matters
    try { if (list) ids = await resolver.playlist(list, 5000); }
    catch (e) { if (!(e instanceof SearchUnavailable)) throw e; if (!vid) throw new HttpError(400, 'importar playlists exige YOUTUBE_API_KEY; adicione vídeos um a um'); }
    // YouTube mixes and private lists cannot be read: keep at least the song
    const songOnly = !!list && !ids.length && !!vid;
    if (!ids.length && vid) ids = [vid];
    if (!ids.length) throw new HttpError(400, 'link inválido ou playlist vazia/privada');
    const known = new Set(items.map(i => i.videoId));
    const unknown = [...new Set(ids)].filter(i => !known.has(i)), fresh = unknown.slice(0, MAX_ITEMS - items.length);
    const info = await resolver.videos(fresh);
    const add = fresh.filter(i => info.get(i) !== null).map(i => ({ videoId: i, title: info.get(i)?.title ?? '' }));
    const updated = await db.playlist.update({ where: { id }, data: { items: [...items, ...add] as Prisma.InputJsonValue } });
    const r = await runtimes.get(u.id);
    if (r.engine.settings.fallback.playlistId === id) await r.loadFallback();
    return { playlist: updated, added: add.length, skipped: fresh.length - add.length, left: unknown.length - fresh.length, songOnly };
  });
  app.delete('/api/playlists/:id', async req => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await mine(u.id, id);
    const r = await runtimes.get(u.id);
    if (r.engine.settings.fallback.playlistId === id) {
      const s = structuredClone(r.engine.settings);
      s.fallback = { ...s.fallback, playlistId: null, enabled: false };
      await r.saveSettings(s);
    }
    await db.playlist.delete({ where: { id } });
    return { ok: true };
  });
}
