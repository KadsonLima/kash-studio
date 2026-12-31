// Just enough WebM for a stinger: one VP9 track whose transparency travels beside each frame (BlockAdditional), plus Opus.
type Bytes = Uint8Array;
export interface Packet { ms: number; key: boolean; data: Bytes; alpha?: Bytes }
export interface Movie { width: number; height: number; fps: number; durationMs: number; video: Packet[]; audio: { packets: Packet[]; head: Bytes; delayNs: number } | null }

const join = (parts: Bytes[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const uint = (n: number) => { const b: number[] = []; do { b.unshift(n % 256); n = Math.floor(n / 256); } while (n); return new Uint8Array(b); };
const size = (n: number) => { let len = 1; while (n >= 2 ** (7 * len) - 1) len++; const b = new Uint8Array(len); for (let i = len - 1, x = n; i >= 0; i--) { b[i] = x % 256; x = Math.floor(x / 256); } b[0] |= 1 << (8 - len); return b; };
const el = (id: number, ...body: (Bytes | number | string)[]) => { const data = join(body.map(b => (typeof b === 'number' ? uint(b) : typeof b === 'string' ? new TextEncoder().encode(b) : b))); return join([uint(id), size(data.length), data]); };
const float = (n: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, n); return b; };
const int16 = (n: number) => { const b = new Uint8Array(2); new DataView(b.buffer).setInt16(0, n); return b; };

export const opusHead = (channels: number, preSkip = 312) => { const b = new Uint8Array(19), v = new DataView(b.buffer); b.set(new TextEncoder().encode('OpusHead')); b[8] = 1; b[9] = channels; v.setUint16(10, preSkip, true); v.setUint32(12, 48_000, true); return b; };

export function writeWebm({ width, height, fps, durationMs, video, audio }: Movie): Uint8Array<ArrayBuffer> {
  const colour = el(0x55b0, el(0x55b1, 1), el(0x55ba, 1), el(0x55bb, 1), el(0x55b9, 1));  // BT.709, limited range
  const tracks = [el(0xae, el(0xd7, 1), el(0x73c5, 1), el(0x9c, 0), el(0x83, 1), el(0x86, 'V_VP9'), el(0x55ee, 1), el(0x23e383, Math.round(1e9 / fps)), el(0xe0, el(0xb0, width), el(0xba, height), el(0x53c0, 1), colour))];
  if (audio) tracks.push(el(0xae, el(0xd7, 2), el(0x73c5, 2), el(0x9c, 0), el(0x83, 2), el(0x86, 'A_OPUS'), el(0x63a2, audio.head), el(0x56aa, audio.delayNs), el(0x56bb, 80_000_000), el(0xe1, el(0xb5, float(48_000)), el(0x9f, audio.head[9]))));

  const all = [...video.map(p => ({ p, track: 1 })), ...(audio?.packets ?? []).map(p => ({ p, track: 2 }))].sort((a, b) => a.p.ms - b.p.ms || a.track - b.track);
  const clusters: { at: number; blocks: Bytes[] }[] = [];
  let last = 0;
  for (const { p, track } of all) {
    const ms = Math.round(p.ms);
    if (!clusters.length || (track === 1 && p.key)) clusters.push({ at: ms, blocks: [] });
    const c = clusters[clusters.length - 1], head = join([new Uint8Array([0x80 | track]), int16(ms - c.at)]);
    if (track === 2) c.blocks.push(el(0xa3, head, new Uint8Array([0x80]), p.data));
    else {
      c.blocks.push(el(0xa0, el(0xa1, head, new Uint8Array([0]), p.data), ...(p.alpha ? [el(0x75a1, el(0xa6, el(0xee, 1), el(0xa5, p.alpha)))] : []), ...(p.key ? [] : [el(0xfb, int16(last - ms))])));
      last = ms;
    }
  }
  const info = el(0x1549a966, el(0x2ad7b1, 1_000_000), el(0x4489, float(durationMs)), el(0x4d80, 'Jamaica Studio'), el(0x5741, 'Jamaica Studio'));
  const track = el(0x1654ae6b, ...tracks), body = clusters.map(c => el(0x1f43b675, el(0xe7, c.at), ...c.blocks));
  // index of the key frames, so players can jump and loop; its own size depends on nothing before it
  let at = info.length + track.length;
  const cues = el(0x1c53bb6b, ...body.map((b, i) => { const cue = el(0xbb, el(0xb3, clusters[i].at), el(0xb7, el(0xf7, 1), el(0xf1, at))); at += b.length; return cue; }));
  return join([el(0x1a45dfa3, el(0x4286, 1), el(0x42f7, 1), el(0x42f2, 4), el(0x42f3, 8), el(0x4282, 'webm'), el(0x4287, 4), el(0x4285, 2)), el(0x18538067, info, track, ...body, cues)]);
}
