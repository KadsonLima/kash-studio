import { useRef, type PointerEvent } from 'react';
import { KEYBOARD_LAYOUTS, KEY_LABELS, KEY_UNIT as U, type KeyLetter, type KeyboardConfig } from '@kash/contracts';
import { Button, Field } from '../shell/ui.tsx';
import { KeyboardView, GAP } from './KeyboardView.tsx';

const NONE: ReadonlySet<string> = new Set();
const clamp = (v: number) => Math.min(1, Math.max(0, Math.round(v * 1000) / 1000));

/** the key, large: the letter follows the pointer */
export function LetterPlace({ id, config: c, src, many, onChange, onAll }: { id: string; config: KeyboardConfig; src?: string; many: boolean; onChange: (l?: KeyLetter) => void; onAll: (l?: KeyLetter) => void }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<{ x: number; y: number; at: KeyLetter } | null>(null);
  const key = KEYBOARD_LAYOUTS[c.layout].keys.find(k => k[0] === id)!, w = key[3] ?? 1, own = c.photos?.keys[id as keyof NonNullable<KeyboardConfig['photos']>['keys']]?.letter;
  /** where the letter is now, also when nobody moved it yet */
  const here = (): KeyLetter => {
    if (own) return own;
    if (c.photos?.look.letter === 'center') return { x: 0.5, y: 0.5, size: 1, angle: 0 };
    const g = box.current!.querySelector<SVGGElement>('[data-letter]')!, b = g.getBBox(), m = g.transform.baseVal.consolidate()!.matrix;
    return { x: clamp((m.e + b.x + b.width / 2 - key[1] * U - GAP / 2) / (w * U - GAP)), y: clamp((m.f - key[2] * U - GAP / 2) / (U - GAP)), size: 1, angle: 0 };
  };
  const by = (at: KeyLetter, dx: number, dy: number) => onChange({ ...at, x: clamp(at.x + dx), y: clamp(at.y + dy) });
  const move = (e: PointerEvent) => {
    const s = from.current; if (!s) return;
    const r = box.current!.getBoundingClientRect();
    by(s.at, (e.clientX - s.x) / r.width * (w * U) / (w * U - GAP), (e.clientY - s.y) / r.height * U / (U - GAP));
  };
  const end = () => { from.current = null; };
  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold">Letra</span><span className="text-xs text-mute">Arraste a letra para onde quiser</span></div>
    <div className="checker flex justify-center rounded-lg p-4">
      <div ref={box} tabIndex={0} role="img" aria-label={`Letra da tecla ${KEY_LABELS[id] ?? id}. Arraste, ou use as setas.`} className="cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing" style={{ width: `min(100%, ${Math.min(420, 190 * w)}px)` }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, at: here() }; }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        onKeyDown={e => { const d = ({ ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] } as Record<string, [number, number]>)[e.key]; if (d) { e.preventDefault(); by(here(), ...d); } }}>
        <KeyboardView only={id} config={{ ...c, mouse: false, fx: { ...c.fx, effect: 'none' } }} down={NONE} artSrc={src} />
      </div>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`Tamanho: ${Math.round((own?.size ?? 1) * 100)}%`}><input type="range" className="w-full accent-accent" min={0.3} max={4} step={0.05} value={own?.size ?? 1} onChange={e => onChange({ ...here(), size: Number(e.target.value) })} /></Field>
      <Field label={`Girar: ${own?.angle ?? 0}°`}><input type="range" className="w-full accent-accent" min={-90} max={90} step={1} value={own?.angle ?? 0} onChange={e => onChange({ ...here(), angle: Number(e.target.value) })} /></Field>
    </div>
    <div className="flex flex-wrap gap-2">{many && <Button size="sm" onClick={() => onAll(here())}>Igual em todas</Button>}{own && <Button size="sm" variant="quiet" onClick={() => onChange()}>Voltar ao lugar</Button>}</div>
  </div>;
}
