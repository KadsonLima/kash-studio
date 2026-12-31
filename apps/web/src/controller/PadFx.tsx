import { useRef } from 'react';
import type { PressFx as Fx } from '@kash/contracts';
import { PressFx, type Spot } from '../pressfx/PressFx.tsx';
import { pressedIn, type PadState } from './pad.ts';

/** effects over any of the controller drawings; `box` says where each button is, `width` how wide the drawing is */
export function PadFx({ fx, pad, width, box }: { fx: Fx; pad: PadState; width: number; box: (button: number) => [x: number, y: number, w: number, h: number] | undefined }) {
  const down = useRef<ReadonlySet<string>>(new Set());
  down.current = pressedIn(down.current, pad);
  const spot = (id: string): Spot | null => { const b = box(Number(id)); return b ? { x: b[0], y: b[1], w: b[2], h: b[3], r: Math.min(b[2], b[3]) / 2 } : null; };
  return <PressFx fx={fx} down={down.current} spot={spot} reach={width * 0.055} />;
}
