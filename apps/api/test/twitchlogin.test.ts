import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ChannelRuntime } from '../src/runtime.ts';
import { setup, type Ctx } from './helpers.ts';

// the real login route against a fake Twitch: nothing leaves this machine
let t: Ctx, scopes = ['user:read:chat', 'user:write:chat'];
const start = vi.spyOn(ChannelRuntime.prototype, 'startChat').mockImplementation(() => {});
beforeAll(async () => {
  t = await setup({ TWITCH_CLIENT_ID: 'id', TWITCH_CLIENT_SECRET: 'secret' });
  t.ctx.twitch.exchangeCode = async () => ({ accessToken: 'a', refreshToken: 'r', expiresAt: new Date(Date.now() + 36e5), scopes });
  t.ctx.twitch.me = async () => ({ id: 'tw1', login: 'novato', display_name: 'Novato', profile_image_url: '' }) as never;
  t.ctx.twitch.revoke = async () => {};
});
afterAll(async () => { start.mockRestore(); await t.app.close(); await t.db.$disconnect(); });
beforeEach(() => start.mockClear());

async function enter() {
  const go = await fetch(`${t.base}/api/auth/twitch/login`, { redirect: 'manual' });
  const state = new URL(go.headers.get('location')!).searchParams.get('state')!;
  const back = await fetch(`${t.base}/api/auth/twitch/callback?code=c&state=${state}`, { redirect: 'manual', headers: { cookie: go.headers.get('set-cookie')!.split(';')[0] } });
  expect(back.headers.get('location')).toBe('/dashboard');
  const cookie = back.headers.getSetCookie().find(c => c.startsWith('kash_session='))!.split(';')[0];
  const call = async (method: string, path: string, body?: object): Promise<any> => (await fetch(t.base + path, { method, headers: { cookie, 'x-kash': '1', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) })).json();
  return { call, chat: async () => { const { chatEnabled, chatReplies } = (await call('GET', '/api/integrations')).twitch; return [chatEnabled, chatReplies]; } };
}
const live = async () => t.ctx.runtimes.get((await t.db.user.findUniqueOrThrow({ where: { twitchId: 'tw1' } })).id);

it('starts listening and answering at the first connection, respects a later choice, and starts over after disconnecting', async () => {
  const a = await enter();
  expect(await a.chat()).toEqual([true, true]);
  await vi.waitFor(() => expect(start).toHaveBeenCalled(), 10_000);
  expect((await live()).chatReplies).toBe(true);

  await a.call('PUT', '/api/integrations/twitch', { chatEnabled: true, chatReplies: false });
  expect(await (await enter()).chat()).toEqual([true, false]);
  await a.call('PUT', '/api/integrations/twitch', { chatEnabled: false, chatReplies: false });
  start.mockClear();
  expect(await (await enter()).chat()).toEqual([false, false]);
  expect(start).not.toHaveBeenCalled();

  await a.call('POST', '/api/integrations/twitch/disconnect');
  expect(await (await enter()).chat()).toEqual([true, true]);
  await vi.waitFor(async () => expect((await live()).chatReplies).toBe(true), 10_000);  // the running channel too, not only the database
});

it('does not turn on what Twitch did not allow', async () => {
  const a = await enter(); await a.call('POST', '/api/integrations/twitch/disconnect');
  scopes = ['user:read:chat'];
  expect(await (await enter()).chat()).toEqual([true, false]);
});
