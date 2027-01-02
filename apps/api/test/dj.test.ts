import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { DJ_ASKS, DJ_LINES } from '@kash/contracts';
import { login, setup, socket, tick, type Ctx } from './helpers.ts';

let t: Ctx;
beforeAll(async () => { t = await setup(); vi.spyOn(t.ctx.djVoices, 'lines').mockReturnValue(new Map(Object.values(DJ_LINES).flat().map(l => [l, null]))); });  // as if every voice had every line
afterAll(async () => { await t.app.close(); await t.db.$disconnect(); });

it('answers only the voice, only when turned on, only in the overlay that plays, and only for the owner', async () => {
  const a = await login(t, 'djteste');
  const token = ((await a.get('/api/widget')).body.overlayUrl as string).split('/').pop();
  const player = socket(`${t.wsBase}/ws/overlay?token=${token}`); await player.next('hello', 20_000);
  const mirror = socket(`${t.wsBase}/ws/overlay?token=${token}`); await mirror.next('hello', 20_000);
  const chat = (text: string) => a.post('/api/music/simulate', { login: 'fulano', roles: ['moderator'], text });

  expect((await a.get('/api/music/settings')).body.dj).toEqual({ enabled: false, volume: 80, voice: 'jamaica', chatMusic: false, chat: false, chatWho: 'everyone', chatEverySec: 60 });
  await a.post('/api/music/dj', { moment: 'called' });
  await expect(player.next('dj', 800)).rejects.toThrow();

  expect((await a.call('PATCH', '/api/music/settings', { dj: { enabled: true } })).body.dj).toMatchObject({ enabled: true, volume: 80, voice: 'jamaica' });
  await a.call('PATCH', '/api/music/settings', { dj: { volume: 40 } });
  expect((await a.call('PATCH', '/api/music/settings', { dj: { voice: 'ana' } })).body.dj).toMatchObject({ enabled: true, volume: 40, voice: 'ana' });
  await chat('!sr https://youtu.be/vid00000001'); await chat('!pausar'); await chat('!continuar');
  await a.post('/api/music/request', { text: 'https://youtu.be/vid00000002' });  // typed on the panel
  await expect(player.next('dj', 800)).rejects.toThrow();

  await a.post('/api/music/request', { text: 'https://youtu.be/vid00000003', voice: true });
  const m = await player.next('dj', 20_000);
  expect(DJ_LINES.request).toContain(m.line); expect(m).toMatchObject({ volume: 40, voice: 'ana' });
  await a.post('/api/music/dj', { moment: 'called' });
  expect(DJ_LINES.called).toContain((await player.next('dj', 20_000)).line);
  await tick(300);
  await expect(mirror.next('dj', 300)).rejects.toThrow();

  const how = await a.post('/api/music/dj', { moment: 'talkHow' }), said = (await player.next('dj', 20_000)).line;
  expect(DJ_LINES.talkHow).toContain(said); expect(how.body).toEqual({ ok: true, spoke: true, asks: DJ_ASKS.has(said) });
  await a.call('PATCH', '/api/music/settings', { dj: { enabled: false } });
  expect((await a.post('/api/music/dj', { moment: 'talkHow' })).body).toEqual({ ok: true, spoke: false, asks: false });
  expect((await a.post('/api/music/dj', { moment: 'many' })).status).toBe(400);
  expect((await a.call('PATCH', '/api/music/settings', { dj: { volume: 400 } })).status).toBe(400);
  expect((await a.call('PATCH', '/api/music/settings', { dj: { voice: 'outra' } })).status).toBe(400);
  expect((await fetch(`${t.base}/api/music/dj`, { method: 'POST', headers: { 'x-kash': '1', 'content-type': 'application/json' }, body: '{"moment":"called"}' })).status).toBe(401);
});

it('the chat talks to him with !dj only when the streamer lets it, one at a time, and gives no orders', async () => {
  const a = await login(t, 'djchat');
  const token = ((await a.get('/api/widget')).body.overlayUrl as string).split('/').pop();
  const player = socket(`${t.wsBase}/ws/overlay?token=${token}`); await player.next('hello', 20_000);
  const chat = (who: string, text: string) => a.post('/api/music/simulate', { login: who, roles: [], text }), set = (dj: object) => a.call('PATCH', '/api/music/settings', { dj });
  await set({ enabled: true }); await chat('ana', '!dj tem alguma piada boa?'); await expect(player.next('dj', 800)).rejects.toThrow();
  expect((await set({ chat: true })).body.dj).toMatchObject({ chat: true, chatWho: 'everyone', chatEverySec: 60 });
  await chat('ana', '!dj pula'); await chat('ana', 'tem alguma piada boa?'); await expect(player.next('dj', 800)).rejects.toThrow();
  await chat('ana', '!dj tem alguma piada boa?');
  expect(DJ_LINES.talkJoke).toContain((await player.next('dj', 20_000)).line); expect((await player.next('notice', 20_000)).notice.text).toBe('🎙️ O DJ respondeu @ana');
  await chat('bia', '!dj oi'); await expect(player.next('dj', 800)).rejects.toThrow();
  expect((await set({ chatEverySec: 5 })).status).toBe(400); expect((await set({ chatWho: 'x' })).status).toBe(400);
});

it('says it when the chat adds or skips a song, if the streamer wants, and not every time', async () => {
  const a = await login(t, 'djmusica');
  const token = ((await a.get('/api/widget')).body.overlayUrl as string).split('/').pop();
  const player = socket(`${t.wsBase}/ws/overlay?token=${token}`); await player.next('hello', 20_000);
  const chat = (text: string) => a.post('/api/music/simulate', { login: 'mod', roles: ['moderator'], text }), set = (dj: object) => a.call('PATCH', '/api/music/settings', { dj });
  await set({ enabled: true }); await chat('!sr https://youtu.be/vid00000001'); await expect(player.next('dj', 800)).rejects.toThrow();
  await set({ chatMusic: true }); await chat('!pausar'); await chat('!continuar'); await expect(player.next('dj', 800)).rejects.toThrow();
  await chat('!sr https://youtu.be/vid00000002'); expect(DJ_LINES.request).toContain((await player.next('dj', 20_000)).line);
  await chat('!pular'); await expect(player.next('dj', 800)).rejects.toThrow();
  (await t.ctx.runtimes.get((await a.get('/api/me')).body.id)).djChat['last'] = -Infinity;  // the interval went by
  await chat('!pular'); expect(DJ_LINES.skip).toContain((await player.next('dj', 20_000)).line);
});
