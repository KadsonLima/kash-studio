import { CONTROLLER_PARTS, NO_FX, type ControllerArt, type PressFx } from '@kash/contracts';
import { PadFx } from './PadFx.tsx';
import type { PadState } from './pad.ts';

const ORDER = [6, 7, 4, 5, 17, 16, 8, 9, 0, 1, 2, 3, 12, 13, 14, 15, 10, 11];  // sticks on top
type Rect = NonNullable<ControllerArt['parts']['base']>;

/** The user's own pictures. `src` is given only while the art was not uploaded yet. */
export function ArtView({ art, pad, opacity, src, className, fx = NO_FX }: { fx?: PressFx; art: ControllerArt; pad: PadState; opacity: number; src?: string; className?: string }) {
  const href = src ?? `/media/${art.asset}`;
  const piece = (key: string, r: Rect | undefined, cut = 0, transform?: string) => r && cut < r[3] && <g key={key} transform={transform}>
    <svg x={r[4]} y={r[5] + cut} width={r[2]} height={r[3] - cut} viewBox={`${r[0]} ${r[1] + cut} ${r[2]} ${r[3] - cut}`} overflow="hidden">
      <image href={href} width={art.sheet[0]} height={art.sheet[1]} preserveAspectRatio="none" /></svg></g>;
  return <svg viewBox={`0 0 ${art.width} ${art.height}`} className={className} style={{ display: 'block', width: '100%', height: 'auto', opacity }} role="img" aria-label="Controle com a sua arte">
    {piece('base', art.parts.base)}
    {ORDER.map(i => {
      const name = CONTROLLER_PARTS[i], v = pad.buttons[i], off = art.parts[name], on = art.parts[`${name}-apertado`];
      if (i === 6 || i === 7) return [piece(name, off), v > 0 && piece(`${name}-on`, on, on ? on[3] * (1 - v) : 0)];
      const s = i === 10 ? 0 : i === 11 ? 2 : -1, reach = art.width / 32;
      return piece(name, v > 0 ? on ?? off : off, 0, s < 0 ? undefined : `translate(${pad.axes[s] * reach} ${pad.axes[s + 1] * reach})`);
    })}
    <PadFx fx={fx} pad={pad} width={art.width} box={i => { const r = art.parts[CONTROLLER_PARTS[i]] ?? art.parts[`${CONTROLLER_PARTS[i]}-apertado`]; return r && [r[4], r[5], r[2], r[3]]; }} />
  </svg>;
}
