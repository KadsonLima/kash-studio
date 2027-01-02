import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { DJ_BUILT_IN, type DjVoice } from '@kash/contracts';
import { HttpError, requireAdmin, requireRecorder, requireUser } from '../auth.ts';
import { DJ_LINE_IDS } from '../djVoices.ts';
import { isWav } from './assets.ts';
import type { AppCtx } from '../app.ts';

const MAX_LINE = 1.6 * 1024 * 1024;  // 15 s of one-channel sound
const Id = z.object({ id: z.string().uuid() });

// Voices for the DJ. People with the "recorder" role record the lines; nothing is heard by anybody else before an admin approves it.
export function djRoutes(app: FastifyInstance, { db, djVoices }: AppCtx) {
  const sound = async (reply: FastifyReply, userId: string, id: string, cache: string) => {
    const body = await djVoices.read(userId, id);
    if (!body) throw new HttpError(404, 'não encontrado');
    return reply.headers({ 'content-type': 'audio/wav', 'cache-control': cache, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" }).send(body);
  };
  const mine = async (req: FastifyRequest) => {
    const u = requireRecorder(req), v = await db.djVoice.findUnique({ where: { userId: u.id }, include: { recordings: { select: { id: true, line: true, approved: true } } } });
    return { consent: !!v, live: !!v?.live, name: v?.name ?? u.displayName, recordings: v?.recordings ?? [], ready: v?.base ? DJ_BUILT_IN[v.base as DjVoice] ?? [] : [] };
  };

  app.get('/api/dj/voices', async req => { requireUser(req); return djVoices.options(); });
  app.get('/api/dj/mine', mine);

  /** the recorder agrees to the use of the voice; before that nothing is stored */
  app.post('/api/dj/mine', async req => {
    const u = requireRecorder(req);
    z.object({ consent: z.literal(true) }).parse(req.body);
    // the owner of the site completes the voice that came with it
    const base = u.role === 'admin' && !(await db.djVoice.findUnique({ where: { base: 'jamaica' } })) ? 'jamaica' : null;
    await db.djVoice.upsert({ where: { userId: u.id }, create: { userId: u.id, name: u.displayName.slice(0, 30), base }, update: {} });
    return mine(req);
  });

  app.post('/api/dj/recordings/:line', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async req => {
    const u = requireRecorder(req);
    const { line } = z.object({ line: z.string().refine(l => DJ_LINE_IDS.has(l), 'fala desconhecida') }).parse(req.params);
    const voice = await db.djVoice.findUnique({ where: { userId: u.id } });
    if (!voice) throw new HttpError(409, 'autorize o uso da sua voz antes de gravar');
    const file = await req.file({ limits: { fileSize: MAX_LINE, files: 1 } });
    const buf = await file?.toBuffer().catch(() => null);
    if (!file || !buf || file.file.truncated) throw new HttpError(413, 'a fala pode ter no máximo 15 segundos');
    if (!isWav(buf)) throw new HttpError(415, 'gravação em formato inválido');
    // the approved one stays on air until the new one is approved
    const old = await db.djRecording.findUnique({ where: { voiceId_line_approved: { voiceId: voice.id, line, approved: false } } });
    if (old) await db.djRecording.delete({ where: { id: old.id } });
    const rec = await db.djRecording.create({ data: { voiceId: voice.id, line, size: buf.length } });
    await djVoices.write(u.id, rec.id, buf);
    if (old) await djVoices.remove(u.id, [old.id]);
    return { id: rec.id, line, approved: false };
  });

  const drop = async (where: { id: string; voice?: { userId: string } }) => {
    const r = await db.djRecording.findFirst({ where, include: { voice: true } });
    if (!r) throw new HttpError(404, 'não encontrado');
    await db.djRecording.delete({ where: { id: r.id } });
    await djVoices.remove(r.voice.userId, [r.id]);
    if (r.approved) await djVoices.reload();
    return r;
  };
  app.delete('/api/dj/recordings/:id', async req => { const u = requireRecorder(req); await drop({ id: Id.parse(req.params).id, voice: { userId: u.id } }); return mine(req); });

  app.get('/api/dj/recordings/:id', async (req, reply) => {
    const u = requireRecorder(req);
    const r = await db.djRecording.findFirst({ where: { id: Id.parse(req.params).id, ...(u.role !== 'admin' && { voice: { userId: u.id } }) }, include: { voice: true } });
    if (!r) throw new HttpError(404, 'não encontrado');
    return sound(reply, r.voice.userId, r.id, 'private, max-age=3600');
  });
  // public by unguessable id, like /media: OBS has no session. Only what an admin approved
  app.get('/media/dj/:id', async (req, reply) => {
    const r = await db.djRecording.findFirst({ where: { id: Id.parse(req.params).id, approved: true, voice: { live: true } }, include: { voice: true } });
    if (!r) throw new HttpError(404, 'não encontrado');
    return sound(reply, r.voice.userId, r.id, 'public, max-age=86400');
  });

  // ───────── admin ─────────
  app.get('/api/admin/dj-voices', async req => {
    requireAdmin(req);
    const rows = await db.djVoice.findMany({ orderBy: { consentAt: 'desc' }, include: { user: { select: { login: true } }, recordings: { select: { id: true, line: true, approved: true } } } });
    return rows.map(({ user, userId: _, ...v }) => ({ ...v, login: user.login, lines: new Set(v.recordings.map(r => r.line)).size }));
  });

  app.patch('/api/admin/dj-voices/:id', async req => {
    const admin = requireAdmin(req), { id } = Id.parse(req.params);
    const b = z.object({ name: z.string().trim().min(1).max(30).optional(), description: z.string().trim().max(80).optional(), live: z.boolean().optional(),
      approve: z.array(z.string().uuid()).max(500).optional() }).strict().parse(req.body);  // the recordings the admin has seen: one that arrived meanwhile stays waiting
    const v = await db.djVoice.findUnique({ where: { id }, include: { recordings: true } });
    if (!v) throw new HttpError(404, 'não encontrado');
    const fresh = v.recordings.filter(r => !r.approved && b.approve?.includes(r.id)), lines = new Set(fresh.map(r => r.line));
    const replaced = v.recordings.filter(r => r.approved && lines.has(r.line)).map(r => r.id);
    if (b.live && !fresh.length && !v.recordings.some(r => r.approved)) throw new HttpError(400, 'aprove alguma fala primeiro');
    await db.$transaction([
      db.djRecording.deleteMany({ where: { id: { in: replaced } } }),
      db.djRecording.updateMany({ where: { id: { in: fresh.map(r => r.id) } }, data: { approved: true } }),
      db.djVoice.update({ where: { id }, data: { name: b.name, description: b.description, live: b.live } }),
      db.auditLog.create({ data: { actorId: admin.id, action: 'admin.djVoice.update', target: id, data: { ...b, approve: fresh.length } } }),
    ]);
    await djVoices.remove(v.userId, replaced);
    await djVoices.reload();
    return { ok: true };
  });

  app.delete('/api/admin/dj-recordings/:id', async req => {
    const admin = requireAdmin(req), r = await drop({ id: Id.parse(req.params).id });
    await db.auditLog.create({ data: { actorId: admin.id, action: 'admin.djRecording.delete', target: r.voiceId, data: { line: r.line } } });
    return { ok: true };
  });
}
