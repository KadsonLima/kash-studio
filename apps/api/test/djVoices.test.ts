import { afterAll, beforeAll, expect, it } from 'vitest';
import { DJ_LINES } from '@kash/contracts';
import { login, setup, socket, type Ctx } from './helpers.ts';

let t: Ctx;
beforeAll(async () => { t = await setup(); });
afterAll(async () => { await t.app.close(); });

const wav = (n = 4800) => { const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b; };
const send = async (cookie: string, line: string, body = wav()) => {
  const form = new FormData(); form.append('file', new Blob([new Uint8Array(body)]), 'x.wav');
  const r = await fetch(`${t.base}/api/dj/recordings/${line}`, { method: 'POST', headers: { cookie, 'x-kash': '1' }, body: form });
  return { status: r.status, body: await r.json() as any };
};

it('only people with the role record, only after agreeing, and nothing plays before an admin approves it', async () => {
  const boss = await login(t, 'chefe'), ana = await login(t, 'gravadora'), other = await login(t, 'curioso');
  const id = (await t.db.user.findUniqueOrThrow({ where: { login: 'gravadora' } })).id;
  expect((await ana.get('/api/dj/mine')).status).toBe(403); expect((await send(ana.cookie, 'chamou')).status).toBe(403);
  expect((await ana.get('/api/admin/dj-voices')).status).toBe(403);
  expect((await boss.call('PATCH', `/api/admin/users/${id}`, { role: 'recorder' })).status).toBe(200);
  expect((await ana.get('/api/admin/dj-voices')).status).toBe(403);  // recording is not administrating
  expect((await send(ana.cookie, 'chamou')).status).toBe(409);
  expect((await ana.post('/api/dj/mine', { consent: false })).status).toBe(400);
  expect((await ana.post('/api/dj/mine', { consent: true })).body).toMatchObject({ consent: true, live: false, recordings: [] });
  expect((await send(ana.cookie, 'inventada')).status).toBe(400);
  expect((await send(ana.cookie, 'chamou', Buffer.from('<script>alert(1)</script>'.repeat(9)))).status).toBe(415);
  expect((await send(ana.cookie, 'chamou', wav(900_000))).status).toBe(413);
  const first = (await send(ana.cookie, 'chamou')).body, rec = (await send(ana.cookie, 'chamou')).body;  // again: only the last one stays
  expect((await ana.get('/api/dj/mine')).body.recordings).toEqual([{ id: rec.id, line: 'chamou', approved: false }]); expect(first.id).not.toBe(rec.id);

  const hear = (path: string, cookie = '') => fetch(t.base + path, { headers: { cookie } }).then(r => r.status);
  expect(await hear(`/api/dj/recordings/${rec.id}`, ana.cookie)).toBe(200); expect(await hear(`/api/dj/recordings/${rec.id}`, boss.cookie)).toBe(200);
  expect(await hear(`/api/dj/recordings/${rec.id}`, other.cookie)).toBe(403); expect(await hear(`/media/dj/${rec.id}`)).toBe(404);

  const voice = (await boss.get('/api/admin/dj-voices')).body[0];
  expect(voice).toMatchObject({ login: 'gravadora', live: false, base: null });
  expect((await boss.call('PATCH', `/api/admin/dj-voices/${voice.id}`, { live: true })).status).toBe(400);
  expect((await other.call('PATCH', '/api/music/settings', { dj: { voice: voice.id } })).status).toBe(400);
  expect((await boss.call('PATCH', `/api/admin/dj-voices/${voice.id}`, { approve: [rec.id], live: true, name: 'Gravadora', description: 'Calma.' })).status).toBe(200);
  expect(await hear(`/media/dj/${rec.id}`)).toBe(200);
  expect((await other.get('/api/dj/voices')).body).toContainEqual({ id: voice.id, name: 'Gravadora', description: 'Calma.', lines: 1 });

  // the widget of somebody who chose it gets the address, and silence for what was not recorded
  expect((await other.call('PATCH', '/api/music/settings', { dj: { enabled: true, voice: voice.id } })).status).toBe(200);
  const token = ((await other.get('/api/widget')).body.overlayUrl as string).split('/').pop();
  const player = socket(`${t.wsBase}/ws/overlay?token=${token}`); await player.next('hello');
  expect((await other.post('/api/music/dj', { moment: 'called' })).body.spoke).toBe(true);
  expect(await player.next('dj')).toMatchObject({ line: 'chamou', url: `/media/dj/${rec.id}` });
  expect((await other.post('/api/music/dj', { moment: 'skip' })).body.spoke).toBe(false);

  // a new take waits; the approved one keeps playing until it is approved
  const next = (await send(ana.cookie, 'chamou')).body;
  expect([await hear(`/media/dj/${rec.id}`), await hear(`/media/dj/${next.id}`)]).toEqual([200, 404]);
  await boss.call('PATCH', `/api/admin/dj-voices/${voice.id}`, { approve: [next.id] });
  expect([await hear(`/media/dj/${rec.id}`), await hear(`/media/dj/${next.id}`)]).toEqual([404, 200]);

  // who recorded takes it back: the voice leaves the list and the DJ goes back to the first one
  await other.del(`/api/dj/recordings/${next.id}`); expect(await hear(`/media/dj/${next.id}`)).toBe(200);
  expect((await ana.del(`/api/dj/recordings/${next.id}`)).body.recordings).toEqual([]);
  expect((await other.get('/api/dj/voices')).body.map((v: any) => v.id)).toEqual(['jamaica', 'ana', 'raquel', 'fernando']);
  expect((await other.post('/api/music/dj', { moment: 'called' })).body.spoke).toBe(true);
  const back = await player.next('dj'); expect(DJ_LINES.called).toContain(back.line); expect(back).toMatchObject({ voice: 'jamaica', url: null });
  player.ws.close();
}, 90_000);

it('what the owner records completes the voice that came with the site', async () => {
  const boss = await login(t, 'chefe');
  const before = (await boss.get('/api/dj/voices')).body[0].lines;
  expect((await boss.post('/api/dj/mine', { consent: true })).body.ready).toContain('chamou');
  const rec = (await send(boss.cookie, 'oi-1')).body, voice = (await boss.get('/api/admin/dj-voices')).body.find((v: any) => v.base === 'jamaica');
  await boss.call('PATCH', `/api/admin/dj-voices/${voice.id}`, { approve: [rec.id], live: true });
  const list = (await boss.get('/api/dj/voices')).body;
  expect(list).toHaveLength(4); expect(list[0]).toMatchObject({ id: 'jamaica', lines: before + 1 });
}, 60_000);
