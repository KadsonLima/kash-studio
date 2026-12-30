import { afterEach, describe, expect, it, vi } from 'vitest';
import { isIdle, readPad, stick, watchPad, type PadState } from '../src/controller/pad.ts';

const pad = (index: number, pressed: number[] = [], axes = [0, 0, 0, 0]) => ({ index, id: `pad${index}`, connected: true, mapping: 'standard', axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });

describe('reading a controller', () => {
  it('ignores drift inside the deadzone and still reaches the edge', () => {
    expect(stick(0.05, -0.05, 0.1)).toEqual([0, 0]);
    expect(stick(1, 0, 0.1)[0]).toBeCloseTo(1);
    expect(Math.hypot(...stick(1, 1, 0.1))).toBeCloseTo(1);
    expect(stick(0, 0, 0)).toEqual([0, 0]);
  });
  it('copes with controllers that have fewer buttons or axes', () => {
    const p = readPad({ buttons: [{ pressed: true, value: 0, touched: true }], axes: [1] }, 0.1);
    expect(p.buttons).toHaveLength(18);
    expect(p.buttons[0]).toBeGreaterThan(0);
    expect(p.axes).toEqual([1, 0, 0, 0]);
    expect(isIdle(readPad(pad(0) as never, 0.1))).toBe(true);
  });
});

describe('choosing the controller', () => {
  afterEach(() => vi.unstubAllGlobals());
  function world(option: number) {
    let list: unknown[] = [], step = () => {};
    vi.stubGlobal('navigator', { getGamepads: () => list });
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => { step = f; return 1; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const seen: [PadState | null, string | undefined][] = [];
    watchPad({ pad: option, deadzone: 0.1 }, (p, i) => seen.push([p, i?.id]));
    return { seen, frame: (l: unknown[]) => { list = l; step(); return seen.at(-1)?.[1]; } };
  }
  it('follows the one being used, not a silent virtual one, and reports only changes', () => {
    const w = world(-1);
    expect(w.frame([pad(0), pad(1)])).toBe('pad0');
    expect(w.frame([pad(0), pad(1, [2])])).toBe('pad1');
    expect(w.frame([pad(0), pad(1)])).toBe('pad1');
    const n = w.seen.length;
    w.frame([pad(0), pad(1)]);
    expect(w.seen.length).toBe(n);
    w.frame([null, null]);
    expect(w.seen.at(-1)![0]).toBeNull();
  });
  it('sticks to a chosen slot', () => {
    const w = world(0);
    expect(w.frame([pad(0), pad(1, [2])])).toBe('pad0');
  });
});
