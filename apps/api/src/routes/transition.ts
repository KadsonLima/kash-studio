import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { MAX_TRANSITIONS, TransitionListSchema, type SavedTransition } from '@kash/contracts';
import { HttpError, requireUser } from '../auth.ts';
import { encrypt, randomToken, sha256 } from '../crypto.ts';
import type { AppCtx } from '../app.ts';

/** Saved scene transitions. Only the settings live here: the browser makes the video and OBS plays it from the user's disk. */
export function transitionRoutes(app: FastifyInstance, { db, env }: AppCtx) {
  const type = 'transition', Id = z.object({ id: TransitionListSchema.element.shape.id });
  // one unreadable entry must not hide the others
  const read = (raw: unknown): SavedTransition[] => (Array.isArray(raw) ? raw : []).flatMap(x => { const r = TransitionListSchema.element.safeParse(x); return r.success ? [r.data] : []; });

  async function change(userId: string, edit: (list: SavedTransition[]) => SavedTransition[]) {
    const token = randomToken();  // the table asks for one; transitions have no address
    await db.widget.createMany({ skipDuplicates: true, data: { userId, type, draft: [], published: [], tokenHash: sha256(token), tokenEnc: encrypt(token, env.ENCRYPTION_KEY) } });
    await db.$transaction(async tx => {
      // two tabs saving at once: the second waits and edits what the first left
      await tx.$queryRaw`SELECT id FROM "Widget" WHERE "userId" = ${userId} AND type = ${type} FOR UPDATE`;
      const where = { userId_type: { userId, type } }, w = await tx.widget.findUniqueOrThrow({ where });
      const list = edit(read(w.published)) as unknown as Prisma.InputJsonValue;
      await tx.widget.update({ where, data: { draft: list, published: list, publishedAt: new Date() } });
    });
  }

  app.get('/api/transitions', async req => {
    const w = await db.widget.findUnique({ where: { userId_type: { userId: requireUser(req).id, type } } });
    return { items: read(w?.published) };
  });

  app.put('/api/transitions/:id', async req => {
    const u = requireUser(req), { id } = Id.parse(req.params);
    const item = TransitionListSchema.element.parse({ ...(req.body as object), id }), { logo, background, sound } = item.config;
    const images = [...new Set([logo?.asset, background?.asset].filter(x => x !== undefined))];
    if (await db.asset.count({ where: { id: { in: images }, userId: u.id, mime: { startsWith: 'image/' } } }) !== images.length) throw new HttpError(400, 'uma das imagens não existe mais: envie de novo');
    if (sound.asset && !(await db.asset.count({ where: { id: sound.asset, userId: u.id, mime: 'audio/wav' } }))) throw new HttpError(400, 'o seu som não existe mais: envie de novo');
    await change(u.id, list => {
      if (list.some(t => t.id === id)) return list.map(t => (t.id === id ? item : t));
      if (list.length >= MAX_TRANSITIONS) throw new HttpError(400, `você já tem ${MAX_TRANSITIONS} transições: apague uma para salvar outra`);
      return [...list, item];
    });
    return { ok: true };
  });

  app.delete('/api/transitions/:id', async req => {
    const u = requireUser(req), { id } = Id.parse(req.params);
    await change(u.id, list => list.filter(t => t.id !== id));
    return { ok: true };
  });
}
