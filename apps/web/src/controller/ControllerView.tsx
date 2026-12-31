import type { ReactNode } from 'react';
import { CONTROLLER_CANVAS, type ControllerConfig, type ControllerModel } from '@kash/contracts';
import type { PadState } from './pad.ts';
import { PadFx } from './PadFx.tsx';
import { ArtView } from './ArtView.tsx';
import { SkinView } from './SkinView.tsx';

// One drawing for the editor, the gallery and the OBS overlay. Button numbers follow the browser's standard mapping:
// 0 bottom, 1 right, 2 left, 3 top, 4/5 shoulders, 6/7 triggers, 8/9 menu, 10/11 stick clicks, 12-15 d-pad, 16 home, 17 touchpad/capture.

type Xy = [number, number];
interface Layout { left: Xy; right: Xy; dpad: Xy; face: Xy; menu: [Xy, Xy]; home: Xy; labels: string[]; faceColors: string[]; shoulders: [string, string, string, string] }
const FACE: Xy = [462, 165];
const LAYOUT: Record<ControllerModel, Layout> = {
  xbox: { left: [178, 165], right: [392, 246], dpad: [248, 246], face: FACE, menu: [[286, 168], [354, 168]], home: [320, 122],
    labels: ['A', 'B', 'X', 'Y'], faceColors: ['#6CC04A', '#E5484D', '#3E8EF7', '#F2B63C'], shoulders: ['LB', 'RB', 'LT', 'RT'] },
  playstation: { left: [250, 246], right: [390, 246], dpad: [178, 165], face: FACE, menu: [[244, 118], [396, 118]], home: [320, 204],
    labels: ['cross', 'circle', 'square', 'triangle'], faceColors: ['#7C9CF5', '#F0616D', '#E58AC8', '#45C9A5'], shoulders: ['L1', 'R1', 'L2', 'R2'] },
  switch: { left: [178, 165], right: [392, 246], dpad: [248, 246], face: FACE, menu: [[276, 126], [364, 126]], home: [348, 172],
    labels: ['B', 'A', 'Y', 'X'], faceColors: ['#F2C230', '#E5484D', '#4CB063', '#3E8EF7'], shoulders: ['L', 'R', 'ZL', 'ZR'] },
};
const BODY = 'M170 98C205 84 245 84 270 96L370 96C395 84 435 84 470 98C540 112 575 200 596 296C611 370 571 402 535 381C498 359 480 318 446 302L194 302C160 318 142 359 105 381C69 402 29 370 44 296C65 200 100 112 170 98Z';
const FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

