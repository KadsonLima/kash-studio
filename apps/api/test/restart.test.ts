import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { fakeResolver, login, setup, socket, type Ctx } from './helpers.ts';

// what an update does: the server stops and starts again over the same database, and every widget reconnects
let t: Ctx, again: Awaited<ReturnType<typeof buildApp>> | null = null;
beforeAll(async () => { t = await setup(); });
afterAll(async () => { await again?.app.close(); await t.db.$disconnect(); });
const FROZEN = 'travada00000', GOOD = 'boa000000000', OTHER = 'outra0000000';

it('after an update the sound goes back to the widget that was playing, where it was, even when a frozen one is faster', async () => {
  const a = await login(t, 'reinicio');
  const token = ((await a.get('/api/widget')).body.overlayUrl as string).split('/').pop();
  const open = async (base: string, id: string) => { const s = socket(`${base}/ws/overlay?token=${token}&client=${id}`); return { s, hello: await s.next('hello', 20_000) }; };
  const good = await open(t.wsBase, GOOD), frozen = await open(t.wsBase, FROZEN);
  expect([good.hello.role, frozen.hello.role]).toEqual(['player', 'mirror']);
  const state = (await a.post('/api/music/request', { text: 'https://youtu.be/vid00000001' })).body;
  good.s.send({ type: 'started', playId: state.playId, duration: 180, title: 'x' });
  good.s.send({ type: 'progress', playId: state.playId, position: 41, duration: 180 });
  good.s.send({ type: 'progress', playId: state.playId, position: 42, duration: 180 });
  await frozen.s.next('progress', 20_000); await frozen.s.next('progress', 20_000);
  await t.app.close();

  again = await buildApp(t.env, { db: t.db, resolver: fakeResolver });
  await again.app.listen({ port: 0, host: '127.0.0.1' });
  const base = `ws://127.0.0.1:${(again.app.server.address() as { port: number }).port}`;
  const f = await open(base, FROZEN);
  expect(f.hello.role).toBe('player');  // it was faster
  const g = await open(base, GOOD);
  expect(g.hello).toMatchObject({ role: 'player', position: 42, state: { playId: state.playId } });
  expect((await f.s.next('role', 20_000)).role).toBe('mirror');

  // once somebody is playing, a page coming back does not take the sound away
  g.s.send({ type: 'progress', playId: state.playId, position: 44, duration: 180 });
  await f.s.next('progress', 20_000);
  expect((await open(base, OTHER)).hello.role).toBe('mirror');
});
