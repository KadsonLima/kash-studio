import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { User } from '@prisma/client';
import { z } from 'zod';
import { encrypt, randomToken, safeEqual, sha256 } from './crypto.ts';
import type { AppCtx } from './app.ts';

export const SESSION_COOKIE = 'kash_session';
const STATE_COOKIE = 'kash_oauth_state';
const SESSION_DAYS = 30;

declare module 'fastify' {
  interface FastifyRequest { user: User | null }
}

export function registerAuth(app: FastifyInstance, ctx: AppCtx) {
  const { db, env, twitch, runtimes } = ctx;
  const secure = env.APP_URL.startsWith('https://');
  const redirectUri = `${env.APP_URL}/api/auth/twitch/callback`;

  app.decorateRequest('user', null);
  app.addHook('onRequest', async req => {
    const raw = req.cookies[SESSION_COOKIE];
    if (!raw) return;
    const s = await db.session.findUnique({ where: { id: sha256(raw) }, include: { user: true } });
    if (s && s.expiresAt > new Date() && !s.user.blocked) req.user = s.user;
  });

  async function startSession(reply: FastifyReply, req: FastifyRequest, userId: string) {
    const token = randomToken();
    await db.session.create({ data: { id: sha256(token), userId, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5), userAgent: req.headers['user-agent']?.slice(0, 200) } });
    reply.setCookie(SESSION_COOKIE, token, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: SESSION_DAYS * 86400 });
  }

  async function upsertUser(twitchId: string, login: string, displayName: string, avatarUrl: string | null) {
    const role = env.ADMIN_LOGINS.includes(login.toLowerCase()) ? 'admin' : undefined;
    return db.user.upsert({
      where: { twitchId },
      create: { twitchId, login: login.toLowerCase(), displayName, avatarUrl, ...(role && { role }) },
      update: { login: login.toLowerCase(), displayName, avatarUrl, lastLoginAt: new Date(), ...(role && { role }) },
    });
  }

  app.get('/api/auth/config', async () => ({ twitch: twitch.configured, devLogin: env.DEV_LOGIN }));

  app.get('/api/auth/twitch/login', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (_req, reply) => {
    if (!twitch.configured) return reply.code(503).send({ error: 'Login com Twitch não configurado (TWITCH_CLIENT_ID/SECRET)' });
    const state = randomToken(24);
    reply.setCookie(STATE_COOKIE, state, { httpOnly: true, secure, sameSite: 'lax', path: '/api/auth', maxAge: 600 });
    return reply.redirect(twitch.authorizeUrl(redirectUri, state));
  });

  app.get('/api/auth/twitch/callback', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const q = z.object({ code: z.string().max(200).optional(), state: z.string().max(100), error: z.string().max(100).optional() }).safeParse(req.query);
    const expected = req.cookies[STATE_COOKIE];
    reply.clearCookie(STATE_COOKIE, { path: '/api/auth' });
    if (!q.success || !expected || !safeEqual(q.data.state, expected) || !q.data.code) return reply.redirect('/login?erro=oauth');
    try {
      const t = await twitch.exchangeCode(q.data.code, redirectUri);
      const me = await twitch.me(t.accessToken);
      const user = await upsertUser(me.id, me.login, me.display_name, me.profile_image_url || null);
      if (user.blocked) return reply.redirect('/login?erro=bloqueado');
      const data = { accessTokenEnc: encrypt(t.accessToken, env.ENCRYPTION_KEY), refreshTokenEnc: encrypt(t.refreshToken, env.ENCRYPTION_KEY), expiresAt: t.expiresAt, scopes: t.scopes };
      // a new connection starts with the chat working; logging in again keeps what the streamer chose
      const chat = { chatEnabled: t.scopes.includes('user:read:chat'), chatReplies: t.scopes.includes('user:write:chat') };
      const tw = await db.twitchAccount.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data, ...chat }, update: data });
      if (tw.chatEnabled) void runtimes.get(user.id).then(r => { r.chatReplies = tw.chatReplies; r.restartChat(); }).catch(e => req.log.warn({ err: String(e) }, 'chat restart failed'));
      await startSession(reply, req, user.id);
      return reply.redirect('/dashboard');
    } catch (e) {
      req.log.warn({ err: String(e) }, 'twitch oauth failed');
      return reply.redirect('/login?erro=twitch');
    }
  });

  // local development only (refused in production by loadEnv); no Twitch tokens, so chat stays off
  app.post('/api/auth/dev-login', async (req, reply) => {
    if (!env.DEV_LOGIN) return reply.code(404).send({ error: 'not found' });
    const { login } = z.object({ login: z.string().regex(/^\w{3,25}$/) }).parse(req.body);
    const user = await upsertUser(`dev-${login.toLowerCase()}`, login, login, null);
    await startSession(reply, req, user.id);
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const raw = req.cookies[SESSION_COOKIE];
    if (raw) await db.session.deleteMany({ where: { id: sha256(raw) } });
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.post('/api/auth/logout-all', async (req, reply) => {
    const u = requireUser(req);
    await db.session.deleteMany({ where: { userId: u.id } });
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/me', async req => {
    const u = requireUser(req);
    return { id: u.id, login: u.login, displayName: u.displayName, avatarUrl: u.avatarUrl, role: u.role, plan: u.plan };
  });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function requireUser(req: FastifyRequest): User {
  if (!req.user) throw new HttpError(401, 'faça login');
  return req.user;
}
export function requireRecorder(req: FastifyRequest): User {
  const u = requireUser(req);
  if (u.role !== 'recorder' && u.role !== 'admin') throw new HttpError(403, 'somente quem grava vozes');
  return u;
}
export function requireAdmin(req: FastifyRequest): User {
  const u = requireUser(req);
  if (u.role !== 'admin') throw new HttpError(403, 'somente administradores');
  return u;
}
