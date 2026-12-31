import { CONTROLLER_SKINS, type ControllerConfig, type ControllerSkin } from '@kash/contracts';
import { PadFx } from './PadFx.tsx';
import type { PadState } from './pad.ts';

// Realistic controllers from github.com/e7d/gamepad-viewer (MIT, see skins/LICENSE). The geometry below is its CSS
// turned into data: where each piece goes on the picture and where it is inside its sprite sheet.
const FILES = import.meta.glob<string>('./skins/*/*.{svg,png}', { eager: true, query: '?url', import: 'default' });

type Sheet = [file: string, width: number, height: number];
export interface Piece {
  button: number; sheet: Sheet; x: number; y: number; w: number; h: number;
  off?: [number, number];       // drawn while released; without it the piece only appears when pressed
  on: [number, number];
  mirror?: boolean; fill?: boolean; axes?: [number, number];
}
interface Kit { dir: string; pieces: Piece[]; picture: [number, number]; from: [number, number] }  // `from`: empty margin left out of the frame

const xbox = (): Piece[] => {
  const trigger: Sheet = ['trigger.svg', 88.934, 121.795], bumper: Sheet = ['bumper.svg', 171.154, 62.864], menu: Sheet = ['start-select.svg', 67.409, 33.206],
    face: Sheet = ['buttons.svg', 212, 106], stick: Sheet = ['stick.svg', 168.77, 83.383], dpad: Sheet = ['dpad.svg', 70.66, 128.036];
  return [
    { button: 6, sheet: trigger, x: 151, y: 0, w: 89, h: 122, on: [0, 0], fill: true }, { button: 7, sheet: trigger, x: 510, y: 0, w: 89, h: 122, on: [0, 0], fill: true, mirror: true },
    { button: 4, sheet: bumper, x: 107, y: 129, w: 170, h: 61, on: [0, 0] }, { button: 5, sheet: bumper, x: 473, y: 129, w: 170, h: 61, on: [0, 0], mirror: true },
    { button: 8, sheet: menu, x: 306, y: 264, w: 33, h: 33, on: [0, 0] }, { button: 9, sheet: menu, x: 414, y: 264, w: 33, h: 33, on: [34.409, 0] },
    ...([[540, 303], [590, 253], [490, 253], [540, 202]] as const).map(([x, y], i): Piece => ({ button: i, sheet: face, x, y, w: 53, h: 53, off: [i * 53, 0], on: [i * 53, 53] })),
    { button: 12, sheet: dpad, x: 261, y: 346, w: 34, h: 56, on: [35.66, 0] }, { button: 13, sheet: dpad, x: 261, y: 400, w: 34, h: 56, on: [0, 0] },
    { button: 14, sheet: dpad, x: 223, y: 384, w: 56, h: 34, on: [0, 93] }, { button: 15, sheet: dpad, x: 277, y: 384, w: 56, h: 34, on: [0, 57] },
    { button: 10, sheet: stick, x: 144, y: 239, w: 83, h: 83, off: [85, 0], on: [0, 0], axes: [0, 1] }, { button: 11, sheet: stick, x: 432, y: 352, w: 83, h: 83, off: [85, 0], on: [0, 0], axes: [2, 3] },
  ];
};

const ds4 = (): Piece[] => {
  const trigger: Sheet = ['triggers.svg', 199.9, 90.8], bumper: Sheet = ['bumper.svg', 98.9, 22.4], menu: Sheet = ['start.svg', 28.4, 46.7],
    face: Sheet = ['buttons.svg', 224, 112], stick: Sheet = ['sticks.svg', 286, 94], dpad: Sheet = ['dpad.svg', 178.5, 104];
  return [
    { button: 6, sheet: trigger, x: 109, y: 0, w: 99, h: 90, on: [0, 0], fill: true }, { button: 7, sheet: trigger, x: 598, y: 0, w: 99, h: 90, on: [100.9, 0], fill: true },
    { button: 4, sheet: bumper, x: 109, y: 94, w: 99, h: 23, on: [0, 0] }, { button: 5, sheet: bumper, x: 598, y: 94, w: 99, h: 23, on: [0, 0], mirror: true },
    { button: 17, sheet: ['touchpad.svg', 263.9, 151.2], x: 271, y: 121.9, w: 263.9, h: 151.2, on: [0, 0] }, { button: 16, sheet: ['meta.svg', 42.3, 42.3], x: 381.8, y: 339.8, w: 42.3, h: 42.3, on: [0, 0] },
    { button: 8, sheet: menu, x: 227, y: 142, w: 28.4, h: 46.7, on: [0, 0] }, { button: 9, sheet: menu, x: 551, y: 142, w: 28.4, h: 46.7, on: [0, 0] },
    ...([[623, 273], [681, 215], [567, 215], [623, 159]] as const).map(([x, y], i): Piece => ({ button: i, sheet: face, x, y, w: 56, h: 56, off: [i * 56, 0], on: [i * 56, 56] })),
    { button: 12, sheet: dpad, x: 136, y: 181, w: 36, h: 52, off: [37, 0], on: [37, 52] }, { button: 13, sheet: dpad, x: 136, y: 255, w: 36, h: 52, off: [0, 0], on: [0, 52] },
    { button: 14, sheet: dpad, x: 92, y: 225, w: 52, h: 36, off: [74.5, 0], on: [74.5, 52] }, { button: 15, sheet: dpad, x: 165, y: 225, w: 52, h: 36, off: [126.5, 0], on: [126.5, 52] },
    { button: 10, sheet: stick, x: 228, y: 308, w: 94, h: 94, off: [0, 0], on: [96, 0], axes: [0, 1] }, { button: 11, sheet: stick, x: 484, y: 308, w: 94, h: 94, off: [0, 0], on: [192, 0], axes: [2, 3] },
  ];
};

