import { useEffect, useRef, useState } from 'react';
import { Rnd } from 'react-rnd';
import { Undo2, Redo2, RotateCcw, Save, Upload, Eye, EyeOff, Lock, Unlock, Plus, ChevronUp, ChevronDown, Grid3x3, X, Smartphone } from 'lucide-react';
import { COMPONENT_TYPES, buildPreset, newComponent, type Presentation, type ThemeId, type WidgetComponent, type WidgetDesign } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { useLive } from '../lib/session.tsx';
import { Button, Spinner, useAction } from '../shell/ui.tsx';
import { CopyUrl, useWidget } from '../shell/music.tsx';
import { ComponentBody, WidgetCanvas, isShown, type RenderCtx } from '../widget/Renderer.tsx';
import { sampleState, SAMPLE_PROGRESS } from '../widget/sample.ts';
import { Inspector, TYPE_LABEL } from './Inspector.tsx';
import { isDirty, newId, useEditor, type PreviewMode } from './store.ts';

const GRID = 8;

export default function Editor() {
  const { widget, setWidget } = useWidget();
  const ed = useEditor();
  const { run, busy } = useAction();
  const live = useLive();
  const [fullPreview, setFullPreview] = useState(false);

  useEffect(() => { if (widget) ed.load(widget.draft, true); }, [widget?.overlayUrl]);  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (isDirty(useEditor.getState())) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, []);
  useShortcuts();

  if (!widget || !ed.design) return <Spinner />;
  const d = ed.design;
  const dirty = isDirty(ed);
  const save = () => run('save', async () => { await api('/api/widget/draft', { method: 'PUT', body: d }); ed.set({ savedJson: JSON.stringify(d) }); }, 'Rascunho salvo');
  const publish = () => run('publish', async () => {
    await api('/api/widget/draft', { method: 'PUT', body: d });
    await api('/api/widget/publish', { method: 'POST' });
    ed.set({ savedJson: JSON.stringify(d) });
    setWidget({ ...widget, draft: d, published: d });
  }, 'Publicado. O OBS já mostra o novo visual.');
  const restore = () => confirm('Voltar ao visual original do tema? Suas mudanças neste rascunho serão substituídas (dá para desfazer).') &&
    ed.load(buildPreset((['classic', 'dragao', 'reborn'].includes(d.themeId) ? d.themeId : 'classic') as ThemeId, (d.presentation === 'custom' ? 'full' : d.presentation) as Presentation));

  return <div className="flex h-full flex-col">
    <div className="flex h-12 shrink-0 items-center gap-1.5 border-b border-line bg-rail px-3">
      <Button size="icon" variant="quiet" onClick={ed.undo} disabled={!ed.past.length} aria-label="Desfazer" title="Desfazer (Ctrl+Z)"><Undo2 size={17} /></Button>
      <Button size="icon" variant="quiet" onClick={ed.redo} disabled={!ed.future.length} aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)"><Redo2 size={17} /></Button>
      <Button size="icon" variant="quiet" onClick={restore} aria-label="Restaurar tema" title="Restaurar o original do tema"><RotateCcw size={17} /></Button>
      <span className="mx-1 h-5 w-px bg-line" />
      <select aria-label="Zoom" className="h-8 rounded-md border border-line bg-bg px-2 text-[13px]" value={String(ed.zoom)} onChange={e => ed.set({ zoom: e.target.value === 'fit' ? 'fit' : +e.target.value })}>
        <option value="fit">Ajustar</option>{[0.5, 0.75, 1, 1.5, 2].map(z => <option key={z} value={z}>{z * 100}%</option>)}
      </select>
      <Button size="icon" variant="quiet" onClick={() => ed.set({ snap: !ed.snap })} aria-pressed={ed.snap} title="Encaixar na grade e nas guias" aria-label="Encaixar na grade" className={ed.snap ? 'text-accent' : ''}><Grid3x3 size={17} /></Button>
      <select aria-label="Estado da prévia" className="h-8 rounded-md border border-line bg-bg px-2 text-[13px]" value={ed.preview} onChange={e => ed.set({ preview: e.target.value as PreviewMode })}>
        <option value="playing">Prévia: tocando</option><option value="paused">Prévia: pausado</option><option value="idle">Prévia: fila vazia</option><option value="fallback">Prévia: playlist reserva</option>
      </select>
      <span className="hidden text-xs text-mute lg:inline">{d.canvas.width} × {d.canvas.height}</span>
      <div className="ml-auto flex items-center gap-1.5">
        <Button size="sm" variant="quiet" onClick={() => setFullPreview(true)}><Eye size={15} />Pré-visualizar</Button>
        <CopyUrl url={widget.overlayUrl} label="URL" />
        <Button size="sm" onClick={save} busy={busy === 'save'} disabled={!dirty}><Save size={15} />{dirty ? 'Salvar rascunho' : 'Salvo'}</Button>
        <Button size="sm" variant="primary" onClick={publish} busy={busy === 'publish'}><Upload size={15} />Publicar</Button>
      </div>
    </div>
    <div className="md:hidden flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-mute"><Smartphone /><p>O editor visual precisa de uma tela maior. No celular, use a fila e o player.</p></div>
    <div className="hidden min-h-0 flex-1 md:flex">
      <Layers />
      <Canvas state={ed.preview === 'playing' && live.state?.current ? live.state : sampleState(ed.preview)} />
      <Inspector />
    </div>
    {fullPreview && <PreviewModal design={d} onClose={() => setFullPreview(false)} />}
  </div>;
}

