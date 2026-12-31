import type { KeyboardArt } from '@kash/contracts';
import { NO_ASSET } from '../lib/pieces.ts';

/** key pictures that come with the site: public/teclas/<id>.webp, every sheet cut the same way */
export const READY_KEYS = [
  { id: 'cyber-amarelo', name: 'Cyberpunk Jamaica', description: 'Verde neon, acende em amarelo.' },
  { id: 'cyber-vermelho', name: 'Cyberpunk vermelho', description: 'Verde neon, acende em vermelho.' },
] as const;
export const readySheet = (id: string) => `/teclas/${id}.webp`;
export const READY_ART: KeyboardArt = { asset: NO_ASSET, sheet: [2160, 1200], parts: {
  "SPACE": [0, 0, 960, 240],
  "SPACE-on": [960, 0, 960, 240],
  "TAB": [0, 240, 360, 240],
  "TAB-on": [360, 240, 360, 240],
  "SHIFT": [720, 240, 360, 240],
  "SHIFT-on": [1080, 240, 360, 240],
  "CTRL": [1440, 240, 360, 240],
  "CTRL-on": [1800, 240, 360, 240],
  "KEY": [0, 480, 240, 240],
  "KEY-on": [240, 480, 240, 240],
  "Q": [480, 480, 240, 240],
  "Q-on": [720, 480, 240, 240],
  "W": [960, 480, 240, 240],
  "W-on": [1200, 480, 240, 240],
  "E": [1440, 480, 240, 240],
  "E-on": [1680, 480, 240, 240],
  "R": [0, 720, 240, 240],
  "R-on": [240, 720, 240, 240],
  "A": [480, 720, 240, 240],
  "A-on": [720, 720, 240, 240],
  "S": [960, 720, 240, 240],
  "S-on": [1200, 720, 240, 240],
  "D": [1440, 720, 240, 240],
  "D-on": [1680, 720, 240, 240],
  "F": [0, 960, 240, 240],
  "F-on": [240, 960, 240, 240],
} };