/** the black one keeps its idle and pressed rows swapped inside the same picture */
const dualsense = (black: boolean): Piece[] => {
  const trigger: Sheet = ['triggers.png', 200, 91], bumper: Sheet = ['bumper.png', 165, 37], face: Sheet = ['buttons.png', 224, 112], stick: Sheet = ['sticks.png', 286, 94], dpad: Sheet = ['dpad.png', 179, 104];
  const rows = (sx: number, second: number) => (black ? { off: [sx, second], on: [sx, 0] } : { off: [sx, 0], on: [sx, second] }) as Pick<Piece, 'off' | 'on'>;
  const by = black ? 130 : 132;
  return [
    { button: 6, sheet: trigger, x: 299, y: 38, w: 99, h: 90, on: [0, 0], fill: true }, { button: 7, sheet: trigger, x: 798, y: 38, w: 99, h: 90, on: [101, 0], fill: true },
    { button: 4, sheet: bumper, x: 263, y: by, w: 165, h: 37, on: [0, 0] }, { button: 5, sheet: bumper, x: 770, y: by, w: 165, h: 37, on: [0, 0], mirror: true },
    { button: 17, sheet: ['touchpad.png', 320, 183], x: 437, y: 132.5, w: 320, h: 183, on: [0, 0] }, { button: 16, sheet: ['meta.png', 80, 80], x: 556, y: 346, w: 80, h: 80, on: [0, 0] },
    { button: 8, sheet: ['select.png', 26, 43], x: 397, y: 175, w: 26, h: 43, on: [0, 0] }, { button: 9, sheet: ['start.png', 26, 43], x: 773, y: 175, w: 26, h: 43, on: [0, 0] },
    ...([[820, 316, 0], [880, 257, 57], [762, 257, 113], [820, 197, 169]] as const).map(([x, y, sx], i): Piece => ({ button: i, sheet: face, x, y, w: 55, h: 55, ...rows(sx, 57) })),
    { button: 12, sheet: dpad, x: 330, y: 220, w: 37, h: 52, ...rows(37, 52) }, { button: 13, sheet: dpad, x: 330, y: 294, w: 37, h: 52, ...rows(0, 52) },
    { button: 14, sheet: dpad, x: 286, y: 265, w: 52, h: 40, ...rows(75, 52) }, { button: 15, sheet: dpad, x: 359, y: 265, w: 52, h: 40, ...rows(127, 52) },
    { button: 10, sheet: stick, x: 422, y: 348, w: 94, h: 94, off: [0, 0], on: [96, 0], axes: [0, 1] }, { button: 11, sheet: stick, x: 681, y: 348, w: 94, h: 94, off: [0, 0], on: [192, 0], axes: [2, 3] },
  ];
};

const KITS: Record<string, Kit> = { xbox: { dir: 'xbox-one', pieces: xbox(), picture: [750, 630.455], from: [0, 0] }, ds4: { dir: 'ds4', pieces: ds4(), picture: [806, 598.9], from: [0, 0] }, 'dualsense-black': { dir: 'dualsense', pieces: dualsense(true), picture: [1200, 698], from: [189, 21] }, 'dualsense-white': { dir: 'dualsense', pieces: dualsense(false), picture: [1200, 698], from: [189, 21] } };
export const kitOf = (skin: ControllerSkin) => KITS[skin] ?? KITS[skin.split('-')[0]];
/** a sprite sheet of that controller, or its body when no file is given */
export function skinUrl(skin: ControllerSkin, file?: string): string {
  const { dir } = kitOf(skin);
  return FILES[`./skins/${dir}/${file ?? `base-${skin.split('-').at(-1)}.${dir === 'dualsense' ? 'png' : 'svg'}`}`];
}
const TRAVEL = 25;

export function SkinView({ skin, config, pad, className }: { skin: ControllerSkin; config: ControllerConfig; pad: PadState; className?: string }) {
  const { width, height, name } = CONTROLLER_SKINS[skin], { pieces, picture, from } = kitOf(skin);
  return <svg viewBox={`${from[0]} ${from[1]} ${width} ${height}`} className={className} style={{ display: 'block', width: '100%', height: 'auto', opacity: config.opacity }} role="img" aria-label={`Controle ${name}`}>
    <image href={skinUrl(skin)} width={picture[0]} height={picture[1]} preserveAspectRatio="none" />
    {pieces.map(p => {
      const v = pad.buttons[p.button], at = v > 0 ? p.on : p.off;
      if (!at) return null;
      const cut = p.fill ? p.h * (1 - v) : 0;  // triggers fill from the bottom
      const t = [p.axes && `translate(${pad.axes[p.axes[0]] * TRAVEL} ${pad.axes[p.axes[1]] * TRAVEL})`, p.mirror && `translate(${2 * p.x + p.w} 0) scale(-1 1)`].filter(Boolean).join(' ');
      return <g key={p.button} transform={t || undefined}>
        <svg x={p.x} y={p.y + cut} width={p.w} height={p.h - cut} viewBox={`${at[0]} ${at[1] + cut} ${p.w} ${p.h - cut}`} overflow="hidden">
          <image href={skinUrl(skin, p.sheet[0])} width={p.sheet[1]} height={p.sheet[2]} preserveAspectRatio="none" />
        </svg>
      </g>;
    })}
    <PadFx fx={config.fx} pad={pad} width={width} box={i => { const p = pieces.find(x => x.button === i); return p && [p.x, p.y, p.w, p.h]; }} />
  </svg>;
}
