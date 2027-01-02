import { it, expect, vi } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { DEFAULT_MUSIC_SETTINGS } from '@kash/contracts';
import { ChannelRuntime, Runtimes, updateNotice } from '../src/runtime.ts';
import { chatProblem, EventSubChat, rolesFromBadges, TwitchApi, TwitchError, type ChatMessage } from '../src/twitch.ts';

// mock of wss://eventsub.wss.twitch.tv: same message shapes as the EventSub WebSocket reference
function mockTwitch() {
  const wss = new WebSocketServer({ port: 0 });
  const port = (wss.address() as { port: number }).port;
  const sockets: WebSocket[] = [];
  wss.on('connection', (ws, req) => {
    sockets.push(ws);
    const id = req.url?.includes('reconnect') ? 'session-2' : 'session-1';
    ws.send(JSON.stringify({ metadata: { message_type: 'session_welcome' }, payload: { session: { id, keepalive_timeout_seconds: 10 } } }));
  });
  const chat = (ws: WebSocket, msgId: string, text: string, badges: { set_id: string }[] = []) =>
    ws.send(JSON.stringify({ metadata: { message_type: 'notification', message_id: msgId }, payload: { subscription: { type: 'channel.chat.message' },
      event: { chatter_user_login: 'Fulano', chatter_user_name: 'Fulano', message: { text }, badges } } }));
  return { wss, url: `ws://127.0.0.1:${port}`, sockets, chat };
}

const wait = (ms = 80) => new Promise(r => setTimeout(r, ms));

it('subscribes after welcome, parses badges, drops redeliveries, follows session_reconnect', async () => {
  const m = mockTwitch();
  const got: ChatMessage[] = [], subs: string[] = [], status: string[] = [];
  const chat = new EventSubChat({
    api: new TwitchApi('id', 'secret'), broadcasterId: '123', url: m.url,
    getToken: async () => 'tok', onMessage: x => got.push(x), onStatus: s => status.push(s), log: () => {},
    subscribe: async sessionId => { subs.push(sessionId); return new Response(null, { status: 202 }); },
  });
  chat.start();
  await wait();
  expect(subs).toEqual(['session-1']);
  expect(status).toContain('connected');

  m.chat(m.sockets[0], 'm1', '!musica teste', [{ set_id: 'subscriber' }, { set_id: 'vip' }]);
  m.chat(m.sockets[0], 'm1', '!musica teste');  // redelivery
  await wait();
  expect(got).toHaveLength(1);
  expect(got[0]).toMatchObject({ login: 'fulano', text: '!musica teste' });
  expect([...got[0].roles].sort()).toEqual(['subscriber', 'vip']);

  m.sockets[0].send(JSON.stringify({ metadata: { message_type: 'session_reconnect' }, payload: { session: { reconnect_url: `${m.url}/reconnect` } } }));
  await wait(150);
  expect(subs).toEqual(['session-1']);  // subscriptions carry over: no second subscribe
  m.chat(m.sockets[1], 'm2', '!pular');
  await wait();
  expect(got.map(g => g.text)).toEqual(['!musica teste', '!pular']);

  chat.stop();
  m.wss.close();
});

it('maps badges to roles', () => {
  expect([...rolesFromBadges([{ set_id: 'broadcaster' }, { set_id: 'founder' }, { set_id: 'premium' }])].sort()).toEqual(['broadcaster', 'subscriber']);
  expect([...rolesFromBadges([{ set_id: 'lead_moderator' }])]).toEqual(['moderator']);
});

it('tells failures someone must fix from temporary ones', () => {
  expect(chatProblem(new TwitchError('token', 403, 'invalid client secret'))).toBe('error:config');
  expect(chatProblem(new TwitchError('token', 400, 'invalid client'))).toBe('error:config');
  expect(chatProblem(new TwitchError('token', 400, 'Invalid refresh token'))).toBe('error:token');
  expect(chatProblem(new TwitchError('subscribe', 403, 'subscription missing proper authorization'))).toBe('error:permission');
  expect(chatProblem(new TwitchError('token', 503, ''))).toBeNull();
  expect(chatProblem(new TwitchError('subscribe', 429, ''))).toBeNull();
  expect(chatProblem(new Error('fetch failed'))).toBeNull();
});

it('reads the reason Twitch gives when it refuses the client secret', async () => {
  const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ status: 403, message: 'invalid client secret' }), { status: 403 }));
  try { await expect(new TwitchApi('id', 'old').refresh('r')).rejects.toMatchObject({ step: 'token', status: 403, reason: 'invalid client secret' }); }
  finally { f.mockRestore(); }
});

it('keeps the cause on screen after the socket closes, and does not retry every minute', async () => {
  const m = mockTwitch();
  const status: string[] = [], logs: [string, any][] = [];
  const chat = new EventSubChat({
    api: new TwitchApi('id', 'old'), broadcasterId: '123', url: m.url, onMessage: () => {}, onStatus: s => status.push(s), log: (a, b) => logs.push([a, b]),
    getToken: async () => { throw new TwitchError('token', 403, 'invalid client secret'); },
  });
  chat.start();
  await wait(150);
  expect(status.at(-1)).toBe('error:config');
  expect(status).not.toContain('reconnecting');
  expect(logs.find(l => l[0].includes('reconnecting'))![1].wait).toBeGreaterThanOrEqual(600_000);
  chat.stop();
  m.wss.close();
});

