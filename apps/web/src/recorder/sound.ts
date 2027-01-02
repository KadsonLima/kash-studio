import { RATE, toWav } from '../transition/sound.ts';

export const MAX_LINE_SEC = 15;

/** one voice line ready to play: silence cut from both ends, and the level of every line alike */
export function cleanLine(x: Float32Array, rate = RATE): Float32Array | null {
  const win = Math.round(rate * 0.02), loud: number[] = [];
  for (let i = 0; i + win <= x.length; i += win) { let s = 0; for (let j = i; j < i + win; j++) s += x[j] ** 2; loud.push(Math.sqrt(s / win)); }
  const top = Math.max(0, ...loud);
  if (top < 0.004) return null;  // nothing was said
  const gate = Math.max(0.003, top * 0.06), from = loud.findIndex(l => l > gate), to = loud.findLastIndex(l => l > gate), pad = Math.round(rate * 0.08);
  const out = x.slice(Math.max(0, from * win - pad), Math.min(x.length, (to + 1) * win + pad * 2));
  const spoken = loud.filter(l => l > gate), rms = Math.sqrt(spoken.reduce((a, l) => a + l * l, 0) / spoken.length);
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(0.13 / rms, 0.95 / peak, 12), fade = Math.round(rate * 0.01);
  for (let i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, i / fade, (out.length - 1 - i) / fade);
  return out;
}

/** what the microphone recorded, as the one-channel WAV the site stores */
export async function lineToWav(rec: Blob): Promise<Blob> {
  const b = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await rec.arrayBuffer()).catch(() => { throw new Error('a gravação não abriu, tente de novo'); });
  const mono = new Float32Array(Math.min(b.length, MAX_LINE_SEC * RATE));
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < mono.length; i++) mono[i] += d[i] / b.numberOfChannels; }
  const clean = cleanLine(mono);
  if (!clean) throw new Error('não ouvi nada. Confira o microfone e grave de novo');
  return new Blob([toWav([clean])], { type: 'audio/wav' });
}
