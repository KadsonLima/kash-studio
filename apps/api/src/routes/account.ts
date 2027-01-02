import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { decrypt } from '../crypto.ts';
import { HttpError, requireAdmin, requireUser, SESSION_COOKIE } from '../auth.ts';
import { apiUsage } from '../resolver.ts';
import type { AppCtx } from '../app.ts';

export function accountRoutes(app: FastifyInstance, ctx: AppCtx) {
  const { db, env, twitch, runtimes } = ctx;

  // ───────── integrations ─────────
  app.get('/api/integrations', async req => {
    const u = requireUser(req);
    const tw = await db.twitchAccount.findUnique({ where: { userId: u.id } });
    return {
      twitch: { configured: twitch.configured, linked: !!tw, chatEnabled: !!tw?.chatEnabled, chatReplies: !!tw?.chatReplies, status: tw?.status ?? 'disconnected', scopes: tw?.scopes ?? [] },
      youtube: { searchByName: !!env.YOUTUBE_API_KEY, playlists: !!env.YOUTUBE_API_KEY },
    };
  });

  app.put('/api/integrations/twitch', async req => {
    const u = requireUser(req);
    const b = z.object({ chatEnabled: z.boolean(), chatReplies: z.boolean() }).parse(req.body);
    const tw = await db.twitchAccount.findUnique({ where: { userId: u.id } });
    if (!tw) throw new HttpError(400, 'entre com a Twitch para conectar o chat');
    if (b.chatEnabled && !twitch.configured) throw new HttpError(503, 'integração Twitch não configurada no servidor');
    await db.twitchAccount.update({ where: { userId: u.id }, data: b });
    const r = await runtimes.get(u.id);
    r.chatReplies = b.chatReplies;
    if (b.chatEnabled) r.startChat(); else r.stopChat();
    return { ok: true };
  });

  // unlink: stop listening, revoke the token at Twitch, forget it
  app.post('/api/integrations/twitch/disconnect', async req => {
    const u = requireUser(req);
    const tw = await db.twitchAccount.findUnique({ where: { userId: u.id } });
    (await runtimes.get(u.id)).stopChat();
    if (tw) {
      await twitch.revoke(decrypt(tw.accessTokenEnc, env.ENCRYPTION_KEY));
      await db.twitchAccount.delete({ where: { userId: u.id } });
    }
    return { ok: true };
  });

  // ───────── dashboard summary ─────────
  app.get('/api/dashboard', async req => {
    const u = requireUser(req);
    const r = await runtimes.get(u.id);
    // midnight where the streamer is (the browser sends it); the server runs in UTC
    const q = z.object({ since: z.coerce.date().optional() }).parse(req.query);
    const since = q.since ?? new Date(new Date().setHours(0, 0, 0, 0));
    const where = { userId: u.id, at: { gte: since } };
    const [requests, people, recent, tw] = await Promise.all([
      db.musicEvent.count({ where: { ...where, type: 'music.requested' } }),
      db.musicEvent.findMany({ where: { ...where, type: 'music.requested', login: { not: null } }, distinct: ['login'], select: { login: true } }),
      db.musicEvent.findMany({ where: { userId: u.id, type: 'music.started' }, orderBy: { id: 'desc' }, take: 8 }),
      db.twitchAccount.findUnique({ where: { userId: u.id }, select: { chatEnabled: true, status: true } }),
    ]);
    const played = await db.$queryRaw<{ s: number | null }[]>`SELECT SUM((data->>'playedSec')::float) AS s FROM "MusicEvent" WHERE "userId" = ${u.id} AND at >= ${since} AND type IN ('music.finished','music.skipped','music.failed')`;
    return {
      state: r.state(),
      today: { requests, participants: people.length, playedSec: Math.round(Number(played[0]?.s ?? 0)) },
      recent: recent.map(e => ({ at: e.at, title: e.title, videoId: e.videoId, name: e.name })),
      chat: { enabled: !!tw?.chatEnabled, status: tw?.status ?? 'disconnected' },
    };
  });

  // ───────── account removal (all data, files and tokens) ─────────
  app.delete('/api/account', async (req, reply) => {
    const u = requireUser(req);
    const { confirm } = z.object({ confirm: z.string() }).parse(req.body);
    if (confirm !== u.login) throw new HttpError(400, 'digite seu login para confirmar');
    const r = await runtimes.get(u.id);
    r.stopChat(); r.closeOverlays();
    const tw = await db.twitchAccount.findUnique({ where: { userId: u.id } });
    if (tw) await twitch.revoke(decrypt(tw.accessTokenEnc, env.ENCRYPTION_KEY));
    await db.user.delete({ where: { id: u.id } });
    await rm(join(resolve(env.STORAGE_DIR), u.id), { recursive: true, force: true });
    await db.auditLog.create({ data: { actorId: null, action: 'account.delete', target: u.id } });
    runtimes.forget(u.id);
    await ctx.djVoices.reload();
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  // ───────── platform announcement (public) ─────────
  app.get('/api/system', async () => ctx.system);

  // ───────── admin ─────────
  app.get('/api/admin/overview', async req => {
    requireAdmin(req);
    const week = new Date(Date.now() - 7 * 864e5), day = new Date(Date.now() - 864e5);
    const [users, active, chats, storage, requests24h, failures, audit] = await Promise.all([
      db.user.count(), db.user.count({ where: { lastLoginAt: { gte: week } } }),
      db.twitchAccount.groupBy({ by: ['status'], where: { chatEnabled: true }, _count: true }),
      db.asset.aggregate({ _sum: { size: true } }),
      db.musicEvent.count({ where: { type: 'music.requested', at: { gte: day } } }),
      db.musicEvent.findMany({ where: { type: 'music.failed', at: { gte: day } }, orderBy: { id: 'desc' }, take: 20, include: { user: { select: { login: true } } } }),
      db.auditLog.findMany({ orderBy: { id: 'desc' }, take: 30 }),
    ]);
    const live = await runtimes.loaded();
    return {
      users, activeUsers7d: active, chats: chats.map(c => ({ status: c.status, count: c._count })),
      overlaysConnected: live.filter(r => r.engine.playerConnected).length, channelsLoaded: live.length,
      storageBytes: storage._sum.size ?? 0, requests24h, apiUsage,
      failures: failures.map(f => ({ at: f.at, login: f.user.login, videoId: f.videoId, title: f.title })),
      audit: audit.map(a => ({ ...a, id: String(a.id) })),
      system: ctx.system,
    };
  });

  app.get('/api/admin/users', async req => {
    requireAdmin(req);
    const { q } = z.object({ q: z.string().max(40).default('') }).parse(req.query);
    return db.user.findMany({ where: q ? { login: { contains: q.toLowerCase() } } : {}, orderBy: { createdAt: 'desc' }, take: 100,
      select: { id: true, login: true, displayName: true, role: true, plan: true, blocked: true, createdAt: true, lastLoginAt: true } });
  });

  app.patch('/api/admin/users/:id', async req => {
    const admin = requireAdmin(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = z.object({ blocked: z.boolean().optional(), plan: z.enum(['free', 'premium']).optional(), role: z.enum(['user', 'recorder', 'admin']).optional() }).parse(req.body);
    if (id === admin.id && (b.blocked || (b.role && b.role !== 'admin'))) throw new HttpError(400, 'você não pode bloquear ou rebaixar a si mesmo');
    await db.user.update({ where: { id }, data: b });
    if (b.blocked) {
      await db.session.deleteMany({ where: { userId: id } });
      const r = await runtimes.get(id); r.stopChat(); r.closeOverlays();
    }
    await db.auditLog.create({ data: { actorId: admin.id, action: 'admin.user.update', target: id, data: b } });
    return { ok: true };
  });

  app.put('/api/admin/system', async req => {
    const admin = requireAdmin(req);
    const b = z.object({ maintenance: z.boolean(), announcement: z.string().max(300) }).parse(req.body);
    await db.systemSetting.upsert({ where: { key: 'system' }, create: { key: 'system', value: b }, update: { value: b } });
    ctx.system = b;
    await db.auditLog.create({ data: { actorId: admin.id, action: 'admin.system.update', data: b } });
    return b;
  });
}
