import { z } from 'zod';
import { THEMES, type ThemeId } from './themes.ts';

// The controller widget: the overlay page reads the gamepad inside OBS, so button presses never reach the server.

export const CONTROLLER_MODELS = {
  xbox: { name: 'Xbox', description: 'A, B, X, Y e analógicos desencontrados.' },
  playstation: { name: 'PlayStation', description: 'Símbolos, touchpad e analógicos lado a lado.' },
  switch: { name: 'Switch Pro', description: 'Letras na ordem da Nintendo.' },
} as const;
export type ControllerModel = keyof typeof CONTROLLER_MODELS;

export const CONTROLLER_STYLES = {
  solid: { name: 'Cheio', description: 'Controle inteiro, com fundo.' },
  outline: { name: 'Contorno', description: 'Só as linhas, sem fundo.' },
  minimal: { name: 'Só botões', description: 'Sem o corpo do controle.' },
} as const;
export type ControllerStyle = keyof typeof CONTROLLER_STYLES;

/** ready-made realistic pictures with fixed colours; `custom` is our own drawing above */
export const CONTROLLER_SKINS = {
  'xbox-black': { name: 'Xbox One preto', width: 750, height: 630 },
  'xbox-white': { name: 'Xbox One branco', width: 750, height: 630 },
  'ds4-black': { name: 'DualShock 4 preto', width: 806, height: 599 },
  'ds4-white': { name: 'DualShock 4 branco', width: 806, height: 599 },
  'ds4-red': { name: 'DualShock 4 vermelho', width: 806, height: 599 },
  'ds4-blue': { name: 'DualShock 4 azul', width: 806, height: 599 },
  'dualsense-black': { name: 'DualSense preto', width: 816, height: 656 },
  'dualsense-white': { name: 'DualSense branco', width: 816, height: 656 },
} as const;
export type ControllerSkin = keyof typeof CONTROLLER_SKINS;
export const CONTROLLER_SKIN_IDS = Object.keys(CONTROLLER_SKINS) as [ControllerSkin, ...ControllerSkin[]];

export const CONTROLLER_COLOR_KEYS = ['body', 'border', 'button', 'label', 'pressed', 'pressedLabel'] as const;
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'cor hexadecimal');

export const CONTROLLER_CANVAS = { width: 640, height: 400 } as const;

/** pieces of the user's own art, in the browser's standard button order; `-apertado` is the pressed picture. They are also the file names. */
export const CONTROLLER_PARTS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start', 'ls', 'rs', 'cima', 'baixo', 'esquerda', 'direita', 'home', 'touchpad'] as const;
export type ControllerPart = (typeof CONTROLLER_PARTS)[number];
const px = z.number().int().min(0).max(4096), side = z.number().int().min(1).max(4096);
const partKeys = ['base', ...CONTROLLER_PARTS, ...CONTROLLER_PARTS.map(p => `${p}-apertado` as const)] as const;
export const ControllerArtSchema = z.object({
  asset: z.uuid(),                  // one picture with every piece
  sheet: z.tuple([side, side]),     // its size
  width: side, height: side,        // size of the assembled controller
  parts: z.partialRecord(z.enum(partKeys), z.tuple([px, px, side, side, px, px])).refine(p => !!p.base, 'falta a base'),  // [x in sheet, y in sheet, w, h, x, y]
}).strict();
export type ControllerArt = z.infer<typeof ControllerArtSchema>;

/** recommended size of the OBS source */
export function controllerCanvas(c: Pick<ControllerConfig, 'skin' | 'art'>): { width: number; height: number } {
  if (c.skin === 'upload' && c.art) { const k = Math.min(1, 800 / c.art.width); return { width: Math.round(c.art.width * k), height: Math.round(c.art.height * k) }; }
  if (c.skin === 'custom' || c.skin === 'upload') return CONTROLLER_CANVAS;
  return { width: CONTROLLER_SKINS[c.skin].width, height: CONTROLLER_SKINS[c.skin].height };
}

export const ControllerConfigSchema = z.object({
  skin: z.enum([...CONTROLLER_SKIN_IDS, 'custom', 'upload']).default('custom'),  // defaults: pages opened before these existed do not send them
  art: ControllerArtSchema.nullable().default(null),  // kept while another look is in use
  model: z.enum(Object.keys(CONTROLLER_MODELS) as [ControllerModel, ...ControllerModel[]]),
  style: z.enum(Object.keys(CONTROLLER_STYLES) as [ControllerStyle, ...ControllerStyle[]]),
  colors: z.object({ body: hex, border: hex, button: hex, label: hex, pressed: hex, pressedLabel: hex }).strict(),
  classicFace: z.boolean(),          // face buttons light up in the colours of the real controller
  showLabels: z.boolean(),
  glow: z.boolean(),
  opacity: z.number().min(0.2).max(1),
  deadzone: z.number().min(0).max(0.5),
  pad: z.number().int().min(-1).max(3),  // -1 = the last one touched
  hideAfterSec: z.number().int().min(0).max(600),  // 0 = always visible
}).strict().refine(c => c.skin !== 'upload' || !!c.art, { path: ['art'], message: 'envie as peças da sua arte' });
export type ControllerConfig = z.infer<typeof ControllerConfigSchema>;

/** the widget themes double as colour schemes here */
export function controllerColors(theme: ThemeId): ControllerConfig['colors'] {
  const p = THEMES[theme].palette;
  return { body: p.bg, border: p.dim, button: p.surface, label: p.text, pressed: p.accent, pressedLabel: p.bg };
}

export const DEFAULT_CONTROLLER: ControllerConfig = {
  skin: 'custom', art: null, model: 'xbox', style: 'solid', colors: controllerColors('classic'), classicFace: false, showLabels: true, glow: true,
  opacity: 1, deadzone: 0.08, pad: -1, hideAfterSec: 0,
};

export type ControllerMessage = { type: 'config'; config: ControllerConfig } | { type: 'revoked' };
