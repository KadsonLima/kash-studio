import { api } from './api.ts';

// Pictures the user sends for a widget: read by file name, packed into one sheet, and offered back as a ZIP to edit.
export const NO_ASSET = '00000000-0000-0000-0000-000000000000';  // not uploaded yet
const MAX_SHEET = 4096, MAX_BYTES = 7.5 * 1024 * 1024;

/** "Triângulo_Apertado (1).png" -> ["triangulo", true] */
export function splitName(file: string): [name: string, pressed: boolean] {
  const n = file.replace(/\.\w+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s*\(\d+\)$/, '').trim().replace(/[\s_-]+/g, '-');
  const on = /-apertad[oa]$/.test(n);
  return [on ? n.replace(/-\w+$/, '') : n, on];
}

/** opens the PNG/WebP files whose name `partOf` knows; the notes that come with a template are skipped */
export async function readImages(files: File[], partOf: (file: string) => string | null): Promise<{ found: Map<string, { file: File; img: ImageBitmap }>; ignored: string[] }> {
  const ignored: string[] = [], found = new Map<string, { file: File; img: ImageBitmap }>();
  for (const file of files) {
    if (file.name.endsWith('.txt')) continue;
    const part = partOf(file.name);
    if (!part || !/^image\/(png|webp)$/.test(file.type)) { ignored.push(file.name); continue; }
    found.set(part, { file, img: await createImageBitmap(file).catch(() => { throw new Error(`${file.name} não abre como imagem`); }) });
  }
  return { found, ignored };
}

/** rows of pieces, tallest first, with a gap so neighbours never bleed into each other */
export function pack(sizes: [w: number, h: number][], width: number): { at: [number, number][]; height: number } {
  const at: [number, number][] = [], gap = 24;  // wide: a small preview blends pixels that are far apart
  let x = 0, y = 0, row = 0;
  for (const i of sizes.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1])) {
    const [w, h] = sizes[i];
    if (x && x + w > width) { x = 0; y += row + gap; row = 0; }
    at[i] = [x, y]; x += w + gap; row = Math.max(row, h);
  }
  return { at, height: y + row };
}

export const canvas = (w: number, h: number) => { const el = document.createElement('canvas'); el.width = w; el.height = h; return [el, el.getContext('2d', { willReadFrequently: true })!] as const; };
export const load = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
const toBlob = (c: HTMLCanvasElement, type: string) => new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('não deu para gerar a imagem'))), type, 0.95));

export const toPng = async (c: HTMLCanvasElement) => new Uint8Array(await (await toBlob(c, 'image/png')).arrayBuffer());
export const text = (s: string) => new TextEncoder().encode(s);

export async function encodeSheet(sheet: HTMLCanvasElement): Promise<Blob> {
  if (sheet.height > MAX_SHEET) throw new Error('as imagens são grandes demais juntas: deixe só a peça em cada arquivo, com o resto transparente');
  let blob = await toBlob(sheet, 'image/png');
  if (blob.size > MAX_BYTES) blob = await toBlob(sheet, 'image/webp');
  if (blob.size > MAX_BYTES) throw new Error('a arte ficou pesada demais: use imagens menores');
  return blob;
}

/** stores the sheet and returns its id */
export async function uploadSheet(blob: Blob, name: string, category: 'controle' | 'teclas'): Promise<string> {
  const fd = new FormData();
  fd.append('name', name); fd.append('category', category); fd.append('file', blob, category);
  return (await api<{ id: string }>('/api/assets', { form: fd })).id;
}

export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (d: Uint8Array) => { let c = 0xffffffff; for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** plain ZIP without compression: PNGs are already compressed */
export function zip(files: { name: string; data: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const out: Uint8Array[] = [], index: Uint8Array[] = [];
  let offset = 0, indexSize = 0;
  const record = (sig: number, size: number, fields: [at: number, bytes: 2 | 4, value: number][], name = new Uint8Array()) => {
    const b = new Uint8Array(size + name.length), v = new DataView(b.buffer);
    v.setUint32(0, sig, true);
    for (const [at, n, x] of fields) n === 2 ? v.setUint16(at, x, true) : v.setUint32(at, x, true);
    b.set(name, size);
    return b;
  };
  for (const { name, data } of files) {
    const n = new TextEncoder().encode(name), crc = crc32(data), len = data.length, day = 0x21;  // 1 Jan 1980
    const head = record(0x04034b50, 30, [[4, 2, 20], [6, 2, 0x800], [12, 2, day], [14, 4, crc], [18, 4, len], [22, 4, len], [26, 2, n.length]], n);
    const entry = record(0x02014b50, 46, [[4, 2, 20], [6, 2, 20], [8, 2, 0x800], [14, 2, day], [16, 4, crc], [20, 4, len], [24, 4, len], [28, 2, n.length], [42, 4, offset]], n);
    out.push(head, data); index.push(entry); offset += head.length + len; indexSize += entry.length;
  }
  const all = [...out, ...index, record(0x06054b50, 22, [[8, 2, files.length], [10, 2, files.length], [12, 4, indexSize], [16, 4, offset]])];
  const zipped = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let at = 0;
  for (const b of all) { zipped.set(b, at); at += b.length; }
  return zipped;
}
