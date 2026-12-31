import { z } from 'zod';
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

export const KeyboardConfigSchema = z.object({
  skin: z.enum(['drawn', 'upload']).default('drawn'),
  art: KeyboardArtSchema.nullable().default(null),  // kept while the drawn keys are in use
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
export const DEFAULT_KEYBOARD: KeyboardConfig = { skin: 'drawn', art: null, layout: 'wasd', mouse: false, colors: KEYBOARD_DARK, keyOpacity: 0.85, radius: 0.18, glow: false, fx: NO_FX, hideAfterSec: 0 };

/** size of one key with its gap, in pixels of the recommended OBS source */
export const KEY_UNIT = 100;
export const MOUSE_WIDTH = 1.9;  // in keys, with the space before it
/** free space around the keys, so an effect on an outer key is not cut by the edge of the OBS source */
export const keyboardMargin = (c: Pick<KeyboardConfig, 'fx'>) => (c.fx.effect === 'none' ? 0 : 40);
export function keyboardCanvas(c: Pick<KeyboardConfig, 'layout' | 'mouse' | 'fx'>): { width: number; height: number } {
  const l = KEYBOARD_LAYOUTS[c.layout], m = keyboardMargin(c) * 2;
  return { width: Math.round((l.width + (c.mouse ? MOUSE_WIDTH : 0)) * KEY_UNIT) + m, height: l.height * KEY_UNIT + m };
}
