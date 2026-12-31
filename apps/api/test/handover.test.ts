import { expect, it, vi } from 'vitest';
import { ChannelRuntime, HANDOVER_MS, REBUILD_MS } from '../src/runtime.ts';

// no database or network: only who plays
function room(n: number) {
  const state = { current: { videoId: 'a' } as object | null, paused: false, playId: 1 };
  const r = new ChannelRuntime('u', 'canal', '1', { log() {} } as any) as any;
  r.engine = { publicState: () => state, playerProgress() {}, settings: {} };
  const open = Array.from({ length: n }, (_, i) => { const c: any = { kind: 'overlay', role: i ? 'mirror' : 'player', got: [] }; c.ws = { readyState: 1, send: (s: string) => c.got.push(JSON.parse(s)) }; r.clients.add(c); return c; });
  let now = Date.now();
  const wait = (ms: number) => { for (const end = now + ms; now < end;) r.handOver(now += 5000); };
  r.handOver(now);
  return { r, open, state, wait, roles: () => open.map(c => c.role).join(), move: (pos: number) => { r.progress(state.playId, pos, 200); now = Date.now(); } };
}

it('a frozen player gives its place to the other, from the same point, and stops first', () => {
  const { r, open: [a, b], wait, roles, move } = room(2);
  move(42);
  wait(HANDOVER_MS - 5000); expect(roles()).toBe('player,mirror');
  wait(5000); expect(roles()).toBe('mirror,player');
  expect(a.got.at(-1)).toEqual({ type: 'role', role: 'mirror', position: 42 });
  expect(b.got.at(-1)).toEqual({ type: 'role', role: 'player', position: 42 });
  expect([...r.clients].filter((c: any) => c.role === 'player')).toHaveLength(1);
});

it('changing songs does not give a frozen player more time', () => {
  const { state, wait, roles } = room(2);
  wait(10_000); state.playId++; wait(10_000);
  expect(roles()).toBe('mirror,player');
});

it('stays put while the song moves, is paused, or there is nothing playing', () => {
  const { state, wait, roles, move } = room(2);
  for (let i = 1; i < 6; i++) { move(i * 10); wait(15_000); }
  expect(roles()).toBe('player,mirror');
  state.paused = true; wait(120_000); state.paused = false; wait(15_000); expect(roles()).toBe('player,mirror');
  state.current = null; wait(120_000); expect(roles()).toBe('player,mirror');
});

it('when nobody can play, each tries once and they stop swapping; it works again after the song moves', () => {
  const { wait, roles, move, open } = room(3);
  wait(300_000);
  expect(roles()).toBe('mirror,mirror,player');
  expect(open.reduce((n, c) => n + c.got.filter((m: any) => m.type === 'role').length, 0)).toBe(4);
  move(5); wait(HANDOVER_MS); expect(roles()).toBe('player,mirror,mirror');
});

it('alone, or with the other one gone, nothing changes', () => {
  const one = room(1); one.wait(120_000); expect(one.roles()).toBe('player'); expect(one.open[0].got).toEqual([]);
  const two = room(2); two.open[1].ws.readyState = 3; two.wait(120_000); expect(two.roles()).toBe('player,mirror');
});

it('the button passes the sound on at once, and pressing again goes on to the next', () => {
  const { r, open: [a, b], roles, move } = room(3);
  move(42);
  expect(r.unstick()).toBe(true); expect(roles()).toBe('mirror,player,mirror');
  expect([a.got.at(-1), b.got.at(-1)]).toEqual([{ type: 'role', role: 'mirror', position: 42 }, { type: 'role', role: 'player', position: 42 }]);
  r.unstick(); expect(roles()).toBe('mirror,mirror,player');
  r.unstick(); expect(roles()).toBe('player,mirror,mirror');
});

it('with one widget the button makes it build the player again; with none it says so', () => {
  vi.useFakeTimers();
  const { r, open: [a], move, roles } = room(1);
  move(42); r.unstick();
  expect(a.got).toEqual([{ type: 'role', role: 'mirror', position: 42 }]);
  vi.advanceTimersByTime(REBUILD_MS);
  expect(a.got.at(-1)).toEqual({ type: 'role', role: 'player', position: 42 }); expect(roles()).toBe('player');
  vi.useRealTimers();
  expect(room(0).r.unstick()).toBe(false);
});
