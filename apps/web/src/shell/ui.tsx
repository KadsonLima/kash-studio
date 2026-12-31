import { createContext, useCallback, useContext, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';

type Variant = 'primary' | 'ghost' | 'danger' | 'quiet';
const V: Record<Variant, string> = {
  primary: 'bg-accent font-semibold text-on-accent hover:bg-[#ffdf4d] disabled:opacity-50',
  ghost: 'border border-line bg-card hover:border-[#3b5747] hover:bg-[#1a2b22] disabled:opacity-50',
  danger: 'border border-live/40 text-live hover:bg-live/10 disabled:opacity-50',
  quiet: 'text-mute hover:text-ink hover:bg-white/5 disabled:opacity-40',
};

export function Button({ variant = 'ghost', size = 'md', busy, className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'icon'; busy?: boolean }) {
  const sz = size === 'sm' ? 'h-8 px-3 text-[13px]' : size === 'icon' ? 'h-9 w-9 justify-center' : 'h-10 px-4 text-sm';
  return <button {...p} disabled={p.disabled || busy} className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors cursor-pointer disabled:cursor-not-allowed ${sz} ${V[variant]} ${className}`}>
    {busy && <Loader2 size={15} className="animate-spin" />}{children}
  </button>;
}

export function Card({ className = '', children, title, action }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return <section className={`rounded-xl border border-line bg-card ${className}`}>
    {title && <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-1"><h2 className="text-[15px] font-semibold">{title}</h2>{action}</header>}
    <div className="p-4">{children}</div>
  </section>;
}

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div><h1 className="display text-3xl md:text-[34px]">{title}</h1>{sub && <p className="mt-2 max-w-2xl text-mute">{sub}</p>}</div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </div>;
}

export const inputCls = 'h-10 w-full rounded-lg border border-line bg-bg px-3 text-sm outline-none placeholder:text-mute/60 focus:border-accent';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-mute">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-mute/80">{hint}</span>}</label>;
}
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${inputCls} ${p.className ?? ''}`} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${inputCls} ${p.className ?? ''}`} />;

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: string; disabled?: boolean }) {
  return <label className={`flex items-start justify-between gap-4 py-2 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
    <span><span className="block text-sm">{label}</span>{hint && <span className="block text-xs text-mute">{hint}</span>}</span>
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-brand' : 'bg-line'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  </label>;
}

export const Pill = ({ tone = 'mute', children }: { tone?: 'ok' | 'live' | 'mute' | 'accent'; children: ReactNode }) => {
  const t = { ok: 'bg-ok/12 text-ok', live: 'bg-live/12 text-live', mute: 'bg-white/6 text-mute', accent: 'bg-accent-soft text-accent' }[tone];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
};

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line px-6 py-12 text-center">
    <div className="text-mute">{icon}</div><p className="font-medium">{title}</p>{children && <div className="max-w-md text-sm text-mute">{children}</div>}
  </div>;
}

export const Spinner = () => <div className="grid place-items-center py-20 text-mute"><Loader2 className="animate-spin" /></div>;

// ───────── toasts ─────────
type Toast = { id: number; kind: 'ok' | 'error'; text: string };
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setList(l => [...l.slice(-3), { id, kind, text }]);
    setTimeout(() => setList(l => l.filter(t => t.id !== id)), Math.max(kind === 'error' ? 6000 : 3000, text.length * 70));
  }, []);
  return <ToastCtx.Provider value={push}>
    {children}
    <div className="fixed right-4 bottom-4 z-50 flex flex-col gap-2" role="status" aria-live="polite">
      {list.map(t => <div key={t.id} className={`flex max-w-sm items-start gap-2 rounded-lg border px-3.5 py-2.5 text-sm shadow-xl ${t.kind === 'ok' ? 'border-ok/30 bg-[#12201b]' : 'border-live/30 bg-[#24141a]'}`}>
        {t.kind === 'ok' ? <CheckCircle2 size={17} className="mt-px shrink-0 text-ok" /> : <AlertTriangle size={17} className="mt-px shrink-0 text-live" />}{t.text}
      </div>)}
    </div>
  </ToastCtx.Provider>;
}

/** wraps an async action with error toast + busy flag */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async <T,>(key: string, fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(key);
    try { const r = await fn(); if (ok) toast('ok', ok); return r; }
    catch (e) { toast('error', e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  }, [toast]);
  return { busy, run };
}
