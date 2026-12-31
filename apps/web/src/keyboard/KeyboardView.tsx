import { useId } from 'react';
import { KEYBOARD_LAYOUTS, KEY_LABELS, activePhotos, KEY_UNIT as U, keyboardCanvas, keyboardMargin, type KeyboardConfig } from '@kash/contracts';
import { PhotoDefs, PhotoKey } from './PhotoKey.tsx';
import { PressFx, type Spot } from '../pressfx/PressFx.tsx';

export const GAP = 16;
/** a user's picture in a key's cell. The shared one keeps its ends on wide keys and stretches only the middle. */
function Picture({ href, sheet, at: [sx, sy, sw, sh], x, y, w, stretch }: { href: string; sheet: [number, number]; at: [number, number, number, number]; x: number; y: number; w: number; stretch: boolean }) {
  const slice = (key: string, dx: number, dw: number, from: number, part: number, fit: string) => <svg key={key} x={x + dx} y={y} width={dw} height={U} viewBox={`${sx + sw * from} ${sy} ${sw * part} ${sh}`} preserveAspectRatio={fit} overflow="hidden"><image href={href} width={sheet[0]} height={sheet[1]} preserveAspectRatio="none" /></svg>;
  const end = (sw / sh) * U * 0.4;
  if (!stretch || w <= U || end * 2 >= w) return slice('all', 0, w, 0, 1, 'xMidYMid meet');
  return <>{slice('mid', end - 0.5, w - end * 2 + 1, 0.4, 0.2, 'none')}{slice('left', 0, end, 0, 0.4, 'none')}{slice('right', w - end, end, 0.6, 0.4, 'none')}</>;
}

/** `artSrc` is given only while the pictures were not uploaded yet; `only` shows a single key, filling the drawing */
export function KeyboardView({ config: c, down, className, artSrc, only }: { artSrc?: string; only?: string; config: KeyboardConfig; down: ReadonlySet<string>; className?: string }) {
  const l = KEYBOARD_LAYOUTS[c.layout], canvas = keyboardCanvas(c), m = keyboardMargin(c), height = canvas.height - m * 2, side = U - GAP, r = side * c.radius;
  const paint = (id: string) => { const on = down.has(id); return { fill: on ? c.colors.pressed : c.colors.key, fillOpacity: on ? 1 : c.keyOpacity, stroke: on ? c.colors.pressed : c.colors.border, strokeWidth: 3, style: { transition: 'fill .06s, fill-opacity .06s', filter: on && c.glow ? `drop-shadow(0 0 7px ${c.colors.pressed})` : undefined } }; };
  const art = c.skin === 'upload' ? c.art : null;
  /** own picture of the key, else the shared one; without a pressed picture the released one lights up */
  const picture = (id: string, on: boolean) => {
    for (const name of [id, 'KEY']) {
      const off = art?.parts[name], pressed = art?.parts[`${name}-on`], at = on ? pressed ?? off : off;
      if (at) return { at, shared: name === 'KEY', lit: on && !pressed };
    }
    return null;
  };
  const photos = activePhotos(c), uid = useId().replace(/\W/g, '');
  // the mouse: two buttons on top of a body, as tall as two keys and centred on the block
  const mw = 130, mh = Math.min(2, l.height) * U - GAP, mx = l.width * U + 46, my = (height - mh) / 2, mid = mx + mw / 2, half = mh * 0.44, mr = mw / 2;
  const spot = (id: string): Spot | null => {
    if (id === 'MOUSE1' || id === 'MOUSE2') return c.mouse ? { x: id === 'MOUSE1' ? mx : mid + 3, y: my, w: mw / 2 - 3, h: half, r: mr * 0.6 } : null;
    const k = l.keys.find(([key]) => key === id);
    return k ? { x: k[1] * U + GAP / 2, y: k[2] * U + GAP / 2, w: (k[3] ?? 1) * U - GAP, h: side, r } : null;
  };
  const one = only ? l.keys.find(k => k[0] === only) : undefined;
  return <svg viewBox={one ? `${one[1] * U} ${one[2] * U} ${(one[3] ?? 1) * U} ${U}` : `${-m} ${-m} ${canvas.width} ${canvas.height}`} className={className} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Teclas na tela">
    {photos && <PhotoDefs uid={uid} />}
    {(one ? [one] : l.keys).map(([id, x, y, w = 1]) => { const label = KEY_LABELS[id] ?? id, kw = w * U - GAP, on = down.has(id), pic = picture(id, on);
      const photo = photos?.keys[id as keyof typeof photos.keys], at = art?.parts[id as keyof typeof art.parts];
      if (art && photo && at) return <PhotoKey key={id} id={id} uid={uid} label={label} on={on} look={photos!.look} own={photo.letter} color={photo.color} href={artSrc ?? `/media/${art.asset}`} sheet={art.sheet} at={at} x={x * U + GAP / 2} y={y * U + GAP / 2} w={kw} h={side} r={r} />;
      const letter = <text x={x * U + U * w / 2} y={y * U + U / 2} dy="0.35em" textAnchor="middle" fontFamily="'Inter', 'Segoe UI', sans-serif" fontWeight={700} fontSize={label.length > 1 ? 24 : 36} fill={on && !pic?.lit ? c.colors.pressedLabel : c.colors.label}>{label}</text>;
      if (art && pic) return <g key={id} data-key={id} data-on={on || undefined} style={pic.lit ? { filter: 'brightness(1.6)' } : undefined}
        transform={pic.lit ? `translate(${(x + w / 2) * U} ${(y + 0.5) * U}) scale(.94) translate(${-(x + w / 2) * U} ${-(y + 0.5) * U})` : undefined}>
        <Picture href={artSrc ?? `/media/${art.asset}`} sheet={art.sheet} at={pic.at} x={x * U} y={y * U} w={w * U} stretch={pic.shared} />{pic.shared && letter}</g>;
      return <g key={id} data-key={id} data-on={down.has(id) || undefined}>
      <rect x={x * U + GAP / 2} y={y * U + GAP / 2} width={kw} height={side} rx={r} {...paint(id)} />{letter}</g>; })}
    {c.mouse && <g>
      <path data-key="MOUSE1" data-on={down.has('MOUSE1') || undefined} d={`M${mid - 3} ${my}V${my + half}H${mx}V${my + mr}A${mr} ${mr} 0 0 1 ${mid - 3} ${my}Z`} {...paint('MOUSE1')} />
      <path data-key="MOUSE2" data-on={down.has('MOUSE2') || undefined} d={`M${mid + 3} ${my}V${my + half}H${mx + mw}V${my + mr}A${mr} ${mr} 0 0 0 ${mid + 3} ${my}Z`} {...paint('MOUSE2')} />
      <path d={`M${mx} ${my + half + 6}H${mx + mw}V${my + mh - mr}A${mr} ${mr} 0 0 1 ${mx} ${my + mh - mr}Z`} {...paint('')} />
    </g>}
    <PressFx fx={c.fx} down={down} spot={spot} reach={42} />
  </svg>;
}