function Layers() {
  const { design, selected, select, edit, editComponent } = useEditor();
  const [adding, setAdding] = useState(false);
  if (!design) return null;
  const list = design.components.map((c, i) => ({ c, i })).reverse();  // top layer first
  const move = (i: number, dir: 1 | -1) => edit(d => { const j = i + dir; if (j < 0 || j >= d.components.length) return; [d.components[i], d.components[j]] = [d.components[j], d.components[i]]; });
  const add = (type: WidgetComponent['type']) => {
    const id = newId(type);
    edit(d => { d.components.push(newComponent((d.themeId as ThemeId) ?? 'classic', type, TYPE_LABEL[type], id)); });
    select(id); setAdding(false);
  };
  return <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-rail" aria-label="Camadas">
    <div className="flex items-center justify-between px-3 py-2.5"><p className="text-[13px] font-semibold">Camadas</p>
      <Button size="sm" variant="quiet" onClick={() => setAdding(!adding)} aria-expanded={adding}><Plus size={15} />Adicionar</Button></div>
    {adding && <div className="mx-2 mb-2 grid grid-cols-1 gap-0.5 rounded-lg border border-line bg-card p-1.5">
      {COMPONENT_TYPES.filter(t => t !== 'video').map(t => <button key={t} onClick={() => add(t)} className="rounded px-2 py-1.5 text-left text-[13px] hover:bg-white/5">{TYPE_LABEL[t]}</button>)}
    </div>}
    <ol className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
      {list.map(({ c, i }) => <li key={c.id}>
        <div className={`group flex h-8 items-center gap-1 rounded-md px-1.5 text-[13px] ${selected === c.id ? 'bg-accent-soft' : 'hover:bg-white/5'}`}>
          <button className={`min-w-0 flex-1 truncate text-left ${c.visible ? '' : 'text-mute line-through'}`} onClick={() => select(c.id)}>{c.name}</button>
          <span className="hidden gap-0.5 group-hover:flex">
            <button aria-label="Subir camada" title="Subir" onClick={() => move(i, 1)} className="text-mute hover:text-ink"><ChevronUp size={14} /></button>
            <button aria-label="Descer camada" title="Descer" onClick={() => move(i, -1)} className="text-mute hover:text-ink"><ChevronDown size={14} /></button>
          </span>
          <button aria-label={c.locked ? 'Desbloquear' : 'Bloquear'} title={c.locked ? 'Desbloquear' : 'Bloquear movimento'} onClick={() => editComponent(c.id, x => { x.locked = !x.locked; })} className={c.locked ? 'text-ink' : 'text-mute/50 hover:text-ink'}>{c.locked ? <Lock size={13} /> : <Unlock size={13} />}</button>
          {c.type !== 'video' && <button aria-label={c.visible ? 'Ocultar' : 'Mostrar'} title={c.visible ? 'Ocultar' : 'Mostrar'} onClick={() => editComponent(c.id, x => { x.visible = !x.visible; })} className="text-mute hover:text-ink">{c.visible ? <Eye size={13} /> : <EyeOff size={13} />}</button>}
        </div>
      </li>)}
    </ol>
  </aside>;
}

interface Guide { v?: number; h?: number }

