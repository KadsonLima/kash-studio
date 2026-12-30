import { CONTROLLER_PARTS, CONTROLLER_SKINS, CONTROLLER_SKIN_IDS, type ControllerArt, type ControllerSkin } from '@kash/contracts';
import { kitOf, skinUrl } from './SkinView.tsx';

// The user's own controller: every PNG has the size of base.png, so a piece appears where it was left in the image
// editor. Here the pieces are trimmed and packed into one picture, which is what gets uploaded.
const PRESSED = '-apertado';
const PS_NAMES = ['cruz', 'bola', 'quadrado', 'triangulo', 'l1', 'r1', 'l2', 'r2', 'share', 'options', 'l3', 'r3', 'cima', 'baixo', 'esquerda', 'direita', 'ps', 'touchpad'];
const MAX_ART = 1600, MAX_SHEET = 4096, MAX_BYTES = 7.5 * 1024 * 1024;
export const NO_ASSET = '00000000-0000-0000-0000-000000000000';  // art not uploaded yet

/** "Triângulo_Apertado (1).png" -> "y-apertado"; null when it is not one of the pieces */
export function partOf(file: string): string | null {
  const n = file.replace(/\.\w+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s*\(\d+\)$/, '').trim().replace(/[\s_-]+/g, '-');
  if (n === 'base') return n;
  const on = n.endsWith(PRESSED), name = on ? n.slice(0, -PRESSED.length) : n;
  const i = Math.max((CONTROLLER_PARTS as readonly string[]).indexOf(name), PS_NAMES.indexOf(name));
  return i < 0 ? null : CONTROLLER_PARTS[i] + (on ? PRESSED : '');
}

/** the ready-made controller a body of this shape came from; null for a shape of the user's own, where our buttons would land in the wrong place */
export function templateOf(width: number, height: number, chosen: ControllerSkin): ControllerSkin | null {
  const fits = (s: ControllerSkin) => Math.abs(width / height / (CONTROLLER_SKINS[s].width / CONTROLLER_SKINS[s].height) - 1) < 0.005;
  return fits(chosen) ? chosen : CONTROLLER_SKIN_IDS.find(fits) ?? null;
}

/** the part of an RGBA picture that is not fully transparent */
export function opaqueBox(data: Uint8ClampedArray, w: number, h: number): [x: number, y: number, w: number, h: number] | null {
  let l = w, t = h, r = -1, b = -1;
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (data[i]) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; b = y; }
  return r < 0 ? null : [l, t, r - l + 1, b - t + 1];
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

const canvas = (w: number, h: number) => { const el = document.createElement('canvas'); el.width = w; el.height = h; return [el, el.getContext('2d', { willReadFrequently: true })!] as const; };
const load = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
const toBlob = (c: HTMLCanvasElement, type: string) => new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('não deu para gerar a imagem'))), type, 0.95));

/**
 * Adds or replaces pieces. An empty PNG removes that piece; a new base.png of another shape starts over.
 * New art gets the standard picture for every piece that was not sent; `complete` does the same for existing art.
 */
