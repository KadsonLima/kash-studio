import type { Transition } from '@kash/contracts';
import { rnd } from './shapes.ts';

export const RATE = 48_000, MAX_SOUND_SEC = 10;
const { sin, exp, PI, min, max } = Math;

/** one sample of a ready-made sound; `x` goes 0..1 through the transition, `s` is in seconds */
function soundAt(kind: Transition['sound']['kind'], i: number, x: number, s: number, cut: number, low: { v: number; w: number }): number {
  const noise = rnd(i % 65_521, i >> 16) * 2 - 1, near = s - cut, bell = exp(-(((x - 0.5) / 0.2) ** 2));
  if (kind === 'whoosh') { const k = 0.02 + bell * 0.22; low.v += k * (noise - low.v); low.w += 0.01 * (low.v - low.w); return (low.v - low.w) * bell * 2; }
  if (kind === 'impact') {
    low.v += 0.05 * (noise - low.v);
    const before = near < 0 ? low.v * exp(near * 9) * 0.7 : 0, after = near >= 0 ? sin(2 * PI * (48 * near + 9 * (1 - exp(-near * 22)))) * exp(-near * 5) + low.v * exp(-near * 16) * 1.6 : 0;
    return before + after;
  }
  if (kind === 'digital') { const step = Math.floor(s * 24), on = rnd(step, 21) > 0.3 ? 1 : 0, f = 180 * 2 ** Math.floor(rnd(step, 22) * 4); return on * (((s * f) % 1 < 0.5 ? 0.32 : -0.32) + noise * 0.1) * min(1, bell * 1.4); }
  if (kind === 'rise') { const f = 220 * s + (330 / (2 * cut)) * s * s; low.v += 0.12 * (noise - low.v); return (sin(2 * PI * f) * 0.35 + sin(2 * PI * f * 1.5) * 0.2 + low.v * 0.4) * (near < 0 ? (s / cut) ** 2 : exp(-near * 6)); }
  return 0;
}

/** the whole soundtrack, as long as the video, or null when it is silent */
export function buildSound(t: Transition, own: Float32Array[] | null): Float32Array<ArrayBuffer>[] | null {
  const { kind, volume } = t.sound, n = Math.round((t.durationMs / 1000) * RATE);
  if (kind === 'none' || volume === 0 || (kind === 'upload' && !own)) return null;
  const out = [new Float32Array(n), new Float32Array(n)], fade = RATE * 0.03, low = { v: 0, w: 0 }, cut = t.durationMs / 2000;
  for (let i = 0; i < n; i++) {
    const edge = min(1, i / 240, (n - i) / fade), made = kind === 'upload' ? 0 : soundAt(kind, i, i / n, i / RATE, cut, low);
    for (const ch of [0, 1]) out[ch][i] = max(-1, min(1, (kind === 'upload' ? (own![ch] ?? own![0])[i] ?? 0 : made) * volume)) * edge;
  }
  return out;
}

/** the user's file, turned into a short WAV: one simple format to store and to check */
export async function readSound(file: Blob): Promise<{ channels: Float32Array[]; wav: Blob }> {
  const ctx = new OfflineAudioContext(2, 1, RATE);
  const b = await ctx.decodeAudioData(await file.arrayBuffer()).catch(() => { throw new Error('esse arquivo não abre como áudio: use MP3, WAV ou OGG'); });
  const channels = Array.from({ length: min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c).slice(0, MAX_SOUND_SEC * RATE));
  return { channels, wav: new Blob([toWav(channels)], { type: 'audio/wav' }) };
}
export function toWav(channels: Float32Array[]): Uint8Array<ArrayBuffer> {
  const n = channels[0].length, k = channels.length, v = new DataView(new ArrayBuffer(44 + n * k * 2)), put = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF'); v.setUint32(4, 36 + n * k * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * k * 2, true); v.setUint16(32, k * 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, n * k * 2, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) v.setInt16(44 + (i * k + c) * 2, max(-1, min(1, channels[c][i])) * 32767, true);
  return new Uint8Array(v.buffer);
}