function Canvas({ state }: { state: RenderCtx['state'] }) {
  const { design, selected, select, editComponent, zoom, snap } = useEditor();
  const live = useLive();
  const wrap = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const [guides, setGuides] = useState<Guide[]>([]);
  useEffect(() => {
    if (!wrap.current || !design) return;
    const ro = new ResizeObserver(([e]) => setFit(Math.min(2, (e.contentRect.width - 64) / design.canvas.width, (e.contentRect.height - 64) / design.canvas.height)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [design?.canvas.width, design?.canvas.height]);
  if (!design) return null;
  const z = zoom === 'fit' ? Math.max(0.1, fit) : zoom;
  const ctx: RenderCtx = { design, state, progress: state === live.state ? live.progress : SAMPLE_PROGRESS, notices: [], assetBase: '/media/', editor: true };

  // alignment guides: canvas edges/center and other components' edges/centers, 6 screen px tolerance
  const snapTo = (c: WidgetComponent, x: number, y: number) => {
    const tol = 6 / z, xs = [0, design.canvas.width / 2, design.canvas.width], ys = [0, design.canvas.height / 2, design.canvas.height];
    for (const o of design.components) if (o.id !== c.id && o.visible) { xs.push(o.x, o.x + o.w / 2, o.x + o.w); ys.push(o.y, o.y + o.h / 2, o.y + o.h); }
    const found: Guide[] = [];
    let nx = x, ny = y;
    for (const [off, line] of [0, c.w / 2, c.w].flatMap(off => xs.map(l => [off, l] as const))) if (Math.abs(x + off - line) < tol) { nx = line - off; found.push({ v: line }); break; }
    for (const [off, line] of [0, c.h / 2, c.h].flatMap(off => ys.map(l => [off, l] as const))) if (Math.abs(y + off - line) < tol) { ny = line - off; found.push({ h: line }); break; }
    if (!found.some(g => g.v !== undefined) && snap) nx = Math.round(x / GRID) * GRID;
    if (!found.some(g => g.h !== undefined) && snap) ny = Math.round(y / GRID) * GRID;
    return { x: Math.round(nx), y: Math.round(ny), found };
  };

  return <div ref={wrap} className="checker relative min-w-0 flex-1 overflow-auto" onPointerDown={e => { if (e.target === e.currentTarget) select(null); }}>
    <div className="grid min-h-full min-w-full place-items-center p-8" onPointerDown={e => { if (e.target === e.currentTarget) select(null); }}>
      <div style={{ width: design.canvas.width * z, height: design.canvas.height * z }} className="relative">
        <div style={{ width: design.canvas.width, height: design.canvas.height, transform: `scale(${z})`, transformOrigin: '0 0' }}
          className="relative outline outline-1 outline-white/15" onPointerDown={e => { if (e.target === e.currentTarget) select(null); }}>
          {design.components.map((c, i) => {
            if (!c.visible) return null;
            const dim = !isShown(c, state);  // e.g. "only when idle" while previewing "playing": faded but editable
            const sel = selected === c.id;
            return <Rnd key={c.id} scale={z} size={{ width: c.w, height: c.h }} position={{ x: c.x, y: c.y }}
              minWidth={c.type === 'video' ? 200 : 4} minHeight={c.type === 'video' ? 200 : 2}
              disableDragging={c.locked} enableResizing={!c.locked && sel} resizeGrid={snap ? [GRID, GRID] : [1, 1]}
              style={{ zIndex: i + 1, opacity: dim ? 0.3 : 1 }}
              onMouseDown={() => select(c.id)} onTouchStart={() => select(c.id)}
              onDrag={(_, p) => { if (snap) setGuides(snapTo(c, p.x, p.y).found); }}
              onDragStop={(_, p) => { setGuides([]); const s = snap ? snapTo(c, p.x, p.y) : { x: Math.round(p.x), y: Math.round(p.y) }; if (s.x !== c.x || s.y !== c.y) editComponent(c.id, x => { x.x = s.x; x.y = s.y; }); }}
              onResizeStop={(_, __, el, ___, p) => editComponent(c.id, x => { x.w = Math.round(el.offsetWidth); x.h = Math.round(el.offsetHeight); x.x = Math.round(p.x); x.y = Math.round(p.y); })}
              resizeHandleClasses={Object.fromEntries(['top', 'right', 'bottom', 'left', 'topRight', 'bottomRight', 'bottomLeft', 'topLeft'].map(k => [k, 'kash-handle']))}>
              <div style={{ position: 'absolute', inset: 0, opacity: c.opacity, transform: c.rotation ? `rotate(${c.rotation}deg)` : undefined, pointerEvents: 'none' }}><ComponentBody c={c} ctx={ctx} /></div>
              <div className={`absolute inset-0 ${sel ? 'outline outline-2 outline-[#9146FF]' : 'hover:outline hover:outline-1 hover:outline-[#9146FF]/60'} ${c.locked ? 'cursor-not-allowed' : 'cursor-move'}`} style={{ outlineOffset: 0 }} />
            </Rnd>;
          })}
          {guides.map((g, i) => g.v !== undefined
            ? <div key={i} className="pointer-events-none absolute top-0 bottom-0 z-[999] w-px bg-[#FF4FD8]" style={{ left: g.v }} />
            : <div key={i} className="pointer-events-none absolute right-0 left-0 z-[999] h-px bg-[#FF4FD8]" style={{ top: g.h }} />)}
        </div>
      </div>
    </div>
    <style>{`.kash-handle { width: ${10 / z}px !important; height: ${10 / z}px !important; background: #fff; border: ${1.5 / z}px solid #9146FF; border-radius: 2px; }
      .kash-handle:not([class*=Right]):not([class*=Left]) { left: 50% !important; transform: translateX(-50%); }
      .kash-handle[class]{ z-index: 10 }`}</style>
  </div>;
}

function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable) return;
      const s = useEditor.getState(), c = s.design?.components.find(x => x.id === s.selected);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? s.redo() : s.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); s.redo(); return; }
      if (e.key === 'Escape') return s.select(null);
      if (!c) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && c.type !== 'video') { e.preventDefault(); s.edit(d => { d.components = d.components.filter(x => x.id !== c.id); }); s.select(null); return; }
      if (mod && e.key.toLowerCase() === 'd' && c.type !== 'video') {
        e.preventDefault();
        const id = newId(c.type);
        s.edit(d => { d.components.splice(d.components.findIndex(x => x.id === c.id) + 1, 0, { ...structuredClone(c), id, name: `${c.name} (cópia)`, x: c.x + 16, y: c.y + 16 }); });
        s.select(id); return;
      }
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      if ((dx || dy) && !c.locked) { e.preventDefault(); s.editComponent(c.id, x => { x.x += dx; x.y += dy; }, 'nudge'); }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
}

