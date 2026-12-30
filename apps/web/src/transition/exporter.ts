import type { Transition } from '@kash/contracts';
import { canvasSize, createRenderer, frameCount, loadFont, type Pictures } from './render.ts';
import { RATE } from './sound.ts';
import { opusHead, writeWebm, type Packet } from './webm.ts';

/** straight RGBA to the two planes sets a transparent VP9 needs: BT.709 colours, and the transparency as brightness */
export function toPlanes(rgba: Uint8ClampedArray, w: number, h: number, edge: [number, number, number]): { color: Uint8Array<ArrayBuffer>; alpha: Uint8Array<ArrayBuffer> } {
  const n = w * h, color = new Uint8Array(n * 1.5), alpha = new Uint8Array(n * 1.5).fill(128, n), uAt = n, vAt = n * 1.25;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    let rs = 0, gs = 0, bs = 0;
    for (let k = 0; k < 4; k++) {
      const p = (y + (k >> 1)) * w + x + (k & 1), i = p * 4, a = rgba[i + 3], see = a > 8;
      // invisible pixels take the colour of the edge, or it would get a dark outline
      const r = see ? rgba[i] : edge[0], g = see ? rgba[i + 1] : edge[1], b = see ? rgba[i + 2] : edge[2];
      color[p] = 16.5 + 0.18259 * r + 0.61423 * g + 0.06201 * b; alpha[p] = a; rs += r; gs += g; bs += b;
    }
    const c = (y >> 1) * (w >> 1) + (x >> 1);
    color[uAt + c] = 128.5 + (-0.10064 * rs - 0.33857 * gs + 0.43922 * bs) / 4;
    color[vAt + c] = 128.5 + (0.43922 * rs - 0.39894 * gs - 0.04027 * bs) / 4;
  }
  return { color, alpha };
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const NOT_HERE = 'este navegador não gera o vídeo: abra o site no Chrome ou no Edge do computador';

/** Draws every frame and returns the finished WebM. Nothing is recorded in real time, so a slow computer only takes longer. */
export async function exportTransition(t: Transition, pics: Pictures, sound: Float32Array<ArrayBuffer>[] | null, onProgress: (share: number) => void, signal: AbortSignal): Promise<Blob> {
  const [w, h] = canvasSize(t), { fps } = t.video, frames = frameCount(t), step = 1e6 / fps;
  const config = (bitrate: number): VideoEncoderConfig => ({ codec: 'vp09.00.41.08', width: w, height: h, framerate: fps, bitrate, latencyMode: 'quality' });
  if (typeof VideoEncoder === 'undefined' || !(await VideoEncoder.isConfigSupported(config(1e6)).catch(() => null))?.supported) throw new Error(NOT_HERE);
  await loadFont(t.text.font);

  let failed: unknown = null;
  const rate = (w * h * fps) / (1920 * 1080 * 60);
  const open = (bitrate: number) => {
    const got = new Map<number, { key: boolean; data: Uint8Array }>();
    const enc = new VideoEncoder({ error: e => (failed ??= e), output: c => { const data = new Uint8Array(c.byteLength); c.copyTo(data); got.set(Math.round(c.timestamp / step), { key: c.type === 'key', data }); } });
    enc.configure(config(bitrate));
    return { enc, got };
  };
  const color = open(16e6 * rate + 2e6), alpha = open(6e6 * rate + 1e6);
  const el = document.createElement('canvas'); el.width = w; el.height = h;
  const c = el.getContext('2d', { willReadFrequently: true })!, draw = createRenderer(w, h), edge = rgb(t.colors.trail[0] ?? t.colors.main);
  let covered = false;
  try {
    for (let i = 0; i < frames; i++) {
      signal.throwIfAborted();
      if (failed) throw failed;
      draw(c, t, (i * 1000) / fps, pics);
      const planes = toPlanes(c.getImageData(0, 0, w, h).data, w, h, edge), at = { timestamp: Math.round(i * step), duration: Math.round(step), codedWidth: w, codedHeight: h, format: 'I420' as const };
      // a fresh picture when the screen becomes fully covered: compression would leave it a little see-through
      const full = planes.alpha.subarray(0, w * h).every(a => a === 255), keyFrame = i % fps === 0 || (full && !covered);
      covered = full;
      for (const [{ enc }, data] of [[color, planes.color], [alpha, planes.alpha]] as const) {
        const f = new VideoFrame(data, { ...at, colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } });
        enc.encode(f, { keyFrame }); f.close();
      }
      onProgress((i + 1) / frames);
      do await new Promise(r => setTimeout(r)); while (!failed && Math.max(color.enc.encodeQueueSize, alpha.enc.encodeQueueSize) > 4);
    }
    await Promise.all([color.enc.flush(), alpha.enc.flush()]);
    if (failed) throw failed;
    const video: Packet[] = Array.from({ length: frames }, (_, i) => {
      const v = color.got.get(i), a = alpha.got.get(i);
      if (!v || !a) throw new Error('o vídeo saiu incompleto: tente de novo');
      return { ms: (i * 1000) / fps, key: v.key, data: v.data, alpha: a.data };
    });
    if (!video[0].key) throw new Error('o vídeo saiu incompleto: tente de novo');
    const audio = sound && (await encodeSound(sound));
    return new Blob([writeWebm({ width: w, height: h, fps, durationMs: t.durationMs, video, audio })], { type: 'video/webm' });
  } finally { for (const { enc } of [color, alpha]) if (enc.state !== 'closed') enc.close(); }
}

async function encodeSound(sound: Float32Array<ArrayBuffer>[]) {
  const packets: Packet[] = [], n = sound[0].length;
  let head: Uint8Array | null = null, failed: unknown = null;
  if (typeof AudioEncoder === 'undefined') throw new Error('este navegador não grava o som: use o Chrome ou o Edge, ou escolha Sem som');
  const enc = new AudioEncoder({ error: e => (failed ??= e), output: (c, meta) => {
    const data = new Uint8Array(c.byteLength), d = meta?.decoderConfig?.description; c.copyTo(data);
    if (d && !head) head = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array((d as ArrayBufferView).buffer as ArrayBuffer, (d as ArrayBufferView).byteOffset, d.byteLength);
    packets.push({ ms: Math.max(0, c.timestamp / 1000), key: true, data });
  } });
  enc.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 2, bitrate: 160_000 });
  const planar = new Float32Array(n * 2); planar.set(sound[0]); planar.set(sound[1], n);
  const d = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: 0, data: planar });
  enc.encode(d); d.close();
  await enc.flush().catch(e => { throw failed ?? e; }); enc.close();
  if (failed) throw failed;
  const h = head ?? opusHead(2), skip = new DataView(h.buffer, h.byteOffset).getUint16(10, true);
  return { packets, head: h, delayNs: Math.round((skip * 1e9) / 48_000) };
}
