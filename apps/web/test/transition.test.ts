import { expect, it } from 'vitest';
import { DEFAULT_TRANSITION, THEME_IDS, TRANSITION_PRESETS, TRANSITION_STYLES, TransitionSchema, cutMs, transitionColors } from '@kash/contracts';
import { toPlanes } from '../src/transition/exporter.ts';
import { frameCount, layerProgress, phase } from '../src/transition/render.ts';
import { paintMask } from '../src/transition/shapes.ts';
import { buildSound, RATE, toWav } from '../src/transition/sound.ts';
import { opusHead, writeWebm } from '../src/transition/webm.ts';

it('every ready-made look and theme colour is valid', () => {
  for (const p of TRANSITION_PRESETS) expect(TransitionSchema.safeParse(p.config).error?.issues ?? [], p.id).toEqual([]);
  for (const t of THEME_IDS) expect(TransitionSchema.safeParse({ ...DEFAULT_TRANSITION, colors: transitionColors(t).colors }).success, t).toBe(true);
  expect(new Set(TRANSITION_PRESETS.map(p => p.config.style)).size).toBe(Object.keys(TRANSITION_STYLES).length);
});

it('the screen is fully covered around the moment OBS swaps the scenes', () => {
  for (const { id, config: t } of TRANSITION_PRESETS) for (const ms of [cutMs(t) - t.holdMs / 2 + 1, cutMs(t), cutMs(t) + t.holdMs / 2 - 1]) {
    expect(phase(t, ms), id).toEqual({ enter: 1, exit: 0 });
    const n = t.colors.trail.length + 1;
    expect(layerProgress(1, n - 1, n, false)).toBe(1);
  }
  const full: number[][] = [], c = { save() {}, restore() {}, fillRect: (...a: number[]) => full.push(a), fillStyle: '' } as unknown as CanvasRenderingContext2D;
  for (const s of Object.keys(TRANSITION_STYLES)) paintMask(c, s as never, 'up', 5, 1, 160, 90, false);
  expect(full).toEqual(Object.keys(TRANSITION_STYLES).map(() => [0, 0, 160, 90]));
});

it('the first layer arrives first and leaves last', () => {
  expect(layerProgress(0.4, 0, 3, false)).toBeGreaterThan(layerProgress(0.4, 2, 3, false));
  expect(layerProgress(0.4, 0, 3, true)).toBeLessThan(layerProgress(0.4, 2, 3, true));
  for (const out of [true, false]) for (const i of [0, 1, 2]) expect([layerProgress(0, i, 3, out), layerProgress(1, i, 3, out)]).toEqual([0, 1]);
});

it('keeps transparency exact and paints invisible pixels with the edge colour', () => {
  const px = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 128, 0, 0, 0, 0, 0, 0, 0, 0]);
  const { color, alpha } = toPlanes(px, 2, 2, [255, 255, 255]);
  expect([...alpha]).toEqual([255, 128, 0, 0, 128, 128]);
  expect([...color]).toEqual([235, 235, 235, 235, 128, 128]);
  expect([...toPlanes(new Uint8ClampedArray(16).fill(0).map((_, i) => (i % 4 === 3 ? 255 : 0)), 2, 2, [1, 1, 1]).color]).toEqual([16, 16, 16, 16, 128, 128]);
});

it('ready-made sounds are as long as the video, audible and never clip', () => {
  for (const kind of ['whoosh', 'impact', 'digital', 'rise'] as const) {
    const s = buildSound({ ...DEFAULT_TRANSITION, sound: { kind, volume: 1, asset: null } }, null)!;
    const peak = s[0].reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    expect(s[0]).toHaveLength((DEFAULT_TRANSITION.durationMs / 1000) * RATE);
    expect(peak, kind).toBeGreaterThan(0.1); expect(peak, kind).toBeLessThanOrEqual(1);
    expect(Math.abs(s[0].at(-1)!)).toBeLessThan(0.01);
  }
  expect(buildSound({ ...DEFAULT_TRANSITION, sound: { kind: 'none', volume: 1, asset: null } }, null)).toBeNull();
  expect(new TextDecoder().decode(toWav([new Float32Array(4)]).slice(0, 12))).toMatch(/^RIFF.{4}WAVE$/s);
});

/** reads the file back: [id, body] pairs, going inside the containers */
const INSIDE = new Set([0x18538067, 0x1654ae6b, 0xae, 0x1f43b675, 0xa0, 0x75a1, 0xa6]);
function parse(b: Uint8Array, out: [number, Uint8Array][] = []): [number, Uint8Array][] {
  for (let at = 0; at < b.length;) {
    const num = (mask: boolean) => { const len = Math.clz32(b[at]) - 23; let n = mask ? b[at] & (0xff >> len) : b[at]; for (let i = 1; i < len; i++) n = n * 256 + b[at + i]; at += len; return n; };
    const id = num(false), size = num(true), body = b.subarray(at, at + size);
    expect(body.length).toBe(size);
    out.push([id, body]); if (INSIDE.has(id)) parse(body, out);
    at += size;
  }
  return out;
}
it('writes a WebM with transparency beside every frame', () => {
  const n = 90, video = Array.from({ length: n }, (_, i) => ({ ms: (i * 1000) / 60, key: i % 60 === 0, data: new Uint8Array(200).fill(i), alpha: new Uint8Array(20).fill(i) }));
  const audio = { packets: Array.from({ length: 75 }, (_, i) => ({ ms: i * 20, key: true, data: new Uint8Array(9) })), head: opusHead(2), delayNs: 6_500_000 };
  const all = parse(writeWebm({ width: 1920, height: 1080, fps: 60, durationMs: 1500, video, audio })), of = (id: number) => all.filter(x => x[0] === id).map(x => x[1]);
  expect(of(0xa1)).toHaveLength(n); expect(of(0xa3)).toHaveLength(75);
  expect(of(0xa5).map(b => b[0])).toEqual(video.map((_, i) => i));
  expect(of(0xfb)).toHaveLength(n - 2);
  expect(of(0x86).map(b => new TextDecoder().decode(b))).toEqual(['V_VP9', 'A_OPUS']);
  expect(of(0x1f43b675)).toHaveLength(2);
  expect(frameCount({ durationMs: 1500, video: { size: '1080p', fps: 60 } })).toBe(90);
});
