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

export const CONTROLLER_COLOR_KEYS = ['body', 'border', 'button', 'label', 'pressed', 'pressedLabel'] as const;
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'cor hexadecimal');

export const CONTROLLER_CANVAS = { width: 640, height: 400 } as const;

export const ControllerConfigSchema = z.object({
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
}).strict();
export type ControllerConfig = z.infer<typeof ControllerConfigSchema>;

/** the widget themes double as colour schemes here */
export function controllerColors(theme: ThemeId): ControllerConfig['colors'] {
  const p = THEMES[theme].palette;
  return { body: p.bg, border: p.dim, button: p.surface, label: p.text, pressed: p.accent, pressedLabel: p.bg };
}

export const DEFAULT_CONTROLLER: ControllerConfig = {
  model: 'xbox', style: 'solid', colors: controllerColors('classic'), classicFace: false, showLabels: true, glow: true,
  opacity: 1, deadzone: 0.08, pad: -1, hideAfterSec: 0,
};

export type ControllerMessage = { type: 'config'; config: ControllerConfig } | { type: 'revoked' };
