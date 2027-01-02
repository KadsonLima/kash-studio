import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { imageSize } from 'image-size';
import { HttpError, requireUser } from '../auth.ts';
import { fetchImage } from '../fetchImage.ts';
import { limitsFor } from '../plans.ts';
import type { AppCtx } from '../app.ts';

// the real format comes from the bytes, never from the file name or the browser's content-type
export function sniffImage(b: Buffer): { mime: string; ext: string } | null {
  if (b.length < 12) return null;
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.subarray(0, 6).toString('latin1') === 'GIF87a' || b.subarray(0, 6).toString('latin1') === 'GIF89a') return { mime: 'image/gif', ext: 'gif' };
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

/** plain 16-bit WAV, the one sound format the site stores (the browser converts what the user picks) */
export const isWav = (b: Buffer) => b.length > 44 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 16).toString('latin1') === 'WAVEfmt ' && b.readUInt16LE(20) === 1 && b.readUInt16LE(34) === 16;
const MAX_SOUND = 2 * 1024 * 1024;  // 10 seconds in stereo

const MAX_SIDE = 4096;
export const CATEGORIES = ['geral', 'avatar', 'logo', 'moldura', 'fundo', 'decoracao', 'controle', 'teclas', 'som'] as const;

export function assetRoutes(app: FastifyInstance, { db, env }: AppCtx) {
  const root = resolve(env.STORAGE_DIR);
  const path = (key: string) => join(root, key);

  app.get('/api/assets', async req => {
    const u = requireUser(req);
    const [items, used] = await Promise.all([
      db.asset.findMany({ where: { userId: u.id }, orderBy: { createdAt: 'desc' } }),
      db.asset.aggregate({ where: { userId: u.id }, _sum: { size: true } }),
    ]);
    return { items, usedBytes: used._sum.size ?? 0, quotaBytes: limitsFor(u).storageMb * 1024 * 1024 };
  });

  app.post('/api/assets', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async req => {
    const u = requireUser(req);
    const file = await req.file({ limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 } });
    if (!file) throw new HttpError(400, 'envie um arquivo');
    const buf = await file.toBuffer().catch(() => { throw new HttpError(413, `arquivo maior que ${env.MAX_UPLOAD_MB} MB`); });
    if (file.file.truncated) throw new HttpError(413, `arquivo maior que ${env.MAX_UPLOAD_MB} MB`);
    const sound = isWav(buf), kind = sound ? { mime: 'audio/wav', ext: 'wav' } : sniffImage(buf);
    if (sound && buf.length > MAX_SOUND) throw new HttpError(413, 'o som pode ter no máximo 10 segundos');
    if (!kind) throw new HttpError(415, 'formato não aceito: use PNG, GIF, JPEG ou WebP');
    let dim: { width?: number; height?: number } = { width: 0, height: 0 };
    if (!sound) try { dim = imageSize(buf); } catch { throw new HttpError(415, 'imagem corrompida'); }
    if (!sound && (!dim.width || !dim.height || dim.width > MAX_SIDE || dim.height > MAX_SIDE)) throw new HttpError(400, `dimensões máximas ${MAX_SIDE}×${MAX_SIDE}`);
    const used = (await db.asset.aggregate({ where: { userId: u.id }, _sum: { size: true } }))._sum.size ?? 0;
    if (used + buf.length > limitsFor(u).storageMb * 1024 * 1024) throw new HttpError(413, 'seu espaço de armazenamento acabou');
    const fields = file.fields as Record<string, { value?: unknown } | undefined>;
    const name = String(fields.name?.value ?? file.filename).replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80) || 'imagem';
    const asked = CATEGORIES.find(c => c === fields.category?.value) ?? 'geral', category = sound ? 'som' : asked === 'som' ? 'geral' : asked;
    const asset = await db.asset.create({ data: { userId: u.id, name, category, mime: kind.mime, size: buf.length, width: dim.width!, height: dim.height!, storageKey: '' } });
    const key = `${u.id}/${asset.id}.${kind.ext}`;
    await mkdir(join(root, u.id), { recursive: true });
    await writeFile(path(key), buf);
    return db.asset.update({ where: { id: asset.id }, data: { storageKey: key } });
  });

  // a picture from another site, handed to the page that asked for it. Nothing is stored
  app.post('/api/pictures/open', { config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (req, reply) => {
    requireUser(req);
    const { url } = z.object({ url: z.string().trim().max(2048) }).strict().parse(req.body);
    const { body, mime } = await fetchImage(url, env.MAX_UPLOAD_MB * 1024 * 1024);
    return reply.headers({ 'content-type': mime, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" }).send(body);
  });

  app.patch('/api/assets/:id', async req => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = z.object({ name: z.string().trim().min(1).max(80).optional(), category: z.enum(CATEGORIES).optional() }).parse(req.body);
    const r = await db.asset.updateMany({ where: { id, userId: u.id }, data: b });
    if (!r.count) throw new HttpError(404, 'não encontrado');
    return { ok: true };
  });

  app.delete('/api/assets/:id', async req => {
    const u = requireUser(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const a = await db.asset.findFirst({ where: { id, userId: u.id } });
    if (!a) throw new HttpError(404, 'não encontrado');
    const [w, saved] = await Promise.all([
      db.widget.findMany({ where: { userId: u.id }, select: { draft: true, published: true } }),
      db.savedDesign.findMany({ where: { userId: u.id }, select: { name: true, data: true } }),
    ]);
    const uses = (d: unknown) => JSON.stringify(d).includes(id);
    if (w.some(x => uses(x.draft) || uses(x.published))) throw new HttpError(409, 'esse arquivo está em uso: troque no editor ou nas páginas Controle, Teclas ou Transições antes de apagar');
    const inSaved = saved.find(d => uses(d.data));
    if (inSaved) throw new HttpError(409, `essa imagem está na personalização salva "${inSaved.name}"`);
    await db.asset.delete({ where: { id } });
    await rm(path(a.storageKey), { force: true });
    return { ok: true };
  });

  // public by unguessable id: OBS loads these without a session. Served as plain images or sound only.
  app.get('/media/:id', async (req, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const a = await db.asset.findUnique({ where: { id } });
    if (!a || !a.storageKey) throw new HttpError(404, 'não encontrado');
    const body = await readFile(path(a.storageKey)).catch(() => null);
    if (!body) throw new HttpError(404, 'não encontrado');
    return reply.headers({ 'content-type': a.mime, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'cross-origin' }).send(body);
  });
}
