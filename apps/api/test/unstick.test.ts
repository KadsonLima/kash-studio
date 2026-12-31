import { afterAll, beforeAll, expect, it } from 'vitest';
import { login, setup, socket, type Ctx } from './helpers.ts';

let t: Ctx;
beforeAll(async () => { t = await setup(); });
afterAll(async () => { await t.app.close(); await t.db.$disconnect(); });

it('the unstick button works only for the owner of the channel, and says when no widget is open', async () => {
  const a = await login(t, 'destrava'), b = await login(t, 'vizinho');
  expect((await a.post('/api/music/unstick', {})).status).toBe(409);
  const token = ((await a.get('/api/widget')).body.overlayUrl as string).split('/').pop();
  const open = async (id: string) => { const s = socket(`${t.wsBase}/ws/overlay?token=${token}&client=${id}`); return { s, role: (await s.next('hello', 20_000)).role }; };
  const first = await open('primeira0000'), second = await open('segunda00000');
  expect([first.role, second.role]).toEqual(['player', 'mirror']);
  expect((await b.post('/api/music/unstick', {})).status).toBe(409);  // somebody else's button does not reach this channel
  expect((await a.post('/api/music/unstick', {})).status).toBe(200);
  expect((await first.s.next('role', 20_000)).role).toBe('mirror');
  expect((await second.s.next('role', 20_000)).role).toBe('player');
});
