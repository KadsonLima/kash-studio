import { useEffect, useState, type ReactNode } from 'react';
import { PALETTE_KEYS, resolveColor, type Color, type WidgetDesign } from '@kash/contracts';

export const PALETTE_LABEL: Record<string, string> = { accent: 'Destaque', accent2: 'Destaque 2', text: 'Texto', dim: 'Texto suave', bg: 'Fundo', surface: 'Superfície' };

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex min-h-8 items-center gap-2"><span className="w-24 shrink-0 text-xs text-mute">{label}</span><div className="flex min-w-0 flex-1 items-center gap-1.5">{children}</div></div>;
}

export function Section({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return <details open={open} className="border-b border-line px-3 py-2 [&_summary::-webkit-details-marker]:hidden">
    <summary className="cursor-pointer py-1.5 text-[13px] font-semibold select-none">{title}</summary>
    <div className="space-y-1.5 pb-2">{children}</div>
  </details>;
}

const small = 'h-8 w-full min-w-0 rounded-md border border-line bg-bg px-2 text-[13px] outline-none focus:border-accent';

/** numeric input that edits on change but keeps whatever the user is typing until it is a number */
export function Num({ value, onChange, min, max, step = 1, suffix, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string; label: string }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(Math.round(value * 100) / 100)), [value]);
  return <div className="relative min-w-0 flex-1">
    <input aria-label={label} className={`${small} ${suffix ? 'pr-6' : ''}`} inputMode="decimal" value={txt}
      onChange={e => { setTxt(e.target.value); const n = Number(e.target.value.replace(',', '.')); if (e.target.value !== '' && Number.isFinite(n)) onChange(clamp(n, min, max)); }}
      onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onChange(clamp(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1), min, max)); } }}
      onBlur={() => setTxt(String(value))} />
    {suffix && <span className="pointer-events-none absolute top-1.5 right-2 text-xs text-mute">{suffix}</span>}
  </div>;
}
const clamp = (n: number, min = -Infinity, max = Infinity) => Math.min(max, Math.max(min, n));

export function Txt({ value, onChange, label, max = 120 }: { value: string; onChange: (v: string) => void; label: string; max?: number }) {
  return <input aria-label={label} className={small} value={value} maxLength={max} onChange={e => onChange(e.target.value)} />;
}

export function Sel<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return <select aria-label={label} className={small} value={String(value)} onChange={e => onChange(options.find(o => String(o[0]) === e.target.value)![0])}>
    {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
  </select>;
}

export function Check({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return <label className="flex cursor-pointer items-center gap-2 text-[13px]"><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} className="accent-[#9146FF]" />{label}</label>;
}

/** a palette reference ($accent…) or a fixed hex; transparent allowed where it makes sense */
export function ColorField({ value, onChange, palette, label, allowTransparent }: { value: Color; onChange: (c: Color) => void; palette: WidgetDesign['palette']; label: string; allowTransparent?: boolean }) {
  const isRef = value.startsWith('$');
  const hex = value === 'transparent' ? '#000000' : resolveColor(value, palette).slice(0, 7);
  return <div className="flex min-w-0 flex-1 items-center gap-1.5">
    <input type="color" aria-label={label} value={hex} disabled={value === 'transparent'} onChange={e => onChange(e.target.value.toUpperCase() as Color)}
      className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-line bg-bg p-0.5 disabled:opacity-30" />
    <select aria-label={`${label}: origem`} className={small} value={isRef ? value : value === 'transparent' ? 'transparent' : 'custom'}
      onChange={e => onChange((e.target.value === 'custom' ? hex.toUpperCase() : e.target.value) as Color)}>
      {PALETTE_KEYS.map(k => <option key={k} value={`$${k}`}>Paleta: {PALETTE_LABEL[k]}</option>)}
      <option value="custom">{isRef || value === 'transparent' ? 'Cor própria' : value}</option>
      {allowTransparent && <option value="transparent">Transparente</option>}
    </select>
  </div>;
}
