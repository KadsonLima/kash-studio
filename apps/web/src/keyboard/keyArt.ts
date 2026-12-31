import { KEYBOARD_LAYOUTS, KEY_LABELS, type KeyboardArt, type KeyboardConfig, type KeyboardLayout } from '@kash/contracts';
import { NO_ASSET, canvas, encodeSheet, pack, readImages, splitName, text, toPng, zip } from '../lib/pieces.ts';

// The user's own keys. One picture ("tecla") serves every key, with our letter on top; a picture named after a key
// replaces that key whole. Each picture is the full cell of the key, gap included, so glows and shadows fit.
export const CELL = 240;
const MAX_RATIO = 6;
const NAMES: Record<string, string> = { tecla: 'KEY', espaco: 'SPACE', space: 'SPACE', shift: 'SHIFT', ctrl: 'CTRL', control: 'CTRL', alt: 'ALT', tab: 'TAB', esc: 'ESC', cima: 'UP', baixo: 'DOWN', esquerda: 'LEFT', direita: 'RIGHT', 'seta-cima': 'UP', 'seta-baixo': 'DOWN', 'seta-esquerda': 'LEFT', 'seta-direita': 'RIGHT' };
const FILE: Record<string, string> = { SPACE: 'espaco', UP: 'seta-cima', DOWN: 'seta-baixo', LEFT: 'seta-esquerda', RIGHT: 'seta-direita' };
const ALL = new Set(Object.values(KEYBOARD_LAYOUTS).flatMap(l => l.keys.map(k => k[0])));

/** "Espaço apertada.png" -> "SPACE-on"; null when it is not a key */
export function keyPartOf(file: string): string | null {
  const [name, on] = splitName(file), id = Object.hasOwn(NAMES, name) ? NAMES[name] : ALL.has(name.toUpperCase()) ? name.toUpperCase() : null;
  return id && id + (on ? '-on' : '');
}

/** Adds or replaces pictures, keeping the ones already there */
export async function buildKeyArt(files: File[], old: { art: KeyboardArt; url: string } | null): Promise<{ art: KeyboardArt; blob: Blob; ignored: string[]; added: string[] }> {
  const { found, ignored } = await readImages(files, keyPartOf);
  if (!found.size) throw new Error('nenhuma tecla reconhecida: use os nomes de arquivo do modelo, em PNG');
  const add: [string, Piece][] = [];
  for (const [part, { file, img }] of found) {
    if (img.width / img.height > MAX_RATIO || img.height / img.width > 2) throw new Error(`${file.name} tem ${img.width} × ${img.height}: comprido demais para uma tecla`);
    const k = Math.min(1, CELL / img.height);
    add.push([part, { img, from: [0, 0, img.width, img.height], size: [Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k))] }]);
  }
  return { ...await packKeyArt(add, old), ignored, added: add.map(([part]) => part.replace(/-on$/, '')) };
}

interface Piece { img: CanvasImageSource; from: [number, number, number, number]; size: [number, number] }
/** one sheet with the old pieces and the new ones over them */
export async function packKeyArt(add: [part: string, piece: Piece][], old: { art: KeyboardArt; url: string } | null): Promise<{ art: KeyboardArt; blob: Blob }> {
  const pieces = new Map<string, Piece>();
  if (old) {
    const img = new Image(); img.src = old.url; await img.decode();
    for (const [part, at] of Object.entries(old.art.parts)) if (at) { const [x, y, w, h] = at; pieces.set(part, { img, from: [x, y, w, h], size: [w, h] }); }
  }
  for (const [part, piece] of add) pieces.set(part, piece);
  const list = [...pieces], sheetW = 2048, { at, height } = pack(list.map(([, p]) => p.size), sheetW), [sheet, g] = canvas(sheetW, height);
  const parts: Record<string, number[]> = {};
  g.imageSmoothingQuality = 'high';
  list.forEach(([part, { img, from, size: [w, h] }], i) => { g.drawImage(img, ...from, at[i][0], at[i][1], w, h); parts[part] = [at[i][0], at[i][1], w, h]; });
  return { art: { asset: NO_ASSET, sheet: [sheetW, height], parts: parts as KeyboardArt['parts'] }, blob: await encodeSheet(sheet) };
}

const README = `COMO FAZER AS SUAS TECLAS

JEITO FÁCIL: UM DESENHO PARA TODAS
1. Edite tecla.png no Photoshop, Photopea ou outro editor. O fundo é transparente.
2. Se quiser, edite também tecla-apertado.png, que aparece ao apertar.
   Sem ele, a sua tecla clareia sozinha.
3. Em Jamaica Studio > Teclas > Com o seu desenho (Photoshop), envie o arquivo.
A letra entra por cima, na cor que você escolher na página.
Nas teclas largas, só o meio do desenho estica.

UMA POR UMA
Na pasta uma-por-uma, cada tecla tem o seu PNG, já com a letra.
Edite as que quiser e envie só elas. As outras continuam como estão.
O desenho da tecla substitui o tecla.png, e a letra é a que você desenhar.

Mantenha os nomes dos arquivos.
`.replace(/\n/g, '\r\n');

/** the keys of a layout as they look now, ready to be painted over */
export async function keyTemplateZip(layout: KeyboardLayout, c: KeyboardConfig): Promise<Blob> {
  const draw = async (w: number, on: boolean, label = '') => {
    const [el, g] = canvas(CELL * w, CELL), gap = CELL * 0.08, side = CELL - gap * 2;
    g.beginPath(); g.roundRect(gap, gap, CELL * w - gap * 2, side, side * c.radius);
    g.globalAlpha = on ? 1 : c.keyOpacity; g.fillStyle = on ? c.colors.pressed : c.colors.key; g.fill(); g.globalAlpha = 1;
    g.lineWidth = CELL * 0.03; g.strokeStyle = on ? c.colors.pressed : c.colors.border; g.stroke();
    g.fillStyle = on ? c.colors.pressedLabel : c.colors.label; g.font = `700 ${CELL * (label.length > 1 ? 0.24 : 0.36)}px Inter, 'Segoe UI', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, CELL * w / 2, CELL * 0.52);
    return toPng(el);
  };
  const files = [{ name: 'tecla.png', data: await draw(1, false) }, { name: 'tecla-apertado.png', data: await draw(1, true) }, { name: 'LEIA-ME.txt', data: text('\ufeff' + README) }];
  for (const [id, , , w = 1] of KEYBOARD_LAYOUTS[layout].keys) for (const on of [false, true])
    files.push({ name: `uma-por-uma/${FILE[id] ?? id.toLowerCase()}${on ? '-apertado' : ''}.png`, data: await draw(w, on, KEY_LABELS[id] ?? id) });
  return new Blob([zip(files)], { type: 'application/zip' });
}