export async function buildArt(files: File[], old: { art: ControllerArt; url: string } | null, chosen: ControllerSkin, complete = false): Promise<{ art: ControllerArt; blob: Blob; ignored: string[]; filled: number }> {
  const ignored: string[] = [], found = new Map<string, { file: File; img: ImageBitmap }>();
  for (const file of files) {
    if (file.name.endsWith('.txt')) continue;  // the notes that come with the template
    const part = partOf(file.name);
    if (!part || !/^image\/(png|webp)$/.test(file.type)) { ignored.push(file.name); continue; }
    found.set(part, { file, img: await createImageBitmap(file).catch(() => { throw new Error(`${file.name} não abre como imagem`); }) });
  }
  if (!found.size && !complete) throw new Error('nenhuma peça reconhecida: use os nomes de arquivo do modelo, em PNG');
  const base = found.get('base')?.img;
  if (!base && !old) throw new Error('falta o base.png, o corpo do controle');
  const k = base ? Math.min(1, MAX_ART / Math.max(base.width, base.height)) : 1;
  const width = base ? Math.round(base.width * k) : old!.art.width, height = base ? Math.round(base.height * k) : old!.art.height;
  if (width < 100 || height < 100) throw new Error('o base.png é pequeno demais: use pelo menos 100 × 100');

  const pieces = new Map<string, { img: CanvasImageSource; from: [number, number]; box: [number, number, number, number] }>();
  if (old && old.art.width === width && old.art.height === height) {
    const img = await load(old.url);
    for (const [part, [sx, sy, w, h, x, y]] of Object.entries(old.art.parts)) pieces.set(part, { img, from: [sx, sy], box: [x, y, w, h] });
  }
  let filled = 0;
  const skin = complete || (base && ![...pieces.keys()].some(p => p !== 'base')) ? templateOf(base?.width ?? width, base?.height ?? height, chosen) : null;
  if (skin) for (const { name, data } of await templateFiles(skin, n => { const p = partOf(n)!; return p !== 'base' && !found.has(p) && !pieces.has(p); })) {
    const file = new File([data], name, { type: 'image/png' });
    found.set(partOf(name)!, { file, img: await createImageBitmap(file) }); filled++;
  }
  for (const [part, { file, img }] of found) {
    if (Math.abs(img.width / img.height - width / height) > 0.01) throw new Error(`${file.name} tem ${img.width} × ${img.height}: todas as peças precisam ter o mesmo tamanho do base.png`);
    const [el, g] = canvas(width, height);
    g.drawImage(img, 0, 0, width, height);
    const box = opaqueBox(g.getImageData(0, 0, width, height).data, width, height);
    if (!box) { if (part === 'base') throw new Error('o base.png está vazio'); pieces.delete(part); continue; }
    if (part !== 'base' && box[2] > width * 0.95 && box[3] > height * 0.95) throw new Error(`${file.name} está sem fundo transparente`);
    const [cut, c] = canvas(box[2], box[3]);  // keep only the trimmed piece: 37 full-size canvases would not fit on small PCs
    c.drawImage(el, -box[0], -box[1]);
    pieces.set(part, { img: cut, from: [0, 0], box });
  }

  const list = [...pieces], sheetW = Math.max(2048, width), { at, height: sheetH } = pack(list.map(([, p]) => [p.box[2], p.box[3]]), sheetW);
  if (sheetH > MAX_SHEET) throw new Error('as peças são grandes demais juntas: deixe só o botão em cada arquivo, com o resto transparente');
  const [sheet, g] = canvas(sheetW, sheetH), parts: Record<string, number[]> = {};
  list.forEach(([part, { img, from, box: [x, y, w, h] }], i) => { g.drawImage(img, from[0], from[1], w, h, at[i][0], at[i][1], w, h); parts[part] = [at[i][0], at[i][1], w, h, x, y]; });
  let blob = await toBlob(sheet, 'image/png');
  if (blob.size > MAX_BYTES) blob = await toBlob(sheet, 'image/webp');
  if (blob.size > MAX_BYTES) throw new Error('a arte ficou pesada demais: use um base.png menor');
  return { art: { asset: NO_ASSET, sheet: [sheetW, sheetH], width, height, parts: parts as ControllerArt['parts'] }, blob, ignored, filled };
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

const README = (w: number, h: number) => `COMO FAZER O SEU CONTROLE

1. Edite os PNG no Photoshop, Photopea ou outro editor.
2. Mantenha o tamanho de todos (${w} x ${h}) e o fundo transparente.
   A peça aparece na live no lugar em que você deixar.
3. Mantenha os nomes dos arquivos.
4. Em Kash Studio > Controle > Com a sua arte, envie os PNG de uma vez.

base.png               o corpo do controle, sempre visível
nome.png               a peça solta (opcional)
nome-apertado.png      a peça apertada
gatilhos               enchem de baixo para cima conforme você aperta
analógicos             se mexem sozinhos, deixe a peça no centro

Só mudou algumas peças? Envie só elas: o resto vem do modelo padrão.
Quer mudar só uma peça depois? Envie só ela.
Quer tirar uma peça? Envie o PNG dela vazio.
Quer outro tamanho? Mude todos os arquivos para o mesmo tamanho.

Desenho original: https://github.com/e7d/gamepad-viewer (licença MIT, veja LICENCA.txt)
`.replace(/\n/g, '\r\n');

/** the pieces of a ready-made controller, each on a transparent picture of the full size */
export async function templateFiles(skin: ControllerSkin, wanted: (name: string) => boolean = () => true): Promise<{ name: string; data: Uint8Array<ArrayBuffer> }[]> {
  const { width, height } = CONTROLLER_SKINS[skin], { dir, pieces, picture, from } = kitOf(skin), k = dir === 'dualsense' ? 1 : 2;  // the others are vectors
  const names: readonly string[] = dir === 'xbox-one' ? CONTROLLER_PARTS : PS_NAMES, files: { name: string; data: Uint8Array<ArrayBuffer> }[] = [];
  const add = async (name: string, draw: (g: CanvasRenderingContext2D) => void) => {
    if (!wanted(name)) return;
    const [el, g] = canvas(width * k, height * k);
    g.scale(k, k); g.translate(-from[0], -from[1]); draw(g);
    files.push({ name: `${name}.png`, data: new Uint8Array(await (await toBlob(el, 'image/png')).arrayBuffer()) });
  };
  const base = await load(skinUrl(skin));
  await add('base', g => g.drawImage(base, 0, 0, picture[0], picture[1]));
  for (const p of pieces) {
    const img = await load(skinUrl(skin, p.sheet[0]));
    for (const [at, end] of [[p.off, ''], [p.on, PRESSED]] as const) if (at) await add(names[p.button] + end, g => {
      if (p.mirror) { g.translate(2 * p.x + p.w, 0); g.scale(-1, 1); }
      g.beginPath(); g.rect(p.x, p.y, p.w, p.h); g.clip();
      g.drawImage(img, p.x - at[0], p.y - at[1], p.sheet[1], p.sheet[2]);
    });
  }
  return files;
}

export async function templateZip(skin: ControllerSkin): Promise<Blob> {
  const { default: licence } = await import('./skins/LICENSE?raw'), text = (s: string) => new TextEncoder().encode(s);
  const { width, height } = CONTROLLER_SKINS[skin], k = skin.startsWith('dualsense') ? 1 : 2;
  return new Blob([zip([...(await templateFiles(skin)), { name: 'LEIA-ME.txt', data: text('\ufeff' + README(width * k, height * k)) }, { name: 'LICENCA.txt', data: text(licence) }])], { type: 'application/zip' });
}
