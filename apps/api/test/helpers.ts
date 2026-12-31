import { PrismaClient } from '@prisma/client';
import WebSocket from 'ws';
import type { Resolver, VideoInfo } from '@kash/music-engine';
import { buildApp } from '../src/app.ts';
import { loadEnv } from '../src/env.ts';

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://kash:kashdev@127.0.0.1:5440/kash_test';
export const APP_URL = 'http://localhost:3121';

// no network in tests: videos resolve to "Song <id>"; id vid66666666 is unplayable
export const fakeResolver: Resolver = {
  search: async q => ({ videoId: `s${q.replace(/\W/g, '').padEnd(10, '0').slice(0, 10)}` }),
  videos: async ids => new Map(ids.map(id => [id, id === 'vid66666666' ? null : ({ title: `Song ${id}`, durationSec: 180 } as VideoInfo)])),
  spotifyTitle: async () => 'x',
  playlist: async (id, max) => (id.startsWith('RD') ? [] : id.startsWith('PLbig') ? Array.from({ length: 600 }, (_, i) => `big${String(i).padStart(8, '0')}`) : ['pl000000001', 'pl000000002']).slice(0, max),
  related: async () => [{ videoId: 'rel00000001', title: 'Parecida', durationSec: 180 }],
  lyrics: async () => null,
};

export async function setup(over: Record<string, string> = {}) {
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: TEST_DB, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), APP_URL, DEV_LOGIN: '1',
    STORAGE_DIR: './data/uploads-test', ADMIN_LOGINS: 'chefe', ...over });
  const db = new PrismaClient({ datasourceUrl: TEST_DB });
  await db.$executeRawUnsafe('TRUNCATE "User", "AuditLog", "SystemSetting" CASCADE');
  const { app, ctx } = await buildApp(env, { db, resolver: fakeResolver });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const port = (app.server.address() as { port: number }).port;
  return { app, ctx, db, env, base: `http://127.0.0.1:${port}`, wsBase: `ws://127.0.0.1:${port}` };
}

export type Ctx = Awaited<ReturnType<typeof setup>>;

/** a logged-in browser: cookie jar + the CSRF header the web app always sends */
export async function login(t: Ctx, name: string) {
  const r = await fetch(`${t.base}/api/auth/dev-login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-kash': '1' }, body: JSON.stringify({ login: name }) });
  if (!r.ok) throw new Error(`login ${r.status}`);
  const cookie = r.headers.get('set-cookie')!.split(';')[0];
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${t.base}${path}`, { method, headers: { cookie, 'x-kash': '1', ...(body !== undefined && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  return { cookie, call, get: (p: string) => call('GET', p), post: (p: string, b: unknown = {}) => call('POST', p, b), put: (p: string, b: unknown) => call('PUT', p, b), del: (p: string, b?: unknown) => call('DELETE', p, b) };
}

/** websocket that buffers messages so tests can await the next one of a type */
export function socket(url: string, headers: Record<string, string> = {}) {
  const ws = new WebSocket(url, { headers });
  const inbox: any[] = [];
  const waiters: { type: string; res: (m: any) => void }[] = [];
  ws.on('message', raw => {
    const m = JSON.parse(String(raw));
    const i = waiters.findIndex(w => w.type === m.type);
    if (i >= 0) waiters.splice(i, 1)[0].res(m); else inbox.push(m);
  });
  const closed = new Promise<number>(res => ws.on('close', code => res(code)));
  return {
    ws, closed,
    next(type: string, ms = 2000): Promise<any> {
      const i = inbox.findIndex(m => m.type === type);
      if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
      return new Promise((res, rej) => {
        const w = { type, res };
        waiters.push(w);
        // a waiter that gave up must not swallow the next message
        setTimeout(() => { const at = waiters.indexOf(w); if (at >= 0) waiters.splice(at, 1); rej(new Error(`timeout waiting for ${type}`)); }, ms);
      });
    },
    send: (m: unknown) => ws.send(JSON.stringify(m)),
    drain() { inbox.length = 0; },
  };
}

export const tick = (ms = 50) => new Promise(r => setTimeout(r, ms));
