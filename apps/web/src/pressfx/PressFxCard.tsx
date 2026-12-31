import { PRESS_EFFECTS, type PressEffect, type PressFx } from '@kash/contracts';
import { Card, Field, Toggle } from '../shell/ui.tsx';

export function PressFxCard({ fx, onChange, note }: { fx: PressFx; onChange: (fx: PressFx) => void; note?: string }) {
  const set = (p: Partial<PressFx>) => onChange({ ...fx, ...p });
  return <Card title="Efeito ao apertar">
    <div role="radiogroup" aria-label="Efeito ao apertar" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {(Object.keys(PRESS_EFFECTS) as PressEffect[]).map(e => <button key={e} role="radio" aria-checked={fx.effect === e} onClick={() => set({ effect: e })}
        className={`rounded-lg border p-3 text-left text-sm ${fx.effect === e ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>
        <span className="block font-medium">{PRESS_EFFECTS[e].name}</span><span className="mt-0.5 block text-xs text-mute">{PRESS_EFFECTS[e].description}</span></button>)}
    </div>
    {fx.effect !== 'none' && <div className="mt-4 grid items-start gap-x-6 gap-y-3 sm:grid-cols-3">
      <label className={`flex items-center gap-2 py-2 text-sm ${fx.mix ? 'opacity-50' : ''}`}><input type="color" disabled={fx.mix} value={fx.color} onChange={e => set({ color: e.target.value.toUpperCase() })} className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-line bg-bg p-0.5" />Cor do efeito</label>
      <Toggle checked={fx.mix} onChange={mix => set({ mix })} label="Cores variadas" />
      <Field label={`Tamanho: ${Math.round(fx.size * 100)}%`}><input type="range" className="w-full accent-accent" min={0.5} max={1.5} step={0.1} value={fx.size} onChange={e => set({ size: Number(e.target.value) })} /></Field>
    </div>}
    {note && fx.effect !== 'none' && <p className="mt-3 text-xs text-mute">{note}</p>}
  </Card>;
}
