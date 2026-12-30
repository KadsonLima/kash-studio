import { afterAll, beforeAll, expect, it } from 'vitest';
import { DEFAULT_TRANSITION, MAX_TRANSITIONS } from '@kash/contracts';
import { login, setup, type Ctx } from './helpers.ts';

let t: Ctx;
beforeAll(async () => { t = await setup(); });
afterAll(async () => { await t.app.close(); });

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const wav = (samples = 100, format = 1) => { const b = Buffer.alloc(44 + samples * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + samples * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(format, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples * 2, 40); return b; };
async function send(cookie: string, data: Buffer, category: string) {
  const fd = new FormData(); fd.append('category', category); fd.append('file', new Blob([new Uint8Array(data)]), 'x');
  const r = await fetch(`${t.base}/api/assets`, { method: 'POST', headers: { cookie, 'x-kash': '1' }, body: fd });
  return { status: r.status, body: await r.json() as { id: string; category: string; mime: string } };
}
const body = (over: object = {}, name = 'Minha') => ({ name, config: { ...DEFAULT_TRANSITION, ...over } });

it('saves, edits and deletes transitions of one person only', async () => {
  const a = await login(t, 'gamer'), b = await login(t, 'intruso');
  expect((await a.get('/api/transitions')).body).toEqual({ items: [] });
  expect((await a.put('/api/transitions/um', body())).status).toBe(200);
  expect((await a.put('/api/transitions/dois', body({ style: 'iris' }))).status).toBe(200);
  expect((await a.put('/api/transitions/um', body({ style: 'smoke' }, 'Outra'))).status).toBe(200);
  expect((await a.get('/api/transitions')).body.items.map((x: { id: string; name: string; config: { style: string } }) => [x.id, x.name, x.config.style])).toEqual([['um', 'Outra', 'smoke'], ['dois', 'Minha', 'iris']]);
  expect((await b.get('/api/transitions')).body.items).toEqual([]);
  await b.del('/api/transitions/um');
  await a.del('/api/transitions/dois');
  expect((await a.get('/api/transitions')).body.items).toHaveLength(1);
  expect((await fetch(`${t.base}/api/transitions`)).status).toBe(401);
  for (const bad of [{ style: 'explode' }, { extra: 1 }, { holdMs: 1300 }, { colors: { ...DEFAULT_TRANSITION.colors, main: 'url(x)' } }, { sound: { kind: 'upload', volume: 1, asset: null } }])
    expect((await a.put('/api/transitions/um', body(bad))).status).toBe(400);
});

it('keeps every transition saved at the same time, up to the limit', async () => {
  const a = await login(t, 'rapido');
  const r = await Promise.all(Array.from({ length: MAX_TRANSITIONS + 3 }, (_, i) => a.put(`/api/transitions/t${i}`, body())));
  expect(r.filter(x => x.status === 200)).toHaveLength(MAX_TRANSITIONS);
  expect(r.filter(x => x.status === 400)).toHaveLength(3);
  expect((await a.get('/api/transitions')).body.items).toHaveLength(MAX_TRANSITIONS);
});

it('accepts a short WAV, only as sound, and protects what is in use', async () => {
  const a = await login(t, 'gamer'), b = await login(t, 'intruso');
  const img = await send(a.cookie, PNG, 'logo'), snd = await send(a.cookie, wav(), 'logo');
  expect(snd).toMatchObject({ status: 200, body: { category: 'som', mime: 'audio/wav' } });
  expect((await send(a.cookie, PNG, 'som')).body.category).toBe('geral');
  expect((await send(a.cookie, wav(100, 85), 'som')).status).toBe(415);
  expect((await send(a.cookie, wav(48_000 * 23), 'som')).status).toBe(413);
  const media = await fetch(`${t.base}/media/${snd.body.id}`);
  expect([media.headers.get('content-type'), media.headers.get('x-content-type-options')]).toEqual(['audio/wav', 'nosniff']);
  const look = { logo: { asset: img.body.id, size: 0.4, move: 'zoom' }, sound: { kind: 'upload', volume: 1, asset: snd.body.id } };
  expect((await b.put('/api/transitions/x', body(look))).status).toBe(400);
  expect((await a.put('/api/transitions/x', body({ ...look, logo: { ...look.logo, asset: snd.body.id } }))).status).toBe(400);
  expect((await a.put('/api/transitions/x', body(look))).status).toBe(200);
  expect((await a.del(`/api/assets/${img.body.id}`)).status).toBe(409);
  expect((await a.del(`/api/assets/${snd.body.id}`)).status).toBe(409);
  await a.del('/api/transitions/x');
  expect((await a.del(`/api/assets/${snd.body.id}`)).status).toBe(200);
});
