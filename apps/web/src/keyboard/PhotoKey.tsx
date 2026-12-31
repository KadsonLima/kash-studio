import type { KeyLetter, PhotoLook } from '@kash/contracts';

/** slices of a cut letter, from top to bottom: [height, sideways move], in letter heights */
const SLICES = [[0.36, -0.03], [0.1, 0.08], [0.2, 0], [0.07, -0.09], [0.16, 0.03], [0.31, -0.02]] as const;
/** size of the letter in the drawing */
export const letterSize = (label: string, k: PhotoLook, own?: KeyLetter) => (label.length > 1 ? 13 : 16) * k.letterSize * (k.letter === 'corner' ? 1 : 1.9) * (own?.size ?? 1);

function Letter({ id, label, on, look: k, own, color, x, y, w, h }: { id: string; label: string; on: boolean; look: PhotoLook; own?: KeyLetter; color: string; x: number; y: number; w: number; h: number }) {
  const corner = k.letter === 'corner' && !own, size = letterSize(label, k, own), t = `${k.speed}ms ease`;
  const cx = own ? x + w * own.x : corner ? x + w - 7 : x + w / 2, cy = own ? y + h * own.y : corner ? y + h - 8 - size * 0.35 : y + h / 2;
  const text = (move = 0) => <text x={move * size * k.letterCut} dy="0.35em" textAnchor={corner ? 'end' : 'middle'} fontFamily={`'${k.letterFont}', 'Segoe UI', sans-serif`} fontWeight={800} fontSize={size}>{label}</text>;
  let top = -size * 0.6;
  return <g data-letter={id} transform={`translate(${cx} ${cy}) rotate(${own?.angle ?? 0})`} fill={on ? k.letterOn : k.letterColor} style={{ transition: `fill ${t}`, filter: `drop-shadow(0 1px 2px #000)${on && k.glow ? ` drop-shadow(0 0 5px ${color})` : ''}` }}>
    {!k.letterCut ? text() : SLICES.map(([part, move], i) => {
      const from = top; top += part * size;
      return <g key={i}><clipPath id={`${id}c${i}`}><rect x={-size * 6} y={from} width={size * 12} height={part * size - size * 0.02 * k.letterCut} /></clipPath><g clipPath={`url(#${id}c${i})`}>{text(move)}</g></g>;
    })}
  </g>;
}

/** shared by the photo keys of one drawing; `uid` keeps two drawings on the same page apart */
export const PhotoDefs = ({ uid }: { uid: string }) => <defs>
  <radialGradient id={`${uid}s`} cx=".5" cy=".18" r="1"><stop stopColor="#fff" stopOpacity=".26" /><stop offset=".7" stopColor="#fff" stopOpacity="0" /></radialGradient>
</defs>;

/** a key with the user's picture: dark and grey while released; pressed, it sinks, the picture grows and lights up, and its colour shines around */
export function PhotoKey({ id, uid, label, on, look: k, own, color, href, sheet, at: [sx, sy, sw, sh], x, y, w, h, r }: {
  id: string; uid: string; label: string; on: boolean; look: PhotoLook; own?: KeyLetter; color: string; href: string; sheet: [number, number]; at: [number, number, number, number]; x: number; y: number; w: number; h: number; r: number;
}) {
  const t = `${k.speed}ms ease`, clip = `${uid}${id}`, middle = `${x + w / 2}px ${y + h / 2}px`,  // not fill-box: the box of a cut picture is the whole sheet
    blur = 4 + k.glow * 10;
  return <g data-key={id} data-on={on || undefined}>
    <clipPath id={clip}><rect x={x} y={y} width={w} height={h} rx={r} /></clipPath>
    <g style={{ transformOrigin: middle, transform: on ? `translateY(${k.sink * 8}px) scale(${1 - k.sink * 0.08})` : 'none', transition: `transform ${Math.round(k.speed * 0.4)}ms ease` }}>
      {k.glow > 0 && <rect x={x} y={y} width={w} height={h} rx={r} fill={color} style={{ opacity: on ? 1 : 0, transition: `opacity ${t}`, filter: `drop-shadow(0 0 ${blur * 0.6}px ${color}) drop-shadow(0 0 ${blur}px ${color})` }} />}
      <g clipPath={`url(#${clip})`}>
        <rect x={x} y={y} width={w} height={h} fill={k.back} /><rect x={x} y={y} width={w} height={h} fill={`url(#${uid}s)`} />
        <g data-photo style={{ transformOrigin: middle, transform: on ? `scale(${1.02 + k.zoom})` : 'scale(1.02)', filter: on ? `grayscale(0) brightness(${k.boost}) saturate(${1 + (k.boost - 1) * 2.2})` : `grayscale(${k.gray}) brightness(${k.dim}) saturate(1)`, transition: `transform ${t}, filter ${t}` }}>
          <svg x={x} y={y} width={w} height={h} viewBox={`${sx} ${sy} ${sw} ${sh}`} preserveAspectRatio="xMidYMid slice" overflow="hidden"><image href={href} width={sheet[0]} height={sheet[1]} preserveAspectRatio="none" /></svg>
        </g>
        {k.vignette > 0 && <rect x={x} y={y} width={w} height={h} rx={r} fill="none" stroke="#08080C" strokeWidth={h * 0.26} strokeOpacity={k.vignette} style={{ filter: 'blur(6px)' }} />}
      </g>
      {k.border > 0 && <rect x={x} y={y} width={w} height={h} rx={r} fill="none" stroke={on ? k.borderOn : k.borderColor} strokeWidth={k.border} style={{ transition: `stroke ${t}` }} />}
      {k.letter !== 'none' && <g clipPath={`url(#${clip})`}><Letter id={clip} label={label} on={on} look={k} own={own} color={color} x={x} y={y} w={w} h={h} /></g>}
    </g>
  </g>;
}
