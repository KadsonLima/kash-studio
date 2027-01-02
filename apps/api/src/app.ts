import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import websocket from '@fastify/websocket';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { PrismaClient } from '@prisma/client';
import { ZodError } from 'zod';
import type { Resolver } from '@kash/music-engine';
import type { Env } from './env.ts';
import { HttpError, registerAuth } from './auth.ts';
import { createResolver } from './resolver.ts';
import { Runtimes } from './runtime.ts';
import { TwitchApi } from './twitch.ts';
import { musicRoutes } from './routes/music.ts';
import { screenRoutes } from './routes/screen.ts';
import { transitionRoutes } from './routes/transition.ts';
import { widgetRoutes } from './routes/widget.ts';
import { assetRoutes } from './routes/assets.ts';
import { djRoutes } from './routes/dj.ts';
import { DjVoices } from './djVoices.ts';
import { accountRoutes } from './routes/account.ts';
import { wsRoutes } from './ws.ts';

export const maskUrl = (u: string) => u.replace(/([?&](?:token|code|state)=)[^&]+/g, '$1***').replace(/(\/overlay\/(?:music|controller|keyboard)\/)[\w-]+/, '$1***');

export interface AppCtx {
  db: PrismaClient;
  env: Env;
  twitch: TwitchApi;
  resolver: Resolver;
  runtimes: Runtimes;
  djVoices: DjVoices;
  system: { maintenance: boolean; announcement: string };
}

export async function buildApp(env: Env, over: { db?: PrismaClient; resolver?: Resolver; twitch?: TwitchApi } = {}): Promise<{ app: FastifyInstance; ctx: AppCtx }> {
  const app = Fastify({
    logger: env.NODE_ENV === 'test' ? false : {
      level: 'info',
      // the OBS token and the OAuth code travel in URLs: mask them before anything is logged
      serializers: { req: r => ({ method: r.method, url: maskUrl(r.url), ip: r.ip }) },
    },
    trustProxy: env.TRUST_PROXY,
    bodyLimit: 256 * 1024,
  });
  const db = over.db ?? new PrismaClient();
  const twitch = over.twitch ?? new TwitchApi(env.TWITCH_CLIENT_ID, env.TWITCH_CLIENT_SECRET);
  const resolver = over.resolver ?? createResolver(env.YOUTUBE_API_KEY);
  const log = (m: string, x?: unknown) => app.log.warn({ detail: x }, m);
  const sys = await db.systemSetting.findUnique({ where: { key: 'system' } });
  const djVoices = new DjVoices(db, env.STORAGE_DIR);
  await djVoices.reload();
  const ctx: AppCtx = {
    db, env, twitch, resolver, djVoices, runtimes: new Runtimes({ db, env, resolver, twitch, djVoices, log }),
    system: (sys?.value as AppCtx['system']) ?? { maintenance: false, announcement: '' },
  };

  await app.register(cookie);
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });
  await app.register(multipart);
  await app.register(websocket, { options: { maxPayload: 4096 } });

  registerAuth(app, ctx);

  // CSRF: browsers cannot send a custom header cross-site without a CORS preflight, and we answer none.
  app.addHook('preHandler', async req => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !req.url.startsWith('/api/')) return;
    const origin = req.headers.origin;
    if (req.headers['x-kash'] !== '1' || (origin && origin !== env.APP_URL)) throw new HttpError(403, 'requisição bloqueada (CSRF)');
  });
  // maintenance: only admins (and login itself) get through
  app.addHook('preHandler', async req => {
    if (ctx.system.maintenance && req.url.startsWith('/api/') && !req.url.startsWith('/api/auth') && req.url !== '/api/system' && req.user?.role !== 'admin')
      throw new HttpError(503, 'plataforma em manutenção');
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
    if (err instanceof ZodError) return reply.code(400).send({ error: 'dados inválidos', issues: err.issues.slice(0, 10).map(i => ({ path: i.path.join('.'), message: i.message })) });
    const e = err as { statusCode?: number; message: string };
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: e.message });
    req.log.error(err);
    return reply.code(500).send({ error: 'erro interno' });
  });

  app.get('/api/health', async () => ({ ok: true }));
  musicRoutes(app, ctx);
  widgetRoutes(app, ctx);
  screenRoutes(app, ctx);
  transitionRoutes(app, ctx);
  assetRoutes(app, ctx);
  djRoutes(app, ctx);
  accountRoutes(app, ctx);
  wsRoutes(app, ctx);

  app.addHook('onClose', async () => { await ctx.runtimes.shutdown(); await db.$disconnect(); });
  return { app, ctx };
}
