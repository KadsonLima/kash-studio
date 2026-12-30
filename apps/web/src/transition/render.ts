import { TRANSITION_SIZES, type Transition } from '@kash/contracts';
import { clamp, easeInOut, easeOut, paintMask, rnd } from './shapes.ts';

type Ctx = CanvasRenderingContext2D;
export interface Pictures { logo: HTMLImageElement | null; background: HTMLImageElement | null }
export const NO_PICTURES: Pictures = { logo: null, background: null };
const { PI, sin, cos, min, max } = Math;
const LAG = 0.3;  // how much of the movement separates the first coloured layer from the main one

/** where the video is at `ms`: how much of the way in and of the way out, 0..1 each */
export function phase(t: Pick<Transition, 'durationMs' | 'holdMs'>, ms: number): { enter: number; exit: number } {
  const move = (t.durationMs - t.holdMs) / 2;
  return { enter: clamp(ms / move), exit: clamp((ms - move - t.holdMs) / move) };
}
/** progress of layer `i` of `n`: the first one arrives first and leaves last, the main one (last) is on top */
export function layerProgress(p: number, i: number, n: number, out: boolean): number {
  if (n === 1) return easeInOut(p);
  const order = out ? n - 1 - i : i, delay = (order / (n - 1)) * LAG;
  return easeInOut(clamp((p - delay) / (1 - LAG)));
}
export const frameCount = (t: Pick<Transition, 'durationMs' | 'video'>) => Math.round((t.durationMs / 1000) * t.video.fps);

const make = (w: number, h: number) => { const el = document.createElement('canvas'); el.width = w; el.height = h; return [el, el.getContext('2d')!] as const; };
const cover = (c: Ctx, img: HTMLImageElement, w: number, h: number) => { const k = max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k; c.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih); };

function paintPattern(c: Ctx, t: Transition, W: number, H: number, ms: number) {
  const { kind, color, opacity } = t.pattern, u = min(W, H) / 1080;
  if (kind === 'none') return;
  c.save(); c.globalAlpha = opacity; c.fillStyle = c.strokeStyle = color;
  if (kind === 'lines') {
    const gap = 46 * u, shift = (ms * 0.06 * u) % (gap * 2);
    c.lineWidth = gap * 0.75; c.beginPath();
    for (let x = -H - gap * 2 + shift; x < W + gap * 2; x += gap * 2) { c.moveTo(x, H + 20); c.lineTo(x + H, -20); }
    c.stroke();
  } else if (kind === 'dots') {
    const gap = 54 * u; c.beginPath();
    for (let y = 0, r = 0; y < H + gap; y += gap * 0.86, r++) for (let x = r % 2 ? gap / 2 : 0; x < W + gap; x += gap) { const d = 5 * u + (y / H) * 15 * u; c.moveTo(x + d, y); c.arc(x, y, d, 0, 2 * PI); }
    c.fill();
  } else if (kind === 'grid') {
    const gap = 72 * u; c.lineWidth = 3 * u; c.beginPath();
    for (let x = (W / 2) % gap; x < W; x += gap) { c.moveTo(x, 0); c.lineTo(x, H); }
    for (let y = (H / 2) % gap; y < H; y += gap) { c.moveTo(0, y); c.lineTo(W, y); }
    c.stroke();
  } else {
    const n = 18, turn = ms * 0.00025; c.translate(W / 2, H / 2);
    for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, W + H, turn + (i / n) * 2 * PI, turn + ((i + 0.5) / n) * 2 * PI); c.fill(); }
  }
  c.restore();
}

