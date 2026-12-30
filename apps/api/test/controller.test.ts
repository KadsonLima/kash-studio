import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_CONTROLLER } from '@kash/contracts';
import { maskUrl } from '../src/app.ts';
import { login, setup, socket, type Ctx } from './helpers.ts';

let t: Ctx;
beforeAll(async () => { t = await setup(); });
afterAll(async () => { await t.app.close(); });
const tokenOf = (url: string) => url.split('/').pop()!;

describe('controller widget', () => {
  it('has its own address, publishes live and rejects invalid looks', async () => {
    const a = await login(t, 'gamer');
    const [first, again] = await Promise.all([a.get('/api/controller'), a.get('/api/controller')]);
    expect(first.body.config).toEqual(DEFAULT_CONTROLLER);
    expect(again.body.overlayUrl).toBe(first.body.overlayUrl);
    expect(first.body.overlayUrl).toContain('/overlay/controller/');
    const s = socket(`${t.wsBase}/ws/controller?token=${tokenOf(first.body.overlayUrl)}`);
    expect((await s.next('config')).config.model).toBe('xbox');
    expect((await a.put('/api/controller', { ...DEFAULT_CONTROLLER, model: 'playstation' })).status).toBe(200);
    expect((await s.next('config')).config.model).toBe('playstation');
    for (const bad of [{ model: 'atari' }, { colors: { ...DEFAULT_CONTROLLER.colors, body: 'url(x)' } }, { extra: 1 }])
      expect((await a.put('/api/controller', { ...DEFAULT_CONTROLLER, ...bad })).status).toBe(400);
    expect((await a.get('/api/controller')).body).toMatchObject({ config: { model: 'playstation' }, connected: true });
    s.ws.close();
  });

  it('music and controller addresses are not interchangeable', async () => {
    const a = await login(t, 'gamer');
    const ctl = tokenOf((await a.get('/api/controller')).body.overlayUrl), music = tokenOf((await a.get('/api/widget')).body.overlayUrl);
    expect(await socket(`${t.wsBase}/ws/overlay?token=${ctl}`).closed).toBe(4001);
    expect(await socket(`${t.wsBase}/ws/controller?token=${music}`).closed).toBe(4001);
    expect((await a.get('/api/music/state')).body.playerConnected).toBe(false);
  });

  it('a new address cuts off the old one; nobody else can read it', async () => {
    const a = await login(t, 'gamer'), old = tokenOf((await a.get('/api/controller')).body.overlayUrl);
    const s = socket(`${t.wsBase}/ws/controller?token=${old}`);
    await s.next('config');
    const fresh = tokenOf((await a.post('/api/controller/token')).body.overlayUrl);
    expect(await s.closed).toBe(4001);
    expect(await socket(`${t.wsBase}/ws/controller?token=${old}`).closed).toBe(4001);
    expect(fresh).not.toBe(old);
    expect((await fetch(`${t.base}/api/controller`)).status).toBe(401);
    expect(maskUrl(`/overlay/controller/${fresh}`)).toBe('/overlay/controller/***');
  });
});
