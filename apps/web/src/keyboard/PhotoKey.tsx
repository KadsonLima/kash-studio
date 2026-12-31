import type { PhotoLook } from '@kash/contracts';

/** shared by the photo keys of one drawing; `uid` keeps two drawings on the same page apart */
export const PhotoDefs = ({ uid }: { uid: string }) => <defs>
  <radialGradient id={`${uid}s`} cx=".5" cy=".18" r="1"><stop stopColor="#fff" stopOpacity=".26" /><stop offset=".7" stopColor="#fff" stopOpacity="0" /></radialGradient>
</defs>;

/** a key with the user's picture: dark and grey while released; pressed, it sinks, the picture grows and lights up, and its colour shines around */
export function PhotoKey({ id, uid, label, on, look: k, color, href, sheet, at: [sx, sy, sw, sh], x, y, w, h, r }: {
  id: string; uid: string; label: string; on: boolean; look: PhotoLook; color: string; href: string; sheet: [number, number]; at: [number, number, number, number]; x: number; y: number; w: number; h: number; r: number;
}) {
  const t = `${k.speed}ms ease`, clip = `${uid}${id}`, middle = `${x + w / 2}px ${y + h / 2}px`,  // not fill-box: the box of a cut picture is the whole sheet
    blur = 4 + k.glow * 10;
  const corner = k.letter === 'corner', size = (label.length > 1 ? 13 : 16) * k.letterSize * (corner ? 1 : 1.9);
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
      {k.letter !== 'none' && <text x={corner ? x + w - 7 : x + w / 2} y={corner ? y + h - 8 : y + h / 2} dy={corner ? 0 : '0.35em'} textAnchor={corner ? 'end' : 'middle'} fontFamily="'Inter', 'Segoe UI', sans-serif" fontWeight={800} fontSize={size}
        fill={on ? k.letterOn : k.letterColor} style={{ transition: `fill ${t}`, filter: `drop-shadow(0 1px 2px #000)${on && k.glow ? ` drop-shadow(0 0 5px ${color})` : ''}` }}>{label}</text>}
    </g>
  </g>;
}