function PreviewModal({ design, onClose }: { design: WidgetDesign; onClose: () => void }) {
  const [mode, setMode] = useState<PreviewMode>('playing');
  const [pos, setPos] = useState(60);
  const [notices, setNotices] = useState<{ id: number; kind: 'success' | 'error'; text: string }[]>([]);
  useEffect(() => {
    const t = setInterval(() => setPos(p => (p + 0.5) % 229), 500);
    const n = setInterval(() => setNotices([{ id: Date.now(), kind: 'success', text: '🎵 @LunaFPS pediu: Bohemian Rhapsody' }]), 6000);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => { clearInterval(t); clearInterval(n); removeEventListener('keydown', esc); };
  }, [onClose]);
  const scale = Math.min(1, (innerWidth - 80) / design.canvas.width, (innerHeight - 160) / design.canvas.height);
  return <div role="dialog" aria-modal="true" aria-label="Pré-visualização" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#05050a]/95 p-6">
    <div className="flex items-center gap-2">
      {(['playing', 'paused', 'idle', 'fallback'] as const).map(m => <Button key={m} size="sm" variant={mode === m ? 'primary' : 'ghost'} onClick={() => setMode(m)}>{{ playing: 'Tocando', paused: 'Pausado', idle: 'Fila vazia', fallback: 'Playlist reserva' }[m]}</Button>)}
      <Button size="icon" variant="quiet" onClick={onClose} aria-label="Fechar"><X size={18} /></Button>
    </div>
    <div className="checker rounded-lg" style={{ width: design.canvas.width * scale, height: design.canvas.height * scale }}>
      <WidgetCanvas scale={scale} ctx={{ design, state: sampleState(mode), progress: { position: pos, duration: 229 }, notices, assetBase: '/media/' }} />
    </div>
    <p className="text-sm text-mute">Dados de exemplo. No OBS, o player do YouTube ocupa o lugar da capa.</p>
  </div>;
}