function particle(c: Ctx, kind: Transition['particles']['kind'], r: number, i: number, turn: number) {
  c.beginPath();
  if (kind === 'sparks') { c.ellipse(0, 0, r * 2.6, r * 0.28, 0, 0, 2 * PI); c.fill(); }
  else if (kind === 'confetti') { c.scale(1, cos(turn * 3 + i)); c.fillRect(-r * 0.5, -r * 0.8, r, r * 1.6); }
  else if (kind === 'stars') { for (let k = 0; k < 8; k++) { const d = k % 2 ? r * 0.28 : r * 1.1, a = (k * PI) / 4; c.lineTo(cos(a) * d, sin(a) * d); } c.fill(); }
  else if (kind === 'leaves') { c.moveTo(-r * 1.3, 0); c.quadraticCurveTo(0, -r * 1.1, r * 1.3, 0); c.quadraticCurveTo(0, r * 1.1, -r * 1.3, 0); c.fill(); }
  else { c.arc(0, 0, r, 0, 2 * PI); c.lineWidth = r * 0.16; c.stroke(); c.beginPath(); c.arc(-r * 0.35, -r * 0.35, r * 0.18, 0, 2 * PI); c.fill(); }
}
function paintParticles(c: Ctx, t: Transition, W: number, H: number, ms: number, show: number) {
  const { kind, amount, color } = t.particles;
  if (kind === 'none' || show <= 0) return;
  const n = amount * 9, unit = min(W, H), time = ms / 1000, colors = [color, ...(kind === 'confetti' ? [...t.colors.trail, t.text.color] : [])];
  for (let i = 0; i < n; i++) {
    const speed = 0.25 + rnd(i, 11) * 0.5, wide = kind === 'sparks', up = kind === 'bubbles' ? -1 : 1, still = kind === 'stars';
    const go = still ? 0 : time * speed, wrap = (v: number) => (((v % 1.2) + 1.2) % 1.2) - 0.1;
    const x = wrap(rnd(i, 12) * 1.2 + (wide ? go * 2 : sin(time * 2 + i) * 0.015)) * W, y = wrap(rnd(i, 13) * 1.2 + (wide ? 0 : up * go)) * H;
    const r = unit * (0.006 + rnd(i, 14) * 0.016) * (still ? 0.5 + 0.5 * Math.abs(sin(time * 3 + i * 2)) : 1), turn = rnd(i, 15) * 6 + (still || wide || kind === 'bubbles' ? 0 : time * (1 + rnd(i, 16) * 3));
    c.save(); c.globalAlpha = show * (0.55 + rnd(i, 17) * 0.45); c.fillStyle = c.strokeStyle = colors[i % colors.length];
    c.translate(x, y); c.rotate(turn); particle(c, kind, r, i, turn); c.restore();
  }
}

export const fontOf = (font: string, px: number) => `${{ Inter: '800', 'Barlow Semi Condensed': 'italic 800', 'Bebas Neue': '400', Orbitron: '700', 'Press Start 2P': '400' }[font] ?? '700'} ${px}px '${font}'`;

/** logo and text come in over the end of the way in and leave at the start of the way out */
function contentTimes(t: Transition, ms: number) {
  const move = (t.durationMs - t.holdMs) / 2, start = move * 0.62, end = move + t.holdMs;
  return { at: (delay: number) => clamp((ms - start - delay * move * 0.25) / (move * 0.38 + t.holdMs * 0.35)), gone: clamp((ms - end) / (move * 0.4)) };
}
function placed(c: Ctx, kind: Transition['text']['move'], q: number, gone: number, x: number, y: number, W: number, H: number, side: string, draw: () => void) {
  if (q <= 0 || gone >= 1) return;
  const e = easeOut(q), over = 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2;  // a little past the end, then back
  c.save(); c.translate(x, y); c.globalAlpha = min(1, q * 3) * (1 - gone);
  const dir = side === 'left' ? -1 : 1;
  if (kind === 'zoom') { const k = max(0.01, over); c.scale(k, k); }
  if (kind === 'spin') { const k = max(0.01, e); c.scale(k, k); c.rotate((1 - e) * -PI * 1.5); }
  if (kind === 'drop') c.translate(0, (over - 1) * H * 0.6);
  if (kind === 'slide') c.translate(((e - 1) * 0.6 + easeInOut(gone) * 0.5) * W * dir, 0);
  if (kind !== 'slide') { const k = 1 + gone * 0.25; c.scale(k, k); }
  draw(); c.restore();
}