it('a temporary failure retries quickly and stays "reconnecting" at first', async () => {
  const m = mockTwitch();
  const status: string[] = [], logs: [string, any][] = [];
  const chat = new EventSubChat({
    api: new TwitchApi('id', 's'), broadcasterId: '123', url: m.url, onMessage: () => {}, onStatus: s => status.push(s), log: (a, b) => logs.push([a, b]),
    getToken: async () => { throw new Error('fetch failed'); },
  });
  chat.start();
  await wait(150);
  expect(status).toEqual(['reconnecting']);
  expect(logs.find(l => l[0].includes('reconnecting'))![1].wait).toBe(1000);
  chat.stop();
  m.wss.close();
});

it('a revocation is not replaced by "disconnected"', async () => {
  const m = mockTwitch();
  const status: string[] = [];
  const chat = new EventSubChat({
    api: new TwitchApi('id', 's'), broadcasterId: '123', url: m.url, onMessage: () => {}, onStatus: s => status.push(s), log: () => {},
    getToken: async () => 'tok', subscribe: async () => new Response(null, { status: 202 }),
  });
  chat.start();
  await wait();
  m.sockets[0].send(JSON.stringify({ metadata: { message_type: 'revocation' }, payload: { subscription: { status: 'authorization_revoked' } } }));
  await wait();
  expect(status.at(-1)).toBe('error:revoked');
  m.wss.close();
});

it('knows a chat message was not shown even when Twitch answers 200', async () => {
  const api = new TwitchApi('id', 'secret');
  const answer = (body: unknown, status = 200) => vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
  const f = answer({ data: [{ message_id: 'a', is_sent: true, drop_reason: null }] });
  expect(await api.sendChat('t', '1', 'oi')).toEqual({ status: 200, problem: null });
  answer({ data: [{ message_id: '', is_sent: false, drop_reason: { code: 'x', message: 'held by AutoMod' } }] });
  expect((await api.sendChat('t', '1', 'oi')).problem).toContain('held by AutoMod');
  answer({ message: 'no' }, 403);
  expect(await api.sendChat('t', '1', 'oi')).toMatchObject({ status: 403, problem: expect.stringContaining('403') });
  f.mockRestore();
});

function replyRuntime(sendChat: (tok: string, id: string, text: string) => Promise<{ status: number; problem: string | null }>) {
  const told: any[] = [];
  const r = new ChannelRuntime('u', 'canal', '1', { twitch: { sendChat }, log: () => {} } as any) as any;
  r.engine = { settings: structuredClone(DEFAULT_MUSIC_SETTINGS) };
  r.token = async (force?: boolean) => (force ? 'new' : 'old');
  r.clients.add({ kind: 'dashboard', ws: { readyState: 1, send: (s: string) => told.push(JSON.parse(s).reply) } });
  return { r, told };
}

it('answers in order, renews an expired login, and drops the excess of a flood', async () => {
  const sent: string[] = [];
  const { r, told } = replyRuntime(async (tok, _id, text) => { await wait(5); if (tok === 'old') return { status: 401, problem: 'x' }; sent.push(text); return { status: 200, problem: null }; });
  r.chat = {}; r.chatReplies = true;
  for (let i = 0; i < 12; i++) r.reply(`m${i}`, 'request');
  await r.replies;
  expect(sent).toEqual(Array.from({ length: 10 }, (_, i) => `m${i}`));
  expect(told.filter(t => t.status === 'failed')).toHaveLength(2);
  r.reply('later', 'request'); await r.replies;
  expect(sent.at(-1)).toBe('later');
});

it('sends nothing with the switch or the command turned off', async () => {
  const send = vi.fn(async () => ({ status: 200, problem: null }));
  const { r, told } = replyRuntime(send);
  r.chat = {}; r.reply('a', 'request');
  r.chatReplies = true; r.engine.settings.commands.request.chatReply = false; r.reply('b', 'request');
  await r.replies;
  expect(send).not.toHaveBeenCalled();
  expect(told.map(t => t.status)).toEqual(['off', 'off']);
});

it('warns about an update only where the site is in use and may write, once', async () => {
  const sent: string[] = [], overlay = { kind: 'overlay', ws: { readyState: 1, send() {} } };
  const make = (name: string, o: { chat?: boolean; status?: string; replies?: boolean; open?: boolean; refuses?: boolean } = {}) => {
    const { r } = replyRuntime(async (_t, _id, text) => { if (!o.refuses) sent.push(`${name}: ${text}`); return { status: 200, problem: o.refuses ? 'x' : null }; });
    r.chat = o.chat === false ? null : {}; r.chatStatus = o.status ?? 'connected'; r.chatReplies = o.replies ?? true; if (o.open !== false) r.clients.add(overlay); return r;
  };
  const all = new Runtimes({} as any) as any;
  Object.entries({ usa: {}, semchat: { chat: false }, caiu: { status: 'reconnecting' }, mudo: { replies: false }, fechado: { open: false }, recusa: { refuses: true } }).forEach(([n, o]) => all.map.set(n, Promise.resolve(make(n, o))));
  expect(await all.announceUpdate(' DJ fala\nno pedido ', 0)).toEqual({ sent: 1, failed: 1, repeated: false });
  expect(sent).toEqual([`usa: ${updateNotice('DJ fala no pedido')}`]); expect(sent[0]).toContain('🆕 DJ fala no pedido');
  expect(await all.announceUpdate('', 60_000)).toEqual({ sent: 0, failed: 0, repeated: true }); expect(sent).toHaveLength(1);
  expect(updateNotice()).not.toContain('🆕'); expect(updateNotice('a'.repeat(900)).length).toBeLessThan(500);
});
