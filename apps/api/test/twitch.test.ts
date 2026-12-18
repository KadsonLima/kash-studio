import { it, expect } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { EventSubChat, rolesFromBadges, TwitchApi, type ChatMessage } from '../src/twitch.ts';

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
