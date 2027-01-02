import { expect, it, vi } from 'vitest';
import { ChannelRuntime, COMEBACK_MS, REBUILD_MS } from '../src/runtime.ts';

function back(o: { paused?: boolean; id?: string } = {}) {
  const roles: string[] = [], log = vi.fn();
  const r = new ChannelRuntime('u', 'canal', '1', { log, db: { musicEvent: { create: async () => ({}) } } } as any) as any;
  r.state = () => ({ current: { videoId: 'x' }, paused: !!o.paused });
  r.logEvent = () => {}; r.scheduleSave = () => {};
  r.engine = { playerConnected: false, setPlayerConnected() {}, checkStuck() {}, playerProgress() {}, publicState: () => ({ playId: 1 }) };
  r.lastPlayer = 'pagina'; r.lastProgress = { playId: 1, position: 40 };
  const c = { kind: 'overlay', id: o.id ?? 'pagina', ws: { readyState: 1, send: (s: string) => { const m = JSON.parse(s); if (m.type === 'role') roles.push(m.role); } } };
  r.attach(c, null); roles.length = 0;
  return { r, roles, log, done: () => r.stopWatch() };
}
const pass = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); };

it('who came back from an update and is stuck gets the player built again, twice at most', async () => {
  vi.useFakeTimers();
  try {
    const s = back(); await pass(COMEBACK_MS - 3000); expect(s.roles).toEqual([]);
    await pass(8000 + REBUILD_MS); expect(s.roles).toEqual(['mirror', 'player']);
    await pass(120_000); expect(s.roles).toEqual(['mirror', 'player', 'mirror', 'player']); s.done();
  } finally { vi.useRealTimers(); }
});
it('who is playing, paused or just opened is left alone', async () => {
  vi.useFakeTimers();
  try {
    const plays = back(); plays.r.progress(1, 41, 200); const paused = back({ paused: true }), fresh = back({ id: 'outra' });
    await pass(60_000);
    for (const s of [plays, paused, fresh]) { expect(s.roles).toEqual([]); s.done(); }
  } finally { vi.useRealTimers(); }
});
