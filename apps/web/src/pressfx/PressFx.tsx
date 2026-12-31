import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { PressFx as Fx } from '@kash/contracts';
import './pressFx.css';

export interface Spot { x: number; y: number; w: number; h: number; r: number }
interface Burst { n: number; spot: Spot }
const LIFE_MS = 1000, MAX = 24;  // fast fingers never pile up more than this on a PC that is also running the game
const MIX = ['#FED100', '#1FD367', '#FF4655', '#3E9BFF', '#F58AD0', '#FFFFFF'];
/** repeatable "random" between 0 and 1: a redraw must not move what is already flying */
export const chance = (n: number, i: number) => { const v = Math.sin(n * 127.1 + i * 311.7) * 43758.5453; return v - Math.floor(v); };

/** keys that were up before and are down now */
export const fresh = (before: ReadonlySet<string>, now: ReadonlySet<string>) => [...now].filter(id => !before.has(id));

/** Effects over an SVG drawing. `reach` is how far they go, in the drawing's own units. */
export function PressFx({ fx, down, spot, reach }: { fx: Fx; down: ReadonlySet<string>; spot: (id: string) => Spot | null | undefined; reach: number }) {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const before = useRef<ReadonlySet<string>>(new Set()), count = useRef(0), timers = useRef(new Set<number>());
  const find = useRef(spot);
  find.current = spot;
  const off = fx.effect === 'none';
  useEffect(() => {
    const ids = fresh(before.current, down);
    before.current = down;
    if (off) return;
    const born = ids.flatMap(id => { const s = find.current(id); return s ? [{ n: ++count.current, spot: s }] : []; });
    if (!born.length) return;
    setBursts(b => [...b, ...born].slice(-MAX));
    const last = born.at(-1)!.n, t = window.setTimeout(() => { timers.current.delete(t); setBursts(b => b.filter(x => x.n > last)); }, LIFE_MS);
    timers.current.add(t);
  }, [down, off]);
  useEffect(() => { const all = timers.current; return () => { all.forEach(clearTimeout); all.clear(); }; }, []);
  if (off || !bursts.length) return null;
  return <g className="pfx" aria-hidden="true">{bursts.map(b => <One key={b.n} {...b} fx={fx} reach={reach * fx.size} />)}</g>;
}

const vars = (v: Record<string, string | number>) => v as CSSProperties;
function One({ n, spot: { x, y, w, h, r }, fx, reach }: Burst & { fx: Fx; reach: number }) {
  const gradient = useId();
  const ink = (i: number) => (fx.mix ? MIX[(n + i) % MIX.length] : fx.color), cx = x + w / 2, cy = y + h / 2;
  if (fx.effect === 'wave') return <>{[0, 1].map(i => <rect key={i} className="wave" x={x} y={y} width={w} height={h} rx={r} stroke={ink(i)} strokeWidth={reach * (i ? 0.1 : 0.16)}
    style={vars({ '--sx': (w + reach * 2) / w, '--sy': (h + reach * 2) / h, animationDelay: `${i * 0.11}s` })} />)}</>;
  if (fx.effect === 'flash') return <><radialGradient id={gradient}><stop offset="0" stopColor="#fff" /><stop offset=".3" stopColor={ink(0)} stopOpacity=".85" /><stop offset="1" stopColor={ink(0)} stopOpacity="0" /></radialGradient>
    <ellipse className="flash" cx={cx} cy={cy} rx={w / 2 + reach} ry={h / 2 + reach} fill={`url(#${gradient})`} /></>;
  if (fx.effect === 'notes') return <>{[0, 1].map(i => { const k = reach / 28, side = i ? 1 : -1;
    // the logo's note, centred on the key
    return <g key={i} transform={`translate(${cx + side * w * 0.22} ${y + h * 0.3})`}><path className="note" fill={ink(i)} stroke="#0A110D" strokeWidth={2.5} strokeLinejoin="round" paintOrder="stroke" d={note(k)}
      style={vars({ '--dx': `${side * reach * (0.2 + chance(n, i) * 0.6)}px`, '--dy': `${-h * 0.3 - reach * (0.7 + chance(n, i + 5) * 0.5)}px`, '--turn': `${side * 18}deg`, animationDelay: `${i * 0.12}s` })} /></g>; })}</>;
  return <>{Array.from({ length: 12 }, (_, i) => {
    const a = ((i + chance(n, i) * 0.8) / 12) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), far = reach * (0.7 + chance(n, i + 20) * 0.6), size = reach * (0.12 + chance(n, i + 40) * 0.11);
    // start on the edge of the key, so nothing covers its letter
    const edge = Math.min(w / 2 / Math.max(Math.abs(c), 1e-6), h / 2 / Math.max(Math.abs(s), 1e-6));
    return <circle key={i} className="spark" cx={cx + c * edge * 0.9} cy={cy + s * edge * 0.9} r={size} fill={ink(i)} style={vars({ '--dx': `${c * far}px`, '--dy': `${s * far}px` })} />;
  })}</>;
}
const note = (k: number) => `M${2 * k} ${-14 * k}C${5 * k} ${-9 * k} ${11 * k} ${-9 * k} ${11 * k} ${-1 * k}C${9 * k} ${-4 * k} ${6 * k} ${-5 * k} ${4 * k} ${-5 * k}V${8 * k}A${6 * k} ${5 * k} 0 1 1 ${0} ${4 * k}V${-14 * k}Z`;
