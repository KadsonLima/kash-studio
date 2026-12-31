import { z } from 'zod';
import { FONTS } from './design.ts';
import { NO_FX, PressFxSchema } from './pressFx.ts';
import { THEMES, type ThemeId } from './themes.ts';

// The keys widget. An OBS script (apps/web/public/kash-teclas.lua) reads these keys and hands them to the overlay page
// inside OBS, so key presses never reach the server.

type Key = [id: string, x: number, y: number, w?: number];
const row = (y: number, x: number, ids: string) => ids.split(' ').map((id, i): Key => [id, x + i, y]);
export const KEYBOARD_LAYOUTS: Record<'wasd' | 'action' | 'full' | 'arrows', { name: string; description: string; width: number; height: number; keys: Key[] }> = {
  wasd: { name: 'WASD', description: 'Só as teclas de andar.', width: 3, height: 2, keys: [['W', 1, 0], ...row(1, 0, 'A S D')] },
  action: { name: 'Ação', description: 'WASD, Shift, Ctrl, Espaço e as teclas em volta.', width: 5.5, height: 3,
    keys: [['TAB', 0, 0, 1.5], ...row(0, 1.5, 'Q W E R'), ['SHIFT', 0, 1, 1.5], ...row(1, 1.5, 'A S D F'), ['CTRL', 0, 2, 1.5], ['SPACE', 1.5, 2, 4]] },
  full: { name: 'Completo', description: 'A mão esquerda inteira, com números.', width: 6.5, height: 5,
    keys: [['ESC', 0, 0, 1.5], ...row(0, 1.5, '1 2 3 4 5'), ['TAB', 0, 1, 1.5], ...row(1, 1.5, 'Q W E R T'), ['SHIFT', 0, 2, 1.5], ...row(2, 1.5, 'A S D F G'), ['CTRL', 0, 3, 1.5], ...row(3, 1.5, 'Z X C V B'), ['ALT', 0, 4, 1.5], ['SPACE', 1.5, 4, 5]] },
  arrows: { name: 'Setas', description: 'Para quem joga nas setas.', width: 3, height: 2, keys: [['UP', 1, 0], ...row(1, 0, 'LEFT DOWN RIGHT')] },
};
export type KeyboardLayout = keyof typeof KEYBOARD_LAYOUTS;
export const KEY_LABELS: Record<string, string> = { SHIFT: 'Shift', CTRL: 'Ctrl', ALT: 'Alt', TAB: 'Tab', ESC: 'Esc', SPACE: 'Espaço', UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' };

export const KEYBOARD_COLOR_KEYS = ['key', 'border', 'label', 'pressed', 'pressedLabel'] as const;
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'cor hexadecimal');
const px = z.number().int().min(0).max(4096), side = z.number().int().min(1).max(4096);
const keyIds = [...new Set(Object.values(KEYBOARD_LAYOUTS).flatMap(l => l.keys.map(k => k[0])))];
/** the user's own pictures in one sheet: `KEY` serves every key without a picture of its own, `-on` is the pressed one */
export const KeyboardArtSchema = z.object({
  asset: z.uuid(),
  sheet: z.tuple([side, side]),
  parts: z.partialRecord(z.enum(['KEY', ...keyIds].flatMap(k => [k, `${k}-on`])), z.tuple([px, px, side, side])).refine(p => Object.keys(p).length > 0, 'sem imagens'),  // [x, y, w, h] in the sheet
}).strict();
export type KeyboardArt = z.infer<typeof KeyboardArtSchema>;