function paintContent(c: Ctx, t: Transition, pics: Pictures, W: number, H: number, ms: number) {
  const { at, gone } = contentTimes(t, ms), { text } = t, logo = t.logo && pics.logo, title = text.value.trim(), sub = text.sub.trim();
  if (!logo && !title && !sub) return;
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const fit = (s: string, px: number, room: number) => { c.font = fontOf(text.font, px); const w = c.measureText(s).width; return w > room ? (px * room) / w : px; };
  const side = min(W, H), gap = side * 0.04;
  let lw = 0, lh = 0;
  if (logo) { const box = side * t.logo!.size, k = min((W * 0.9) / logo.naturalWidth, box / max(logo.naturalHeight, logo.naturalWidth * 0.5)); lw = logo.naturalWidth * k; lh = logo.naturalHeight * k; }
  const row = t.row && !!logo && !!(title || sub), room = row ? max(W * 0.2, W * 0.92 - lw - gap) : W * 0.9;
  const px = title ? fit(title, side * text.size, room) : 0, spx = sub ? fit(sub, side * text.size * 0.38, room) : 0;
  const width = (s: string, size: number) => { c.font = fontOf(text.font, size); return s ? c.measureText(s).width : 0; };
  const tw = max(width(title, px), width(sub, spx)), th = px + (title && sub ? px * 0.12 : 0) + spx * 1.1;
  const cx = row ? (W - lw - gap - tw) / 2 + lw + gap + tw / 2 : W / 2, top = row ? (H - th) / 2 : (H - lh - th - (logo && th ? gap : 0)) / 2 + (logo ? lh + (th ? gap : 0) : 0);
  if (logo) placed(c, t.logo!.move, at(0), gone, row ? (W - lw - gap - tw) / 2 + lw / 2 : W / 2, row ? H / 2 : (H - lh - th - (th ? gap : 0)) / 2 + lh / 2, W, H, t.side, () => c.drawImage(logo, -lw / 2, -lh / 2, lw, lh));
  const write = (s: string, size: number, y: number, delay: number) => {
    if (!s) return;
    const print = (str: string, x: number) => { if (text.outline) { c.strokeStyle = t.colors.trail[0] ?? t.colors.main2; c.lineWidth = size * 0.14; c.strokeText(str, x, 0); } c.fillStyle = text.color; c.fillText(str, x, 0); };
    if (text.move !== 'letters') return placed(c, text.move, at(delay), gone, cx, y, W, H, t.side, () => { c.font = fontOf(text.font, size); print(s, 0); });
    const chars = [...s], full = width(s, size);
    c.font = fontOf(text.font, size);
    const spots = chars.map((ch, i) => c.measureText(chars.slice(0, i + 1).join('')).width - c.measureText(ch).width / 2);
    chars.forEach((ch, i) => placed(c, 'fade', clamp((at(delay) * 1.6 - (i / chars.length)) / 0.6), gone, cx - full / 2 + spots[i], y, W, H, t.side, () => { c.font = fontOf(text.font, size); print(ch, 0); }));
  };
  write(title, px, top + px / 2, 0.5);
  write(sub, spx, top + th - spx * 0.55, 1);
  c.restore();
}

/** Draws any moment of the transition. One renderer keeps its two work canvases between frames. */
export function createRenderer(W: number, H: number) {
  const [layer, l] = make(W, H), [mask, m] = make(W, H);
  return (c: Ctx, t: Transition, ms: number, pics: Pictures) => {
    const { enter, exit } = phase(t, ms), fills = [...t.colors.trail, null], n = fills.length, out = exit > 0;
    c.clearRect(0, 0, W, H);
    if (enter > 0 && exit < 1) fills.forEach((color, i) => {
      const p = layerProgress(out ? exit : enter, i, n, out);
      if (out ? p >= 1 : p <= 0) return;
      l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, W, H);
      if (color) { l.fillStyle = color; l.fillRect(0, 0, W, H); } else {
        if (t.colors.gradient) { const g = l.createLinearGradient(0, 0, W, H); g.addColorStop(0, t.colors.main); g.addColorStop(1, t.colors.main2); l.fillStyle = g; } else l.fillStyle = t.colors.main;
        l.fillRect(0, 0, W, H);
        if (t.background && pics.background) { l.globalAlpha = t.background.opacity; cover(l, pics.background, W, H); l.globalAlpha = 1; }
        paintPattern(l, t, W, H, ms);
      }
      if (out ? p > 0 : p < 1) {
        m.clearRect(0, 0, W, H); paintMask(m, t.style, t.side, t.pieces, p, W, H, out);
        l.globalCompositeOperation = out ? 'destination-out' : 'destination-in'; l.drawImage(mask, 0, 0);
      }
      c.drawImage(layer, 0, 0);
    });
    paintParticles(c, t, W, H, ms, clamp(enter * 1.6 - 0.6) * clamp(1 - exit * 1.6));
    paintContent(c, t, pics, W, H, ms);
    if (t.flash) { const far = Math.abs(ms - t.durationMs / 2) / min(180, t.holdMs / 2); if (far < 1) { c.save(); c.globalAlpha = (1 - far) ** 1.5 * 0.9; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.restore(); } }
  };
}
export const canvasSize = (t: Pick<Transition, 'video'>) => TRANSITION_SIZES[t.video.size];
export async function loadFont(font: string) { await document.fonts.load(fontOf(font, 40), 'AÇãé19'); }
