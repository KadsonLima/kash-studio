import { afterAll, beforeAll, expect, it } from 'vitest';
import { login, setup, type Ctx, socket } from './helpers.ts';

let t: Ctx;
beforeAll(async () => { t = await setup(); });
afterAll(async () => { await t.app.close(); });

it('a link with a song and its playlist brings the whole playlist', async () => {
  const a = await login(t, 'gamer');
  const add = async (url: string) => {
    const { id } = (await a.post('/api/playlists', { name: 'x' })).body, r = await a.post(`/api/playlists/${id}/import`, { url });
    return { status: r.status, added: r.body.added, left: r.body.left, songOnly: r.body.songOnly, ids: (r.body.playlist?.items ?? []).map((i: { videoId: string }) => i.videoId) };
  };
  const both = ['pl000000001', 'pl000000002'];
  expect(await add('https://www.youtube.com/watch?v=pl000000001&list=PL1234567890&index=1')).toMatchObject({ added: 2, songOnly: false, ids: both });
  expect((await add('https://youtu.be/pl000000001?list=PL1234567890')).ids).toEqual(both);
  expect((await add('https://www.youtube.com/playlist?list=PL1234567890')).ids).toEqual(both);
  expect((await add('https://youtu.be/vid00000001')).ids).toEqual(['vid00000001']);
  expect(await add('https://www.youtube.com/watch?v=vid00000001&list=RDvid00000001')).toMatchObject({ added: 1, songOnly: true, ids: ['vid00000001'] });
  expect((await add('https://www.youtube.com/playlist?list=RD1234567890')).status).toBe(400);
  expect(await add('https://www.youtube.com/watch?v=big00000000&list=PLbig1234567')).toMatchObject({ added: 500, left: 100 });
});

it('adding again completes a playlist without repeating songs', async () => {
  const a = await login(t, 'gamer'), { id } = (await a.post('/api/playlists', { name: 'y' })).body;
  await a.post(`/api/playlists/${id}/import`, { url: 'https://youtu.be/pl000000001' });
  const r = await a.post(`/api/playlists/${id}/import`, { url: 'https://www.youtube.com/watch?v=pl000000001&list=PL1234567890' });
  expect(r.body).toMatchObject({ added: 1, skipped: 0, left: 0 });
  expect(r.body.playlist.items).toHaveLength(2);
});

it('blocks the song that is playing: skips it, refuses it, and can undo', async () => {
  const a = await login(t, 'dono');
  const add = (id: string) => a.post('/api/music/request', { text: `https://youtu.be/${id}` });
  const rules = async () => (await a.get('/api/music/settings')).body.rules.blockedVideos;
  await add('aaaaaaaaaaa'); await add('bbbbbbbbbbb');
  const after = await a.post('/api/music/block', { videoId: 'aaaaaaaaaaa' });
  expect(after.body.current.videoId).toBe('bbbbbbbbbbb');
  await add('aaaaaaaaaaa');
  expect((await a.get('/api/music/state')).body.queue).toEqual([]);
  expect((await a.post('/api/music/block', { videoId: 'aaaaaaaaaaa', blocked: false })).body.current.videoId).toBe('bbbbbbbbbbb');
  expect(await rules()).toEqual([]);
  await add('aaaaaaaaaaa');
  expect((await a.get('/api/music/state')).body.queue).toHaveLength(1);
});

it('similar songs: the switch is saved, starts one with the queue empty, and old pages can still save', async () => {
  const a = await login(t, 'parecidas');
  await a.post('/api/music/request', { text: 'https://youtu.be/aaaaaaaaaaa' });
  await a.post('/api/music/control', { action: 'skip' });
  expect((await a.get('/api/music/state')).body.current).toBeNull();
  expect((await a.call('PATCH', '/api/music/settings', { relatedWhenEmpty: true })).body.relatedWhenEmpty).toBe(true);
  expect((await a.get('/api/music/state')).body.current).toMatchObject({ videoId: 'rel00000001', source: 'related' });
  const { relatedWhenEmpty: _new, ...old } = (await a.get('/api/music/settings')).body;
  expect((await a.put('/api/music/settings', old)).status).toBe(200);
});

it('an OBS shortcut counts once, whichever widgets are open; unknown ones are ignored', async () => {
  const a = await login(t, 'atalhos');
  for (const id of ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']) await a.post('/api/music/request', { text: `https://youtu.be/${id}` });
  const url = `${t.wsBase}/ws/overlay?token=${(await a.get('/api/widget')).body.overlayUrl.split('/').pop()}`;
  const player = socket(url); await player.next('hello');
  const mirror = socket(url); await mirror.next('hello');
  const press = (id: string, action: string) => [mirror, player].forEach(s => s.ws.send(JSON.stringify({ type: 'shortcut', id, action })));
  const current = async () => (await a.get('/api/music/state')).body.current?.videoId;
  press('s-1', 'skip'); press('s-2', 'clear');
  await expect.poll(current).toBe('bbbbbbbbbbb');
  await new Promise(r => setTimeout(r, 100));
  expect(await current()).toBe('bbbbbbbbbbb');
  press('s-3', 'skip');
  await expect.poll(current).toBe('ccccccccccc');
  expect((await a.post('/api/music/shortcut', { action: 'back' })).body.current.videoId).toBe('bbbbbbbbbbb');
  expect((await a.post('/api/music/shortcut', { action: 'clear' })).status).toBe(400);
  player.ws.close(); mirror.ws.close();
});
