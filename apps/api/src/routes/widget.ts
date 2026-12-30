import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { DesignSchema, buildPreset, type WidgetDesign } from '@kash/contracts';
import { HttpError, requireUser } from '../auth.ts';
import { decrypt, encrypt, randomToken, sha256 } from '../crypto.ts';
import { limitsFor } from '../plans.ts';
import type { AppCtx } from '../app.ts';

export function widgetRoutes(app: FastifyInstance, ctx: AppCtx) {
  const { db, env, runtimes } = ctx;
  const json = (d: WidgetDesign) => d as unknown as Prisma.InputJsonValue;

  async function widgetOf(userId: string) {
    const where = { userId_type: { userId, type: 'music' } };
    const w = await db.widget.findUnique({ where });
    if (w) return w;
    const token = randomToken();
    const design = json(buildPreset('classic', 'full'));
    // two tabs opening it for the first time must not collide
    await db.widget.createMany({ skipDuplicates: true, data: { userId, type: 'music', draft: design, published: design, publishedAt: new Date(), tokenHash: sha256(token), tokenEnc: encrypt(token, env.ENCRYPTION_KEY) } });
    return db.widget.findUniqueOrThrow({ where });
  }

  const overlayUrl = (tokenEnc: string) => `${env.APP_URL}/overlay/music/${decrypt(tokenEnc, env.ENCRYPTION_KEY)}`;

  /** schema-valid and every referenced image belongs to this user */
  async function validDesign(userId: string, body: unknown): Promise<WidgetDesign> {
    const r = DesignSchema.safeParse(body);
    if (!r.success) throw new HttpError(400, r.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).slice(0, 5).join('; '));
    const ids = [...new Set(r.data.components.map(c => c.props.assetId).filter((x): x is string => !!x))];
    if (ids.length && (await db.asset.count({ where: { userId, id: { in: ids } } })) !== ids.length) throw new HttpError(400, 'o visual usa uma imagem que não está mais nos seus arquivos: troque ou remova essa imagem no editor');
    return r.data;
  }

  app.get('/api/widget', async req => {
    const w = await widgetOf(requireUser(req).id);
    return { draft: w.draft, published: w.published, publishedAt: w.publishedAt, updatedAt: w.updatedAt, overlayUrl: overlayUrl(w.tokenEnc) };
  });

  app.put('/api/widget/draft', async req => {
    const u = requireUser(req);
    const design = await validDesign(u.id, req.body);
    const w = await widgetOf(u.id);
    await db.widget.update({ where: { id: w.id }, data: { draft: json(design) } });
    return { ok: true };
  });

  // OBS keeps the same URL; open overlays get the new design live, playback is not restarted
  app.post('/api/widget/publish', async req => {
    const u = requireUser(req);
    const w = await widgetOf(u.id);
    const design = await validDesign(u.id, w.draft);
    await db.widget.update({ where: { id: w.id }, data: { published: json(design), publishedAt: new Date() } });
    (await runtimes.get(u.id)).broadcast({ type: 'design', design });
    return { ok: true, publishedAt: new Date() };
  });

  app.post('/api/widget/token', async req => {
    const u = requireUser(req);
    const w = await widgetOf(u.id);
    const token = randomToken();
    await db.widget.update({ where: { id: w.id }, data: { tokenHash: sha256(token), tokenEnc: encrypt(token, env.ENCRYPTION_KEY), tokenCreatedAt: new Date() } });
    (await runtimes.get(u.id)).closeOverlays();
    await db.auditLog.create({ data: { actorId: u.id, action: 'widget.token.rotate', target: w.id } });
    return { overlayUrl: `${env.APP_URL}/overlay/music/${token}` };
  });

  // ───────── saved designs ─────────
  app.get('/api/designs', async req => db.savedDesign.findMany({ where: { userId: requireUser(req).id }, orderBy: { updatedAt: 'desc' } }));
  app.post('/api/designs', async req => {
    const u = requireUser(req);
    const b = z.object({ name: z.string().trim().min(1).max(60), data: z.unknown() }).parse(req.body);
    if (await db.savedDesign.count({ where: { userId: u.id } }) >= limitsFor(u).savedDesigns) throw new HttpError(403, 'limite de personalizações salvas do seu plano');
    return db.savedDesign.create({ data: { userId: u.id, name: b.name, data: json(await validDesign(u.id, b.data)) } });
  });
  app.put('/api/designs/:id', async req => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = z.object({ name: z.string().trim().min(1).max(60).optional(), data: z.unknown().optional() }).parse(req.body);
    const r = await db.savedDesign.updateMany({ where: { id, userId: u.id }, data: { ...(b.name && { name: b.name }), ...(b.data !== undefined && { data: json(await validDesign(u.id, b.data)) }) } });
    if (!r.count) throw new HttpError(404, 'não encontrado');
    return { ok: true };
  });
  app.delete('/api/designs/:id', async req => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const r = await db.savedDesign.deleteMany({ where: { id, userId: u.id } });
    if (!r.count) throw new HttpError(404, 'não encontrado');
    return { ok: true };
  });
}
