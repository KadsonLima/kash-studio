import { KEYBOARD_LAYOUTS, type KeyPhotos, type KeyboardArt, type KeyboardConfig, type KeyboardLayout } from '@kash/contracts';
import { canvas } from '../lib/pieces.ts';
import { CELL, keyPartOf, packKeyArt } from './keyArt.ts';

// Any picture on any key, framed on the page. Only the framed picture goes into the key art; light, movement, border
// and letter come from `photos` in the config and are drawn live by PhotoKey.
const GAP = CELL * 0.08, MAX_SOURCE = 2048;
export const MAX_ZOOM = 4;

/** `x` and `y` say which part shows when the picture is larger than the key: 0 = left/top, 1 = right/bottom */
export interface KeyPicture { img: HTMLCanvasElement; zoom: number; x: number; y: number; color: string }

/** in keys. The space bar is not the same in every layout; a key this layout does not show keeps its largest size */
export const keyWidth = (layout: KeyboardLayout, id: string): number => {
  const here = KEYBOARD_LAYOUTS[layout].keys.find(k => k[0] === id);
  return here ? here[3] ?? 1 : Math.max(1, ...Object.values(KEYBOARD_LAYOUTS).flatMap(l => l.keys.filter(k => k[0] === id).map(k => k[3] ?? 1)));
};
/** the visible size of a key inside its cell */
export const faceOf = (w: number): [number, number] => [CELL * w - GAP * 2, CELL - GAP * 2];

/** the piece of the picture that fills a w × h key without distortion */
export function crop(img: { width: number; height: number }, [w, h]: [number, number], p: Pick<KeyPicture, 'zoom' | 'x' | 'y'>): [x: number, y: number, w: number, h: number] {
  const k = Math.max(w / img.width, h / img.height) * p.zoom, sw = w / k, sh = h / k;
  return [(img.width - sw) * p.x, (img.height - sh) * p.y, sw, sh];
}

/** which file goes on which key: a file named after a key goes there, the others fill the free keys from `from` on */
export function assignFiles<F extends { name: string }>(files: F[], order: string[], taken: ReadonlySet<string>, from?: string): Map<string, F> {
  const out = new Map<string, F>(), rest: F[] = [];
  if (files.length === 1 && from) return new Map([[from, files[0]]]);
  for (const f of files) { const id = keyPartOf(f.name); if (id && order.includes(id) && !out.has(id)) out.set(id, f); else rest.push(f); }
  const start = Math.max(0, from ? order.indexOf(from) : 0), turn = [...order.slice(start), ...order.slice(0, start)];
  const free = turn.filter(id => !out.has(id) && (id === from || !taken.has(id)));
  rest.slice(0, free.length).forEach((f, i) => out.set(free[i], f));
  return out;
}

/** the most vivid colour of the picture, for the light around the pressed key */
export function vividColor(px: ArrayLike<number>): string | null {
  let r = 0, g = 0, b = 0, sum = 0;
  for (let i = 0; i < px.length; i += 4) {
    const max = Math.max(px[i], px[i + 1], px[i + 2]), sat = max ? (max - Math.min(px[i], px[i + 1], px[i + 2])) / max : 0, w = (sat * max * px[i + 3]) ** 3;
    r += px[i] * w; g += px[i + 1] * w; b += px[i + 2] * w; sum += w;
  }
  if (!sum) return null;
  const top = Math.max(r, g, b);  // at full strength, or a dark picture would give a light nobody sees
  return `#${[r, g, b].map(v => Math.round((v / top) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

export async function readPicture(file: File, fallback: string): Promise<KeyPicture> {
  const src = await createImageBitmap(file).catch(() => { throw new Error(`${file.name} não abre como imagem: use PNG, JPG ou WebP`); });
  const k = Math.min(1, MAX_SOURCE / Math.max(src.width, src.height)), [img, g] = canvas(Math.max(1, Math.round(src.width * k)), Math.max(1, Math.round(src.height * k)));
  g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, img.width, img.height); src.close();
  const [, s] = canvas(32, 32); s.drawImage(img, 0, 0, 32, 32);
  return { img, zoom: 1, x: 0.5, y: 0.5, color: vividColor(s.getImageData(0, 0, 32, 32).data) ?? fallback };
}

/** the part of the picture that shows on the key */
export function drawFace(w: number, p: KeyPicture): HTMLCanvasElement {
  const [fw, fh] = faceOf(w).map(Math.round), [el, g] = canvas(fw, fh);
  g.imageSmoothingQuality = 'high'; g.drawImage(p.img, ...crop(p.img, [fw, fh], p), 0, 0, fw, fh);
  return el;
}

/** puts the pictures on their keys, at the size they have in `layout`; the other keys of `old` stay as they are */
export async function buildPictureKeys(pics: ReadonlyMap<string, KeyPicture>, layout: KeyboardLayout, old: { art: KeyboardArt; url: string } | null): Promise<{ art: KeyboardArt; blob: Blob }> {
  // a picture has no pressed version: the live look does that
  const kept = old && { ...old, art: { ...old.art, parts: Object.fromEntries(Object.entries(old.art.parts).filter(([part]) => !pics.has(part.replace(/-on$/, '')))) } };
  return packKeyArt([...pics].map(([id, p]) => { const img = drawFace(keyWidth(layout, id), p); return [id, { img, from: [0, 0, img.width, img.height], size: [img.width, img.height] }]; }), kept);
}

/** the config without what is on one key; without its last picture it goes back to the simple keys */
export function withoutKey(c: KeyboardConfig, id: string): Pick<KeyboardConfig, 'skin' | 'art' | 'photos'> {
  return withoutPhotos({ ...c, art: c.art && { ...c.art, parts: Object.fromEntries(Object.entries(c.art.parts).filter(([part]) => part !== id && part !== `${id}-on`)) } }, [id]);
}
/** these keys stop being plain pictures (their art changed or is gone) */
export function withoutPhotos(c: KeyboardConfig, ids: string[]): Pick<KeyboardConfig, 'skin' | 'art' | 'photos'> {
  const photos = c.photos && { ...c.photos, keys: Object.fromEntries(Object.entries(c.photos.keys).filter(([id]) => !ids.includes(id))) as KeyPhotos['keys'] };
  if (!c.art || !Object.keys(c.art.parts).length) return { skin: 'drawn', art: null, photos: null };
  return { skin: c.skin, art: c.art, photos: photos && Object.keys(photos.keys).length ? photos : null };
}
