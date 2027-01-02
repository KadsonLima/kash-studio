import { expect, it } from 'vitest';
import { DEFAULT_MUSIC_SETTINGS, DJ_LINES, type DjMoment, type Role } from '@kash/contracts';
import { Dj, MusicEngine } from '../src/index.ts';

it('varies: never the same line twice in a row, and all of them come up', () => {
  let t = 0; const dj = new Dj(() => (t += 60_000)), said: string[] = [];
  for (let i = 0; i < 200; i++) said.push(dj.pick('request'));
  expect(said.some((l, i) => l === said[i - 1])).toBe(false);
  expect(new Set(said)).toEqual(new Set(DJ_LINES.request));
});

it('complains when commands pile up, then goes back to normal', () => {
  let t = 0; const dj = new Dj(() => t), next = (m: DjMoment) => { t += 5000; return dj.pick(m); };
  expect(DJ_LINES.skip).toContain(next('skip')); expect(DJ_LINES.skip).toContain(next('skip'));
  expect(DJ_LINES.manySkips).toContain(next('skip'));
  expect(DJ_LINES.skip).toContain(next('skip'));
  t += 60_000;
  for (const m of ['skip', 'pause', 'resume', 'back'] as const) expect(DJ_LINES[m]).toContain(next(m));
  expect(DJ_LINES.many).toContain(next('request'));
});

it('talk is not one more command', () => {
  const dj = new Dj(() => 0);
  for (let i = 0; i < 10; i++) expect(DJ_LINES.called).toContain(dj.pick('called'));
  expect(DJ_LINES.skip).toContain(dj.pick('skip'));
});

it('notices when the streamer only wants to talk, and then answers normally again', () => {
  let at = 0; const dj = new Dj(() => (at += 5000));
  const said = Array.from({ length: 8 }, () => dj.pick('talkJoke'));
  expect(said.map(l => (DJ_LINES.manyTalk as readonly string[]).includes(l))).toEqual([...Array(6).fill(false), true, false]);
  const calm = new Dj(() => (at += 60_000));
  for (let i = 0; i < 20; i++) expect(DJ_LINES.talkHow).toContain(calm.pick('talkHow'));
});

it('a song asked by voice is answered; the chat and the panel never are', async () => {
  const got: DjMoment[] = [], link = (n: number) => `https://youtu.be/vid${String(n).padStart(8, '0')}`;
  const e = new MusicEngine({ channelLogin: 'canal', settings: structuredClone(DEFAULT_MUSIC_SETTINGS),
    resolver: { search: async () => null, videos: async ids => new Map(ids.map(i => [i, link(9).endsWith(i) ? null : { title: i, durationSec: 100 }])), spotifyTitle: async () => null, playlist: async () => [], related: async () => [], lyrics: async () => null },
    effects: { changed() {}, event() {}, notice() {}, reply() {}, seek() {}, dj: m => got.push(m) } });
  const me = { login: 'canal', name: 'canal', roles: new Set<Role>(['broadcaster']) };
  for (const c of [`!sr ${link(1)}`, `!sr ${link(9)}`, '!pausar', '!volume 10', '!fila', '!top', '!ajuda', '!pular', '!limpar']) await e.handleChat(me, c);
  await e.request(me, link(2), 'panel');
  expect(got).toEqual([]);
  e.clear(); e.skip();
  await e.request(me, link(3), 'panel', true); await e.request(me, link(4), 'panel', true); await e.request(me, link(9), 'panel', true);
  await e.request(me, link(4), 'panel', true);  // already queued: "send another" would be wrong
  expect(got).toEqual(['requestNow', 'request', 'requestRefused']);
});
