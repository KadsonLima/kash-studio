import type { TransitionStyle } from '@kash/contracts';

/**
 * Every style is a mask that grows from nothing (p = 0) to the whole picture (p = 1), painted in the current fill.
 * On the way out the same mask is erased instead, so the piece keeps travelling in the same direction.
 * Masks work as if everything moved left to right; the caller turns the picture for the other sides.
 */
type Ctx = CanvasRenderingContext2D;
export interface Shape { w: number; h: number; pieces: number; out: boolean }
type Mask = (c: Ctx, p: number, s: Shape) => void;

const { PI, ceil, hypot, max, min, sin, cos } = Math;
export const clamp = (x: number) => max(0, min(1, x));
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);
export const easeOut = (x: number) => 1 - (1 - x) ** 3;
/** same number for the same inputs: a frame looks identical in the preview and in the video */
export const rnd = (a: number, b = 0) => { const x = sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
/** progress of a part that starts at `delay` (0..1) when each part takes `span` of the time */
const part = (p: number, delay: number, span = 0.45) => clamp((p - delay * (1 - span)) / span);

const poly = (c: Ctx, points: [number, number][]) => { c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
/** everything left of a moving edge; `edge` gives how far the edge is at each height */
const sweep = (c: Ctx, { h }: Shape, steps: number, edge: (y: number) => number) =>
  poly(c, [[-10, -10], ...Array.from({ length: steps + 1 }, (_, i): [number, number] => [edge((i / steps) * h), -10 + (i / steps) * (h + 20)]), [-10, h + 10]]);

const cells = (s: Shape, size: number, fn: (x: number, y: number, delay: number, i: number, j: number) => void) => {
  const nx = ceil(s.w / size), ny = ceil(s.h / size);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) fn(i * size, j * size, (i + 0.5) / nx, i, j);
};
const cellSize = (s: Shape) => min(s.w, s.h) / (2 + s.pieces * 1.6);

export const MASKS: Record<TransitionStyle, Mask> = {
  stripes: (c, p, s) => { const tilt = s.h * 0.35; sweep(c, s, 1, y => -tilt + p * (s.w + tilt) + (1 - y / s.h) * tilt); },
  blades: (c, p, s) => {
    const n = s.pieces + 1, bh = s.h / n, tilt = bh * 0.6;
    for (let i = 0; i < n; i++) {
      const q = part(p, n > 1 ? i / (n - 1) : 0, 0.6), y = i * bh - 0.5, fromRight = i % 2 === 1, x = q * (s.w + tilt);
      if (q > 0) poly(c, fromRight ? [[s.w + 10, y], [s.w - x + tilt, y], [s.w - x, y + bh + 1], [s.w + 10, y + bh + 1]] : [[-10, y], [x, y], [x - tilt, y + bh + 1], [-10, y + bh + 1]]);
    }
  },
  curtain: (c, p, s) => {
    const half = (s.w / 2) * p, folds = s.h * 0.02;
    if (s.out) return c.fillRect(s.w / 2 - half, -10, half * 2, s.h + 20);
    const edge = (y: number) => half + sin((y / s.h) * PI * 6) * folds * sin(p * PI);
    sweep(c, s, 40, edge);
    c.save(); c.translate(s.w, 0); c.scale(-1, 1); sweep(c, s, 40, edge); c.restore();
  },
  gate: (c, p, s) => {
    const teeth = s.pieces * 2, th = s.h / teeth, deep = min(th * 0.8, s.w * 0.12), mid = s.w / 2, open = (1 - (s.out ? 1 - p : p)) * (mid + deep);
    // two leaves with matching teeth: closing brings them together, opening pulls them apart
    const seam: [number, number][] = [];
    for (let i = 0; i < teeth; i++) { const x = mid + (i % 2 ? deep : -deep) / 2; seam.push([x, i * th], [x, (i + 1) * th]); }
    const left: [number, number][] = [[-s.w, 0], ...seam, [-s.w, s.h]], right: [number, number][] = [[2 * s.w, 0], ...seam, [2 * s.w, s.h]];
    if (!s.out) { poly(c, left.map(([x, y]) => [x - open, y])); poly(c, right.map(([x, y]) => [x + open, y])); return; }
    poly(c, [...seam.map(([x, y]): [number, number] => [x - open, y]), ...seam.map(([x, y]): [number, number] => [x + open, y]).reverse()]);
  },
  blinds: (c, p, s) => { const n = s.pieces * 2, bw = s.w / n; for (let i = 0; i < n; i++) { const q = part(p, i / (n - 1), 0.6); if (q > 0) c.fillRect(i * bw - 0.5, -10, q * bw + 1, s.h + 20); } },
  iris: (c, p, s) => { c.beginPath(); c.arc(s.w / 2, s.h / 2, (hypot(s.w, s.h) / 2) * p, 0, 2 * PI); c.fill(); },
  clock: (c, p, s) => { const n = s.pieces, r = hypot(s.w, s.h); for (let i = 0; i < n; i++) { const a = -PI / 2 + (i / n) * 2 * PI; c.beginPath(); c.moveTo(s.w / 2, s.h / 2); c.arc(s.w / 2, s.h / 2, r, a, a + (p / n) * 2 * PI); c.fill(); } },
  diamonds: (c, p, s) => {
    const d = cellSize(s);
    for (let i = 0; i <= ceil(s.w / d) + 1; i++) for (let j = 0; j <= ceil(s.h / d) + 1; j++) {
      const r = part(p, clamp((i * d) / s.w)) * d * 1.02, x = i * d, y = j * d;
      if (r > 0) poly(c, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]]);
    }
  },
  hexagons: (c, p, s) => {
    const r = cellSize(s) * 0.62, dx = r * 1.5, dy = r * Math.sqrt(3);
    for (let i = 0; i <= ceil(s.w / dx) + 1; i++) for (let j = 0; j <= ceil(s.h / dy) + 1; j++) {
      const q = part(p, clamp((i * dx) / s.w) * 0.8 + rnd(i, j) * 0.2) * r * 1.03, x = i * dx, y = j * dy + (i % 2 ? dy / 2 : 0);
      if (q > 0) poly(c, Array.from({ length: 6 }, (_, k): [number, number] => [x + q * cos((k * PI) / 3), y + q * sin((k * PI) / 3)]));
    }
  },
  blocks: (c, p, s) => { const d = cellSize(s) * 0.7; cells(s, d, (x, y, at, i, j) => { if (p > 0 && p >= at * 0.55 + rnd(i, j) * 0.44) c.fillRect(x - 0.5, y - 0.5, d + 1, d + 1); }); },
  wave: (c, p, s) => { const a = s.w * 0.07; sweep(c, s, 80, y => -a + p * (s.w + 2 * a) + a * sin((y / s.h) * PI * 2 * (0.5 + s.pieces * 0.5) + p * 5) * 0.95); },
  zigzag: (c, p, s) => {
    const n = s.pieces * 2, a = s.w * 0.12, at = -a + p * (s.w + 2 * a);
    poly(c, [[-10, -10], ...Array.from({ length: n + 1 }, (_, i): [number, number] => [at + (i % 2 ? a : -a) * (0.55 + rnd(i, 3) * 0.45), (i / n) * (s.h + 20) - 10]), [-10, s.h + 10]]);
  },
  splash: (c, p, s) => {
    const n = 5 + s.pieces * 4, big = hypot(s.w, s.h) / 2;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const q = easeOut(part(p, i / n, 0.5)), x = rnd(i, 1) * s.w, y = rnd(i, 2) * s.h, r = big * (0.18 + rnd(i, 4) * 0.3) * q;
      if (r > 0) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 2 * PI); }
    }
    const last = part(p, 1, 0.45) * big * 1.02; if (last > 0) { c.moveTo(s.w / 2 + last, s.h / 2); c.arc(s.w / 2, s.h / 2, last, 0, 2 * PI); }
    c.fill();
  },
  smoke: (c, p, s) => {
    const n = 14 + s.pieces * 6, base = min(s.w, s.h), alpha = c.globalAlpha;
    for (let i = 0; i < n; i++) {
      const u = (i + rnd(i, 7)) / n, q = part(p, u * 0.8, 0.55);
      if (q <= 0) continue;
      const r = base * (0.28 + rnd(i, 5) * 0.3) * (0.5 + q), x = u * s.w + (1 - q) * -s.w * 0.12, y = rnd(i, 6) * s.h, g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, '#000'); g.addColorStop(0.35, '#000b'); g.addColorStop(1, '#0000');
      c.fillStyle = g; c.globalAlpha = alpha * min(1, q * 1.4); c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    c.fillStyle = '#000'; c.globalAlpha = alpha * clamp((p - 0.55) / 0.45); c.fillRect(-10, -10, s.w + 20, s.h + 20); c.globalAlpha = alpha;
  },
  glitch: (c, p, s) => {
    const n = 6 + s.pieces * 3, step = Math.floor(p * 14);
    for (let i = 0; i < n; i++) {
      const y = (i * s.h) / n, q = clamp(p * 1.5 - rnd(i, 9) * 0.5), jump = (rnd(i, step) - 0.5) * s.w * 0.25 * sin(p * PI);
      if (q <= 0) continue;
      c.fillRect(i % 2 ? s.w - s.w * q + jump : -s.w * 0.2 + jump, y - 0.5, s.w * q + s.w * 0.2, s.h / n + 1);
    }
  },
  fade: (c, p, s) => { const a = c.globalAlpha; c.globalAlpha = a * p; c.fillRect(-10, -10, s.w + 20, s.h + 20); c.globalAlpha = a; },
};

/** paints the mask on the whole picture, turned to the chosen side; p = 1 always covers every pixel */
export function paintMask(c: Ctx, style: TransitionStyle, side: string, pieces: number, p: number, W: number, H: number, out: boolean) {
  if (p <= 0) return;
  c.save();
  c.fillStyle = '#000';
  if (p >= 1) c.fillRect(0, 0, W, H);
  else {
    const turned = side === 'down' || side === 'up', w = turned ? H : W, h = turned ? W : H;
    c.translate(W / 2, H / 2); c.rotate({ right: 0, down: PI / 2, left: PI, up: -PI / 2 }[side] ?? 0); c.translate(-w / 2, -h / 2);
    MASKS[style](c, p, { w, h, pieces, out });
  }
  c.restore();
}
