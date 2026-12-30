import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Brush, Upload, Save, Copy, Trash2, Pencil } from 'lucide-react';
import { PRESENTATIONS, PRESENTATION_IDS, THEMES, THEME_IDS, asPresentation, asThemeId, buildPreset, type Presentation, type ThemeId, type WidgetDesign } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { Button, Card, Empty, Input, PageHeader, Pill, Spinner, useAction } from '../shell/ui.tsx';
import { WidgetPreview, useWidget } from '../shell/music.tsx';
import { sampleState, SAMPLE_PROGRESS } from '../widget/sample.ts';

interface Saved { id: string; name: string; data: WidgetDesign; updatedAt: string }

export default function Themes() {
  const nav = useNavigate();
  const { widget, reload } = useWidget();
  const { run, busy } = useAction();
  const [picked, setPicked] = useState<{ theme?: ThemeId; shape?: Presentation }>({});
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [name, setName] = useState('');
  const loadSaved = () => api<Saved[]>('/api/designs').then(setSaved);
  useEffect(() => { void loadSaved(); }, []);

  const toDraft = (d: WidgetDesign, publish: boolean) => run(`apply-${d.themeId}-${publish}`, async () => {
    await api('/api/widget/draft', { method: 'PUT', body: d });
    if (publish) { await api('/api/widget/publish', { method: 'POST' }); await reload(); }
    else nav('/music/editor');
  }, publish ? 'Tema publicado. O OBS já mostra o novo visual.' : undefined);

  // starts on what is live now
  const theme = picked.theme ?? asThemeId(widget?.published.themeId ?? ''), shape = picked.shape ?? asPresentation(widget?.published.presentation ?? '');
  const design = buildPreset(theme, shape), { width, height } = design.canvas;
  const now = widget?.published;
  const resized = !!now && (now.canvas.width !== width || now.canvas.height !== height);

  return <>
    <PageHeader title="Temas" sub="Escolha um formato e uma cor: qualquer combinação funciona. Depois ajuste no editor, se quiser." />
    {!widget ? <Spinner /> : <>
      <section className="overflow-hidden rounded-xl border border-line bg-card" aria-label="Visual escolhido">
        <div className="checker flex min-h-72 items-center justify-center p-5"><div className="w-full" style={{ maxWidth: Math.min(width, (420 / height) * width) }}><WidgetPreview design={design} state={sampleState()} progress={SAMPLE_PROGRESS} /></div></div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line p-4">
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="wide flex items-center gap-2 text-lg font-bold">{PRESENTATIONS[shape].name} · {THEMES[theme].name}{now?.themeId === theme && now.presentation === shape && <Pill tone="ok">Em uso</Pill>}</h2>
            <p className="text-sm text-mute">Tamanho no OBS: <b className="text-ink">{width} × {height}</b>{resized && '. É diferente do atual: depois de aplicar, mude a largura e a altura da fonte no OBS.'}</p>
          </div>
          <Button onClick={() => toDraft(design, false)}><Brush size={15} />Personalizar</Button>
          <Button variant="primary" busy={busy === `apply-${theme}-true`} onClick={() => toDraft(design, true)}><Upload size={15} />Aplicar</Button>
        </div>
      </section>

      <h2 className="mt-8 mb-3 font-semibold">Cor</h2>
      <div role="radiogroup" aria-label="Tema de cor" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {THEME_IDS.map(id => <button key={id} role="radio" aria-checked={theme === id} title={THEMES[id].description} onClick={() => setPicked(x => ({ ...x, theme: id }))}
          className={`flex items-center gap-3 rounded-lg border p-2.5 text-left text-sm ${theme === id ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>
          <span className="flex h-7 w-12 shrink-0 overflow-hidden rounded border border-line" aria-hidden="true">{(['bg', 'surface', 'accent'] as const).map(k => <i key={k} className="flex-1" style={{ background: THEMES[id].palette[k] }} />)}</span>
          {THEMES[id].name}
        </button>)}
      </div>

      <h2 className="mt-8 mb-3 font-semibold">Formato</h2>
      <div role="radiogroup" aria-label="Formato do widget" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PRESENTATION_IDS.map(p => { const d = buildPreset(theme, p); return <button key={p} role="radio" aria-checked={shape === p} onClick={() => setPicked(x => ({ ...x, shape: p }))}
          className={`flex flex-col overflow-hidden rounded-xl border bg-card text-left ${shape === p ? 'border-accent' : 'border-line hover:border-mute'}`}>
          <span className="checker flex h-52 w-full items-center justify-center p-3"><span className="block w-full" style={{ maxWidth: (184 / d.canvas.height) * d.canvas.width }}><WidgetPreview design={d} state={sampleState()} progress={SAMPLE_PROGRESS} /></span></span>
          <span className="p-3"><b className="block">{PRESENTATIONS[p].name}</b><span className="text-sm text-mute">{PRESENTATIONS[p].description}</span></span>
        </button>; })}
      </div>
    </>}
    <p className="mt-3 text-xs text-mute">Todos mantêm o vídeo do YouTube visível, com no mínimo 200 × 200, como exigem as regras do YouTube.</p>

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