function Symbol({ name, x, y, color }: { name: string; x: number; y: number; color: string }) {
  const s = { fill: 'none', stroke: color, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (name === 'cross') return <path {...s} d={`M${x - 6} ${y - 6}l12 12m0-12l-12 12`} />;
  if (name === 'circle') return <circle {...s} cx={x} cy={y} r={7} />;
  if (name === 'square') return <rect {...s} x={x - 6.5} y={y - 6.5} width={13} height={13} />;
  if (name === 'triangle') return <path {...s} d={`M${x} ${y - 8}l7.5 13h-15z`} />;
  return <Label x={x} y={y} size={17} color={color}>{name}</Label>;
}
const Label = ({ x, y, size, color, children }: { x: number; y: number; size: number; color: string; children: ReactNode }) =>
  <text x={x} y={y} fill={color} fontSize={size} fontWeight={700} fontFamily={FONT} textAnchor="middle" dominantBaseline="central">{children}</text>;

export function ControllerView({ artSrc, ...p }: { config: ControllerConfig; pad: PadState; className?: string; artSrc?: string }) {
  const { skin, art, opacity, fx } = p.config;
  if (skin === 'upload') return art && <ArtView art={art} fx={fx} src={artSrc} opacity={opacity} pad={p.pad} className={p.className} />;
  return skin === 'custom' ? <Drawing {...p} /> : <SkinView skin={skin} {...p} />;
}

function Drawing({ config: c, pad, className }: { config: ControllerConfig; pad: PadState; className?: string }) {
  const L = LAYOUT[c.model], k = c.colors, solid = c.style === 'solid';
  const on = (i: number) => pad.buttons[i] > 0;
  const shape = (pressed: boolean, color = k.pressed) => ({
    fill: pressed ? color : c.style === 'outline' ? 'transparent' : k.button, stroke: pressed ? color : k.border, strokeWidth: 2,
    style: pressed && c.glow ? { filter: `drop-shadow(0 0 7px ${color})` } : undefined,
  });
  const ink = (pressed: boolean) => (pressed ? k.pressedLabel : k.label);
  const face: Xy[] = [[0, 34], [34, 0], [-34, 0], [0, -34]];
  const arm = 'M-11 -13L0 -2L11 -13V-33Q11 -36 8 -36H-8Q-11 -36 -11 -33Z';  // one d-pad arm, pointing up

  const trigger = (i: number, x: number, label: string) => {
    const v = pad.buttons[i], h = 40 * v, id = `kc-${i}`;
    return <g key={i}>
      <clipPath id={id}><rect x={x} y={8} width={92} height={40} rx={12} /></clipPath>
      <rect x={x} y={8} width={92} height={40} rx={12} {...shape(false)} />
      <rect x={x} y={48 - h} width={92} height={h} fill={k.pressed} clipPath={`url(#${id})`} />
      {c.showLabels && <Label x={x + 46} y={28} size={15} color={ink(v > 0.55)}>{label}</Label>}
    </g>;
  };
  const shoulder = (i: number, x: number, label: string) => <g key={i}>
    <rect x={x} y={55} width={112} height={24} rx={12} {...shape(on(i))} />
    {c.showLabels && <Label x={x + 56} y={67} size={13} color={ink(on(i))}>{label}</Label>}
  </g>;
  const thumb = ([x, y]: Xy, ax: number, ay: number, click: number) => {
    const moved = pad.axes[ax] !== 0 || pad.axes[ay] !== 0, hit = on(click);
    return <g key={click}>
      <circle cx={x} cy={y} r={36} fill={c.style === 'outline' ? 'transparent' : solid ? k.body : k.button} fillOpacity={solid ? 1 : 0.55} stroke={moved || hit ? k.pressed : k.border} strokeWidth={2.5} />
      <g transform={`translate(${pad.axes[ax] * 15} ${pad.axes[ay] * 15})`}>
        <circle cx={x} cy={y} r={23} {...shape(hit)} />
        <circle cx={x} cy={y} r={14} fill="none" stroke={hit ? k.pressedLabel : moved ? k.pressed : k.border} strokeWidth={2} />
      </g>
    </g>;
  };

  const around = ([x, y]: Xy, r: number): [number, number, number, number] => [x - r, y - r, r * 2, r * 2];
  const box = (i: number): [number, number, number, number] | undefined => {
    if (i < 4) return around([L.face[0] + face[i][0], L.face[1] + face[i][1]], 18);
    if (i >= 12 && i < 16) { const [dx, dy] = [[0, -1], [0, 1], [-1, 0], [1, 0]][i - 12]; return around([L.dpad[0] + dx * 22, L.dpad[1] + dy * 22], 13); }
    return [[118, 55, 112, 24], [410, 55, 112, 24], [128, 8, 92, 40], [420, 8, 92, 40], around(L.menu[0], 11), around(L.menu[1], 11), around(L.left, 24), around(L.right, 24)][i - 4] as [number, number, number, number] | undefined
      ?? (i === 16 ? around(L.home, 15) : c.model === 'playstation' ? [264, 104, 112, 66] : c.model === 'switch' ? [282, 163, 18, 18] : undefined);
  };

  return <svg viewBox={`0 0 ${CONTROLLER_CANVAS.width} ${CONTROLLER_CANVAS.height}`} className={className} style={{ display: 'block', width: '100%', height: 'auto', opacity: c.opacity }} role="img" aria-label={`Controle ${c.model}`}>
    {trigger(6, 128, L.shoulders[2])}{trigger(7, 420, L.shoulders[3])}
    {shoulder(4, 118, L.shoulders[0])}{shoulder(5, 410, L.shoulders[1])}
    {c.style !== 'minimal' && <path d={BODY} fill={solid ? k.body : 'transparent'} stroke={k.border} strokeWidth={3} />}
    {thumb(L.left, 0, 1, 10)}{thumb(L.right, 2, 3, 11)}
    <g transform={`translate(${L.dpad[0]} ${L.dpad[1]})`}>
      {[12, 15, 13, 14].map((i, n) => <path key={i} d={arm} transform={`rotate(${n * 90})`} {...shape(on(i))} />)}
    </g>
    {face.map(([dx, dy], i) => {
      const x = L.face[0] + dx, y = L.face[1] + dy, hit = on(i);
      return <g key={i}><circle cx={x} cy={y} r={18} {...shape(hit, c.classicFace ? L.faceColors[i] : k.pressed)} />
        {c.showLabels && <Symbol name={L.labels[i]} x={x} y={y} color={hit ? (c.classicFace ? '#101014' : k.pressedLabel) : c.classicFace ? L.faceColors[i] : k.label} />}</g>;
    })}
    {L.menu.map(([x, y], n) => c.model === 'playstation' ? <rect key={n} x={x - 5} y={y - 12} width={10} height={24} rx={5} {...shape(on(8 + n))} />
      : c.model === 'switch' ? <g key={n}><circle cx={x} cy={y} r={10} {...shape(on(8 + n))} /><path d={`M${x - 4.5} ${y}h9${n ? `M${x} ${y - 4.5}v9` : ''}`} stroke={ink(on(8 + n))} strokeWidth={2.2} strokeLinecap="round" /></g>
        : <circle key={n} cx={x} cy={y} r={10} {...shape(on(8 + n))} />)}
    {c.model === 'playstation' && <rect x={264} y={104} width={112} height={66} rx={10} {...shape(on(17))} />}
    {c.model === 'switch' && <rect x={282} y={163} width={18} height={18} rx={4} {...shape(on(17))} />}
    <circle cx={L.home[0]} cy={L.home[1]} r={c.model === 'xbox' ? 17 : 12} {...shape(on(16))} />
    <PadFx fx={c.fx} pad={pad} width={CONTROLLER_CANVAS.width} box={box} />
  </svg>;
}
