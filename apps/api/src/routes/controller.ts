import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { ControllerConfigSchema, DEFAULT_CONTROLLER, type ControllerConfig, type ControllerMessage } from '@kash/contracts';
import { HttpError, requireUser } from '../auth.ts';
import { decrypt, encrypt, randomToken, sha256 } from '../crypto.ts';
import type { AppCtx } from '../app.ts';

const PING_MS = 20_000;
const MAX_OVERLAYS = 10;

/** Controller widget: settings and the OBS address. The overlay reads the gamepad itself and sends nothing here. */
export function controllerRoutes(app: FastifyInstance, { db, env }: AppCtx) {
  const open = new Map<string, Set<WebSocket>>();
  const json = (c: ControllerConfig) => c as unknown as Prisma.InputJsonValue;
  const tell = (userId: string, m: ControllerMessage) => { for (const s of open.get(userId) ?? []) if (s.readyState === s.OPEN) s.send(JSON.stringify(m)); };
  const overlayUrl = (token: string) => `${env.APP_URL}/overlay/controller/${token}`;
  // settings saved by an older version may lack newer options
  const read = (raw: unknown): ControllerConfig => { const r = ControllerConfigSchema.safeParse({ ...DEFAULT_CONTROLLER, ...(raw as object) }); return r.success ? r.data : DEFAULT_CONTROLLER; };

  async function widgetOf(userId: string) {
    const where = { userId_type: { userId, type: 'controller' } };
    const w = await db.widget.findUnique({ where });
    if (w) return w;
    const token = randomToken(), config = json(DEFAULT_CONTROLLER);
    // upsert: two tabs opening the page for the first time must not collide
    return db.widget.upsert({ where, update: {}, create: { userId, type: 'controller', draft: config, published: config, publishedAt: new Date(), tokenHash: sha256(token), tokenEnc: encrypt(token, env.ENCRYPTION_KEY) } });
  }

  app.get('/api/controller', async req => {
    const u = requireUser(req), w = await widgetOf(u.id);
    return { config: read(w.published), overlayUrl: overlayUrl(decrypt(w.tokenEnc, env.ENCRYPTION_KEY)), connected: !!open.get(u.id)?.size };
  });

  app.put('/api/controller', async req => {
    const u = requireUser(req), r = ControllerConfigSchema.safeParse(req.body);
    if (!r.success) throw new HttpError(400, r.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).slice(0, 5).join('; '));
    if (r.data.art && !(await db.asset.count({ where: { id: r.data.art.asset, userId: u.id } }))) throw new HttpError(400, 'a imagem da sua arte não existe mais: envie as peças de novo');
    const w = await widgetOf(u.id);
    await db.widget.update({ where: { id: w.id }, data: { draft: json(r.data), published: json(r.data), publishedAt: new Date() } });
    tell(u.id, { type: 'config', config: r.data });
    return { ok: true };
  });

  app.post('/api/controller/token', async req => {
    const u = requireUser(req), w = await widgetOf(u.id), token = randomToken();
    await db.widget.update({ where: { id: w.id }, data: { tokenHash: sha256(token), tokenEnc: encrypt(token, env.ENCRYPTION_KEY), tokenCreatedAt: new Date() } });
    tell(u.id, { type: 'revoked' });
    for (const s of open.get(u.id) ?? []) s.close(4001, 'revoked');
    await db.auditLog.create({ data: { actorId: u.id, action: 'controller.token.rotate', target: w.id } });
    return { overlayUrl: overlayUrl(token) };
  });

  app.get('/ws/controller', { websocket: true }, async (socket, req) => {
    const q = z.object({ token: z.string().regex(/^[\w-]{20,100}$/) }).safeParse(req.query);
    const w = q.success ? await db.widget.findUnique({ where: { tokenHash: sha256(q.data.token) }, include: { user: { select: { blocked: true } } } }) : null;
    if (!w || w.type !== 'controller' || w.user.blocked) return socket.close(4001, 'invalid token');
    if (socket.readyState !== socket.OPEN) return;
    const mine = open.get(w.userId) ?? new Set<WebSocket>();
    if (mine.size >= MAX_OVERLAYS) return socket.close(4008, 'too many');
    open.set(w.userId, mine.add(socket));
    let alive = true;
    socket.on('pong', () => (alive = true));
    const heartbeat = setInterval(() => { if (!alive) return socket.terminate(); alive = false; socket.ping(); }, PING_MS);
    socket.on('close', () => { clearInterval(heartbeat); mine.delete(socket); if (!mine.size && open.get(w.userId) === mine) open.delete(w.userId); });
    socket.send(JSON.stringify({ type: 'config', config: read(w.published) } satisfies ControllerMessage));
  });
}
