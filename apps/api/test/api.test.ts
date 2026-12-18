import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildPreset } from '@kash/contracts';
import { setup, login, socket, tick, APP_URL, type Ctx } from './helpers.ts';
import { maskUrl } from '../src/app.ts';

let t: Ctx;
beforeAll(async () => { t = await setup(); });
afterAll(async () => { await t.app.close(); });

const tokenOf = (url: string) => url.split('/').pop()!;
// 1x1 transparent PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function upload(cookie: string, bytes: Buffer, name = 'a.png') {
  const fd = new FormData();
  fd.append('name', name);
  fd.append('file', new Blob([bytes]), name);
  const r = await fetch(`${t.base}/api/assets`, { method: 'POST', headers: { cookie, 'x-kash': '1' }, body: fd });
  return { status: r.status, body: (await r.json()) as any };
}

describe('auth and request guards', () => {
  it('private routes need a session', async () => {
    expect((await fetch(`${t.base}/api/me`)).status).toBe(401);
    expect((await fetch(`${t.base}/api/music/state`)).status).toBe(401);
  });

  it('dev login creates a session; logout kills it', async () => {
    const a = await login(t, 'alice');
    expect((await a.get('/api/me')).body.login).toBe('alice');
    await a.post('/api/auth/logout');
    expect((await a.get('/api/me')).status).toBe(401);
  });

  it('blocks mutating requests without the CSRF header or from another origin', async () => {
    const a = await login(t, 'alice');
    const noHeader = await fetch(`${t.base}/api/music/control`, { method: 'POST', headers: { cookie: a.cookie, 'content-type': 'application/json' }, body: '{"action":"skip"}' });
    expect(noHeader.status).toBe(403);
    const evil = await fetch(`${t.base}/api/music/control`, { method: 'POST', headers: { cookie: a.cookie, 'x-kash': '1', origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{"action":"skip"}' });
    expect(evil.status).toBe(403);
  });

  it('admin routes are admin-only; ADMIN_LOGINS grants it', async () => {
    const a = await login(t, 'alice');
    expect((await a.get('/api/admin/overview')).status).toBe(403);
    const boss = await login(t, 'chefe');
    expect((await boss.get('/api/admin/overview')).status).toBe(200);
  });

  it('a blocked user loses their session', async () => {
    const boss = await login(t, 'chefe');
    const m = await login(t, 'mallory');
    const id = (await m.get('/api/me')).body.id;
    expect((await boss.call('PATCH', `/api/admin/users/${id}`, { blocked: true })).status).toBe(200);
    expect((await m.get('/api/me')).status).toBe(401);
  });

  it('masks tokens in logged urls', () => {
    expect(maskUrl('/ws/overlay?token=abcdef')).toBe('/ws/overlay?token=***');
    expect(maskUrl('/api/auth/twitch/callback?code=x&state=y')).toBe('/api/auth/twitch/callback?code=***&state=***');
  });
});

describe('isolation between channels', () => {
  it("one streamer cannot see or touch another's queue, playlists, assets or designs", async () => {
    const a = await login(t, 'alice'), b = await login(t, 'bob');
    await a.post('/api/music/request', { text: 'https://youtu.be/aaaaaaaaaaa' });
    expect((await a.get('/api/music/state')).body.current.videoId).toBe('aaaaaaaaaaa');
    expect((await b.get('/api/music/state')).body.current).toBeNull();

    const pl = (await a.post('/api/playlists', { name: 'minha' })).body;
    expect((await b.put(`/api/playlists/${pl.id}`, { name: 'roubada', items: [] })).status).toBe(404);
    expect((await b.del(`/api/playlists/${pl.id}`)).status).toBe(404);
    expect((await b.get('/api/playlists')).body).toEqual([]);
    const s = (await b.get('/api/music/settings')).body;
    expect((await b.put('/api/music/settings', { ...s, fallback: { ...s.fallback, enabled: true, playlistId: pl.id } })).status).toBe(400);

    const asset = (await upload(a.cookie, PNG)).body;
    expect((await b.del(`/api/assets/${asset.id}`)).status).toBe(404);
    expect((await b.call('PATCH', `/api/assets/${asset.id}`, { name: 'x' })).status).toBe(404);
    const d = buildPreset('classic');
    d.components.find(c => c.type === 'image')!.props.assetId = asset.id;
    expect((await b.put('/api/widget/draft', d)).status).toBe(400);   // someone else's image
    expect((await a.put('/api/widget/draft', d)).status).toBe(200);

    const saved = (await a.post('/api/designs', { name: 'meu', data: buildPreset('reborn') })).body;
    expect((await b.del(`/api/designs/${saved.id}`)).status).toBe(404);

    const aUrl = (await a.get('/api/widget')).body.overlayUrl, bUrl = (await b.get('/api/widget')).body.overlayUrl;
    expect(aUrl).not.toBe(bUrl);
  });
});

describe('overlay websocket', () => {
  it('first overlay plays, second mirrors; stale reports are ignored; publish updates design live', async () => {
    const a = await login(t, 'carol');
    const url = (await a.get('/api/widget')).body.overlayUrl as string;
    expect(url.startsWith(`${APP_URL}/overlay/music/`)).toBe(true);
    const p1 = socket(`${t.wsBase}/ws/overlay?token=${tokenOf(url)}`);
    const hello = await p1.next('hello');
    expect(hello.role).toBe('player');
    expect(hello.design.components.length).toBeGreaterThan(3);
    const p2 = socket(`${t.wsBase}/ws/overlay?token=${tokenOf(url)}`);
    expect((await p2.next('hello')).role).toBe('mirror');

    await a.post('/api/music/request', { text: 'https://youtu.be/ccccccccccc' });
    await a.post('/api/music/request', { text: 'https://youtu.be/ddddddddddd' });
    const st = (await a.get('/api/music/state')).body;
    expect(st.playerConnected).toBe(true);
    p2.send({ type: 'ended', playId: st.playId });          // mirrors cannot drive playback
    p1.send({ type: 'ended', playId: st.playId - 1 });      // stale
    await tick();
    expect((await a.get('/api/music/state')).body.current.videoId).toBe('ccccccccccc');
    p1.send({ type: 'ended', playId: st.playId });
    p1.send({ type: 'ended', playId: st.playId });          // duplicate
    await tick();
    const after = (await a.get('/api/music/state')).body;
    expect(after.current.videoId).toBe('ddddddddddd');

    p1.drain();
    expect((await a.put('/api/widget/draft', buildPreset('dragao', 'compact'))).status).toBe(200);
    expect((await a.post('/api/widget/publish')).status).toBe(200);
    const msg = await p1.next('design');
    expect(msg.design.themeId).toBe('dragao');
    expect((await a.get('/api/music/state')).body.playId).toBe(after.playId);  // restyle does not restart playback

    p1.ws.close();
    expect((await p2.next('role')).role).toBe('player');     // promotion when the player leaves
    p2.ws.close();
  });

  it('an overlay that closes during the handshake does not keep the player role', async () => {
    const a = await login(t, 'quick');
    const token = tokenOf((await a.get('/api/widget')).body.overlayUrl);
    const gone = socket(`${t.wsBase}/ws/overlay?token=${token}`);
    gone.ws.on('open', () => gone.ws.close());  // like React StrictMode's first mount in dev
    await gone.closed;
    await tick(100);
    const real = socket(`${t.wsBase}/ws/overlay?token=${token}`);
    expect((await real.next('hello')).role).toBe('player');
    real.ws.close();
  });

  it('invalid design is rejected', async () => {
    const a = await login(t, 'carol');
    const d = buildPreset('classic');
    d.components = d.components.filter(c => c.type !== 'video');
    expect((await a.put('/api/widget/draft', d)).status).toBe(400);
  });

  it('rotating the token disconnects old overlays and invalidates the old URL', async () => {
    const a = await login(t, 'dave');
    const old = tokenOf((await a.get('/api/widget')).body.overlayUrl);
    const s = socket(`${t.wsBase}/ws/overlay?token=${old}`);
    await s.next('hello');
    const fresh = tokenOf((await a.post('/api/widget/token')).body.overlayUrl);
    expect(await s.closed).toBe(4001);
    const again = socket(`${t.wsBase}/ws/overlay?token=${old}`);
    expect(await again.closed).toBe(4001);
    const ok = socket(`${t.wsBase}/ws/overlay?token=${fresh}`);
    expect((await ok.next('hello')).role).toBe('player');
    ok.ws.close();
  });

  it('dashboard socket needs a session and the app origin', async () => {
    const a = await login(t, 'erin');
    expect(await socket(`${t.wsBase}/ws/dashboard`).closed).toBe(4001);
    expect(await socket(`${t.wsBase}/ws/dashboard`, { cookie: a.cookie, origin: 'https://evil.example' }).closed).toBe(4003);
    const d = socket(`${t.wsBase}/ws/dashboard`, { cookie: a.cookie, origin: APP_URL });
    expect((await d.next('hello')).role).toBe('dashboard');
    await a.post('/api/music/request', { text: 'https://youtu.be/eeeeeeeeeee' });
    expect((await d.next('state')).state.current.videoId).toBe('eeeeeeeeeee');
    d.ws.close();
  });
});

describe('chat simulation, settings, stats', () => {
  it('viewer commands obey the saved permission matrix', async () => {
    const a = await login(t, 'frank');
    const s = (await a.get('/api/music/settings')).body;
    s.permissions.request = ['subscriber'];
    expect((await a.put('/api/music/settings', s)).status).toBe(200);
    await a.post('/api/music/simulate', { login: 'viewer1', roles: [], text: '!musica https://youtu.be/fffffffffff' });
    expect((await a.get('/api/music/state')).body.current).toBeNull();
    await a.post('/api/music/simulate', { login: 'sub1', roles: ['subscriber'], text: '!musica https://youtu.be/fffffffffff' });
    expect((await a.get('/api/music/state')).body.current.requester.login).toBe('sub1');
    s.commands.top.aliases = ['!musica'];
    expect((await a.put('/api/music/settings', s)).status).toBe(400);  // command conflict
  });

  it('state survives a restart (snapshot in Postgres)', async () => {
    const a = await login(t, 'gina');
    await a.post('/api/music/request', { text: 'https://youtu.be/ggggggggggg' });
    await a.post('/api/music/request', { text: 'https://youtu.be/hhhhhhhhhhh' });
    for (const r of await t.ctx.runtimes.loaded()) await r.flush();
    const t2 = await (async () => {
      const { buildApp } = await import('../src/app.ts');
      return buildApp(t.env, { db: t.db, resolver: (await import('./helpers.ts')).fakeResolver });
    })();
    const userId = (await a.get('/api/me')).body.id;
    const r = await t2.ctx.runtimes.get(userId);
    expect(r.state().current?.videoId).toBe('ggggggggggg');
    expect(r.state().queue[0].videoId).toBe('hhhhhhhhhhh');
  });

  it('stats count requests and participants; block removes from queue', async () => {
    const a = await login(t, 'hank');
    for (const [u, v] of [['u1', 'iiiiiiiiiii'], ['u2', 'jjjjjjjjjjj'], ['u1', 'kkkkkkkkkkk']])
      await a.post('/api/music/simulate', { login: u, roles: [], text: `!musica https://youtu.be/${v}` });
    await tick(100);
    const now = Date.now();
    const st = (await a.get(`/api/music/stats?from=${new Date(now - 3600e3).toISOString()}&to=${new Date(now + 60e3).toISOString()}&tz=America/Sao_Paulo`)).body;
    expect(st.totals.requests).toBe(3);
    expect(st.totals.participants).toBe(2);
    expect(st.topUsers[0]).toMatchObject({ login: 'u1', count: 2 });
    expect(st.byHour.reduce((x: number, y: number) => x + y, 0)).toBe(3);
    await a.post('/api/music/block', { videoId: 'kkkkkkkkkkk' });
    expect((await a.get('/api/music/state')).body.queue.map((q: any) => q.videoId)).toEqual(['jjjjjjjjjjj']);
  });
});

describe('uploads', () => {
  it('accepts real images only', async () => {
    const a = await login(t, 'ivy');
    const ok = await upload(a.cookie, PNG, 'logo.png');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ mime: 'image/png', width: 1, height: 1 });
    expect((await upload(a.cookie, Buffer.from('<svg onload=alert(1)>'), 'x.png')).status).toBe(415);
    expect([400, 415]).toContain((await upload(a.cookie, Buffer.from('GIF89a' + 'x'.repeat(20)), 'x.gif')).status);  // header but not an image
    const media = await fetch(`${t.base}/media/${ok.body.id}`);
    expect(media.headers.get('content-type')).toBe('image/png');
    expect(media.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await a.del(`/api/assets/${ok.body.id}`)).status).toBe(200);
    expect((await fetch(`${t.base}/media/${ok.body.id}`)).status).toBe(404);
  });
});