/** how a key with a picture looks and moves. Everything is drawn live over the plain picture, so it can change without sending it again */
export const PhotoLookSchema = z.object({
  back: hex,                                // behind see-through pictures
  dim: z.number().min(0).max(1),            // light of the picture while released
  gray: z.number().min(0).max(1),           // how much colour it loses while released
  boost: z.number().min(1).max(2),          // light and colour while pressed
  vignette: z.number().min(0).max(1),       // dark edges that blend the picture into the key
  glow: z.number().min(0).max(1),
  zoom: z.number().min(0).max(0.4),         // the picture grows inside the pressed key
  sink: z.number().min(0).max(1),           // the pressed key goes down and shrinks
  speed: z.number().int().min(0).max(600),  // ms
  border: z.number().min(0).max(6), borderColor: hex, borderOn: hex,
  letter: z.enum(['corner', 'center', 'none']), letterSize: z.number().min(0.3).max(2), letterColor: hex, letterOn: hex,
  letterFont: z.enum(FONTS).default('Inter'),
  letterCut: z.number().min(0).max(1).default(0),  // the letter in displaced slices, like a broken image
}).strict();
export type PhotoLook = z.infer<typeof PhotoLookSchema>;
export const PHOTO_LOOKS: Record<'glow' | 'soft' | 'neon' | 'clean', { name: string; look: PhotoLook }> = {
  glow: { name: 'Olhar aceso', look: { back: '#0A0A0E', dim: 0.4, gray: 0.35, boost: 1.2, vignette: 0.85, glow: 0.7, zoom: 0.06, sink: 0.3, speed: 160, border: 2, borderColor: '#2A2A33', borderOn: '#FFFFFF', letter: 'corner', letterSize: 1, letterColor: '#9A9AA5', letterOn: '#FFFFFF', letterFont: 'Inter', letterCut: 0 } },
  soft: { name: 'Suave', look: { back: '#15171C', dim: 0.65, gray: 0, boost: 1.05, vignette: 0.35, glow: 0.3, zoom: 0.04, sink: 0.2, speed: 260, border: 1.5, borderColor: '#4A4D57', borderOn: '#FFFFFF', letter: 'corner', letterSize: 1, letterColor: '#FFFFFF', letterOn: '#FFFFFF', letterFont: 'Inter', letterCut: 0 } },
  neon: { name: 'Neon forte', look: { back: '#050508', dim: 0.2, gray: 1, boost: 1.45, vignette: 0.6, glow: 1, zoom: 0.14, sink: 0.6, speed: 90, border: 3, borderColor: '#33333D', borderOn: '#FFFFFF', letter: 'center', letterSize: 1.2, letterColor: '#C8C8D0', letterOn: '#FFFFFF', letterFont: 'Inter', letterCut: 0 } },
  clean: { name: 'Limpo', look: { back: '#15171C', dim: 0.55, gray: 0, boost: 1, vignette: 0, glow: 0, zoom: 0, sink: 0.35, speed: 80, border: 0, borderColor: '#FFFFFF', borderOn: '#FFFFFF', letter: 'none', letterSize: 1, letterColor: '#FFFFFF', letterOn: '#FFFFFF', letterFont: 'Inter', letterCut: 0 } },
};
/** a letter moved by hand. `x` and `y`: its middle, as a share of the key; `size` multiplies `letterSize`; `angle` in degrees */
export const KeyLetterSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), size: z.number().min(0.3).max(4), angle: z.number().int().min(-90).max(90) }).strict();
export type KeyLetter = z.infer<typeof KeyLetterSchema>;
export const KeyPhotosSchema = z.object({
  look: PhotoLookSchema,
  keys: z.partialRecord(z.enum(keyIds), z.object({ color: hex, letter: KeyLetterSchema.optional() }).strict()),  // keys of `art` that are plain pictures, and the light of each
}).strict();
export type KeyPhotos = z.infer<typeof KeyPhotosSchema>;

export const KeyboardConfigSchema = z.object({
  skin: z.enum(['drawn', 'upload']).default('drawn'),
  art: KeyboardArtSchema.nullable().default(null),  // kept while the drawn keys are in use
  photos: KeyPhotosSchema.nullable().default(null),
  layout: z.enum(Object.keys(KEYBOARD_LAYOUTS) as [KeyboardLayout, ...KeyboardLayout[]]),
  mouse: z.boolean(),
  colors: z.object({ key: hex, border: hex, label: hex, pressed: hex, pressedLabel: hex }).strict(),
  keyOpacity: z.number().min(0).max(1),   // only the background of a released key
  radius: z.number().min(0).max(0.5),     // share of the key's height
  glow: z.boolean(),
  fx: PressFxSchema.default(NO_FX),
  hideAfterSec: z.number().int().min(0).max(600),  // 0 = always visible
}).strict().refine(c => c.skin !== 'upload' || !!c.art, { path: ['art'], message: 'envie o desenho das teclas' });
export type KeyboardConfig = z.infer<typeof KeyboardConfigSchema>;

export const KEYBOARD_DARK: KeyboardConfig['colors'] = { key: '#25282E', border: '#25282E', label: '#FFFFFF', pressed: '#F4F4F5', pressedLabel: '#16181C' };
export function keyboardColors(theme: ThemeId): KeyboardConfig['colors'] {
  const p = THEMES[theme].palette;
  return { key: p.surface, border: p.dim, label: p.text, pressed: p.accent, pressedLabel: p.bg };
}
export const DEFAULT_KEYBOARD: KeyboardConfig = { skin: 'drawn', art: null, photos: null, layout: 'wasd', mouse: false, colors: KEYBOARD_DARK, keyOpacity: 0.85, radius: 0.18, glow: false, fx: NO_FX, hideAfterSec: 0 };

/** size of one key with its gap, in pixels of the recommended OBS source */
export const KEY_UNIT = 100;
export const MOUSE_WIDTH = 1.9;  // in keys, with the space before it
/** the pictures in use, if any */
export const activePhotos = (c: Pick<KeyboardConfig, 'skin' | 'photos'>): KeyPhotos | null => (c.skin === 'upload' && c.photos && Object.keys(c.photos.keys).length ? c.photos : null);
type Room = Pick<KeyboardConfig, 'fx' | 'skin' | 'photos'>;
/** free space around the keys, so an effect or a light on an outer key is not cut by the edge of the OBS source */
export const keyboardMargin = (c: Room) => (c.fx.effect !== 'none' || activePhotos(c)?.look.glow ? 40 : 0);
export function keyboardCanvas(c: Room & Pick<KeyboardConfig, 'layout' | 'mouse'>): { width: number; height: number } {
  const l = KEYBOARD_LAYOUTS[c.layout], m = keyboardMargin(c) * 2;
  return { width: Math.round((l.width + (c.mouse ? MOUSE_WIDTH : 0)) * KEY_UNIT) + m, height: l.height * KEY_UNIT + m };
}
