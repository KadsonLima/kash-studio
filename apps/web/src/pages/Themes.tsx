import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Brush, Upload, Save, Copy, Trash2, Pencil } from 'lucide-react';
import { PRESENTATIONS, THEMES, THEME_IDS, buildPreset, type Presentation, type ThemeId, type WidgetDesign } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { Button, Card, Empty, Input, PageHeader, Pill, useAction } from '../shell/ui.tsx';
import { WidgetPreview, useWidget } from '../shell/music.tsx';
import { sampleState, SAMPLE_PROGRESS } from '../widget/sample.ts';

interface Saved { id: string; name: string; data: WidgetDesign; updatedAt: string }

export default function Themes() {
  const nav = useNavigate();
  const { widget, reload } = useWidget();
  const { run, busy } = useAction();
  const [mode, setMode] = useState<Record<string, Presentation>>({});
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [name, setName] = useState('');
  const loadSaved = () => api<Saved[]>('/api/designs').then(setSaved);
  useEffect(() => { void loadSaved(); }, []);

  const toDraft = (d: WidgetDesign, publish: boolean) => run(`apply-${d.themeId}-${publish}`, async () => {
    await api('/api/widget/draft', { method: 'PUT', body: d });
    if (publish) { await api('/api/widget/publish', { method: 'POST' }); await reload(); }
    else nav('/music/editor');
  }, publish ? 'Tema publicado. O OBS já mostra o novo visual.' : undefined);

  return <>
    <PageHeader title="Temas" sub="Cada tema é um ponto de partida. Aplique, ajuste no editor e salve quantas versões quiser." />
    <div className="grid gap-5 lg:grid-cols-3">
      {THEME_IDS.map(id => {
        const m = mode[id] ?? 'full';
        const d = buildPreset(id as ThemeId, m);
        const active = widget?.published.themeId === id;
        return <article key={id} className="flex flex-col overflow-hidden rounded-xl border border-line bg-card">
          <div className="checker flex min-h-56 items-center p-4"><WidgetPreview className="w-full" design={d} state={sampleState()} progress={SAMPLE_PROGRESS} /></div>
          <div className="flex flex-1 flex-col gap-3 p-4">
            <div className="flex items-center justify-between"><h2 className="wide text-lg font-bold">{THEMES[id as ThemeId].name}</h2>{active && <Pill tone="ok">Em uso</Pill>}</div>
            <p className="text-sm text-mute">{THEMES[id as ThemeId].description}</p>
            <div role="radiogroup" aria-label="Modo de apresentação" className="flex rounded-lg border border-line p-0.5">
              {(Object.keys(PRESENTATIONS) as Presentation[]).map(p => <button key={p} role="radio" aria-checked={m === p} onClick={() => setMode(x => ({ ...x, [id]: p }))}
                className={`flex-1 rounded-md py-1 text-xs ${m === p ? 'bg-bg text-ink' : 'text-mute hover:text-ink'}`}>{PRESENTATIONS[p]}</button>)}
            </div>
            <div className="mt-auto flex gap-2">
              <Button className="flex-1 justify-center" onClick={() => toDraft(d, false)}><Brush size={15} />Personalizar</Button>
              <Button variant="primary" className="flex-1 justify-center" busy={busy === `apply-${id}-true`} onClick={() => toDraft(d, true)}><Upload size={15} />Aplicar</Button>
            </div>
          </div>
        </article>;
      })}
    </div>
    <p className="mt-3 text-xs text-mute">Compacto e Minimalista mantêm o player do YouTube visível (mínimo 200 × 200), como exigem as regras do YouTube.</p>

    <Card className="mt-8" title="Minhas personalizações">
      <form className="mb-4 flex flex-col gap-2 sm:flex-row" onSubmit={e => { e.preventDefault(); if (widget && name.trim()) void run('save', async () => { await api('/api/designs', { body: { name, data: widget.draft } }); setName(''); await loadSaved(); }, 'Personalização salva'); }}>
        <Input value={name} onChange={e => setName(e.target.value)} placeholder="Nome, ex.: Live de sexta" maxLength={60} aria-label="Nome da personalização" />
        <Button busy={busy === 'save'} disabled={!name.trim()}><Save size={15} />Salvar o rascunho atual</Button>
      </form>
      {!saved ? null : !saved.length ? <Empty icon={<Save size={26} />} title="Nenhuma personalização salva">Salve o rascunho do editor para alternar entre visuais diferentes depois.</Empty> :
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{saved.map(s => <li key={s.id} className="rounded-lg border border-line p-3">
          <div className="checker mb-3 rounded p-2"><WidgetPreview design={s.data} state={sampleState()} progress={SAMPLE_PROGRESS} /></div>
          <p className="truncate font-medium">{s.name}</p>
          <p className="text-xs text-mute">{THEMES[s.data.themeId as ThemeId]?.name ?? 'Personalizado'} · {new Date(s.updatedAt).toLocaleDateString('pt-BR')}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Button size="sm" variant="primary" onClick={() => toDraft(s.data, false)}><Brush size={14} />Abrir</Button>
            <Button size="sm" variant="quiet" onClick={() => toDraft(s.data, true)}><Upload size={14} />Publicar</Button>
            <Button size="sm" variant="quiet" aria-label="Renomear" onClick={() => { const n = prompt('Novo nome', s.name)?.trim(); if (n) void run('ren', () => api(`/api/designs/${s.id}`, { method: 'PUT', body: { name: n } }).then(loadSaved)); }}><Pencil size={14} /></Button>
            <Button size="sm" variant="quiet" aria-label="Duplicar" onClick={() => run('dup', () => api('/api/designs', { body: { name: `${s.name} (cópia)`.slice(0, 60), data: s.data } }).then(loadSaved))}><Copy size={14} /></Button>
            <Button size="sm" variant="quiet" aria-label="Excluir" onClick={() => confirm(`Excluir "${s.name}"?`) && run('del', () => api(`/api/designs/${s.id}`, { method: 'DELETE' }).then(loadSaved))}><Trash2 size={14} /></Button>
          </div>
        </li>)}</ul>}
    </Card>
  </>;
}
