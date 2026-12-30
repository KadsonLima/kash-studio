import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_CONTROLLER, DEFAULT_KEYBOARD } from '@kash/contracts';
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
    const { skin: _, ...older } = DEFAULT_CONTROLLER;
    expect((await a.put('/api/controller', { ...older, model: 'playstation' })).status).toBe(200);
    for (const bad of [{ skin: 'xbox-pink' }, { model: 'atari' }, { colors: { ...DEFAULT_CONTROLLER.colors, body: 'url(x)' } }, { extra: 1 }])
      expect((await a.put('/api/controller', { ...DEFAULT_CONTROLLER, ...bad })).status).toBe(400);
    expect((await a.get('/api/controller')).body).toMatchObject({ config: { model: 'playstation' }, connected: true });
    s.ws.close();
  });

  it('opening a page several times at once for the first time gives one address', async () => {
    for (const [i, path] of ['/api/controller', '/api/keyboard', '/api/widget'].entries()) for (let n = 0; n < 5; n++) {
      const a = await login(t, `novo${i}x${n}`);
      const all = await Promise.all(Array.from({ length: 6 }, () => a.get(path)));
      expect(all.map(r => r.status)).toEqual(Array(6).fill(200));
      expect(new Set(all.map(r => r.body.overlayUrl)).size).toBe(1);
    }
  });

  it('custom art must be an image of the same user and cannot be deleted while in use', async () => {
    const a = await login(t, 'gamer'), b = await login(t, 'intruso');
    const fd = new FormData();
    fd.append('category', 'controle');
    fd.append('file', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')]), 'controle');
    const img = await (await fetch(`${t.base}/api/assets`, { method: 'POST', headers: { cookie: a.cookie, 'x-kash': '1' }, body: fd })).json() as { id: string; category: string };
    expect(img.category).toBe('controle');
    const look = { ...DEFAULT_CONTROLLER, skin: 'upload', art: { asset: img.id, sheet: [1, 1], width: 1, height: 1, parts: { base: [0, 0, 1, 1, 0, 0] } } };
    expect((await b.put('/api/controller', look)).status).toBe(400);
    expect((await a.put('/api/controller', look)).status).toBe(200);
    expect((await a.get('/api/controller')).body.config).toEqual(look);
    expect((await a.del(`/api/assets/${img.id}`)).status).toBe(409);
    expect((await a.put('/api/controller', DEFAULT_CONTROLLER)).status).toBe(200);
    expect((await a.del(`/api/assets/${img.id}`)).status).toBe(200);
    expect((await a.put('/api/controller', look)).status).toBe(400);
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

  it('the keys widget has its own look and address', async () => {
    const a = await login(t, 'gamer'), keys = await a.get('/api/keyboard'), token = tokenOf(keys.body.overlayUrl);
    expect(keys.body).toMatchObject({ config: DEFAULT_KEYBOARD, connected: false });
    expect(keys.body.overlayUrl).toContain('/overlay/keyboard/');
    const s = socket(`${t.wsBase}/ws/keyboard?token=${token}`);
    await s.next('config');
    expect((await a.put('/api/keyboard', { ...DEFAULT_KEYBOARD, layout: 'full' })).status).toBe(200);
    expect((await s.next('config')).config.layout).toBe('full');
    expect((await a.put('/api/keyboard', DEFAULT_CONTROLLER)).status).toBe(400);
    expect((await a.put('/api/keyboard', { ...DEFAULT_KEYBOARD, layout: 'piano' })).status).toBe(400);
    expect((await a.put('/api/keyboard', { ...DEFAULT_KEYBOARD, skin: 'upload', art: { asset: '7b0c1c0e-8f2b-4b7e-9d53-0a1f6c1f2a11', sheet: [9, 9], parts: { KEY: [0, 0, 9, 9] } } })).body.error).toContain('não existe mais');
    expect(await socket(`${t.wsBase}/ws/controller?token=${token}`).closed).toBe(4001);
    expect(maskUrl(`/overlay/keyboard/${token}`)).toBe('/overlay/keyboard/***');
    s.ws.close();
  });
});
