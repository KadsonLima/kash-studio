import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ClipboardPaste, CopyPlus, Trash2, RotateCcw, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal } from 'lucide-react';
import { ANIMATIONS, FONTS, PALETTE_KEYS, PRESENTATIONS, PRESENTATION_IDS, asPresentation, asThemeId, buildPreset, type ComponentType, type WidgetComponent, type WidgetDesign } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { useEditor, newId } from './store.ts';
import { Check, ColorField, Num, PALETTE_LABEL, Row, Section, Sel, Txt } from './fields.tsx';

export const TYPE_LABEL: Record<ComponentType, string> = {
  panel: 'Fundo / moldura', video: 'Player de vídeo', cover: 'Capa', status: 'Indicador de reprodução', title: 'Título', artist: 'Artista',
  requester: 'Solicitante', progress: 'Barra de progresso', time: 'Tempo', votes: 'Votos para pular', queueCount: 'Músicas na fila',
  upNext: 'Próximas músicas', ranking: 'Ranking', lyrics: 'Letra sincronizada', commands: 'Comandos do chat', notifications: 'Notificações',
  image: 'Imagem / avatar / logo', text: 'Texto personalizado', avatar: 'Inicial de quem pediu', requesterStats: 'Pedidos e posição',
};
const NO_TEXT: ComponentType[] = ['panel', 'video', 'cover', 'image', 'progress'];
const ANIM_LABEL: Record<string, string> = { none: 'Nenhuma', fade: 'Surgir', 'slide-up': 'Subir', 'slide-left': 'Deslizar', zoom: 'Zoom' };

export function Inspector() {
  const { design, selected } = useEditor();
  if (!design) return null;
  const c = design.components.find(x => x.id === selected);
  return <aside className="w-72 shrink-0 overflow-y-auto border-l border-line bg-rail" aria-label="Propriedades">
    {c ? <ComponentProps c={c} design={design} /> : <DesignProps design={design} />}
  </aside>;
}

function DesignProps({ design }: { design: WidgetDesign }) {
  const edit = useEditor(s => s.edit);
  const sizes: [string, string][] = [...PRESENTATION_IDS.map((p): [string, string] => { const { width, height } = buildPreset('classic', p).canvas; return [`${width}x${height}`, `${width} × ${height} (${PRESENTATIONS[p].name})`]; }), ['1280x720', '1280 × 720'], ['1920x1080', '1920 × 1080']];
  const cur = `${design.canvas.width}x${design.canvas.height}`;
  return <>
    <div className="border-b border-line px-3 py-3"><p className="text-sm font-semibold">Widget</p><p className="text-xs text-mute">Selecione um componente no canvas ou nas camadas para editar.</p></div>
    <Section title="Paleta">
      <p className="pb-1 text-xs text-mute">Componentes que usam a paleta mudam juntos.</p>
      {PALETTE_KEYS.map(k => <Row key={k} label={PALETTE_LABEL[k]}>
        <input type="color" aria-label={PALETTE_LABEL[k]} value={design.palette[k].slice(0, 7)} onChange={e => edit(d => { d.palette[k] = e.target.value.toUpperCase(); }, `pal-${k}`)} className="h-8 w-8 cursor-pointer rounded-md border border-line bg-bg p-0.5" />
        <Txt label={`${PALETTE_LABEL[k]} hex`} value={design.palette[k]} onChange={v => /^#[0-9a-fA-F]{6}$/.test(v) && edit(d => { d.palette[k] = v.toUpperCase(); }, `pal-${k}`)} max={7} />
      </Row>)}
    </Section>
    <Section title="Tamanho do canvas">
      <Row label="Predefinido"><Sel label="Tamanho" value={sizes.some(s => s[0] === cur) ? cur : 'custom'} options={[...sizes, ['custom', 'Personalizado']]}
        onChange={v => v !== 'custom' && edit(d => { const [w, h] = v.split('x').map(Number); d.canvas = { width: w, height: h }; })} /></Row>
      <Row label="L × A"><Num label="Largura do canvas" value={design.canvas.width} min={200} max={3840} onChange={v => edit(d => { d.canvas.width = Math.round(v); }, 'cw')} /><Num label="Altura do canvas" value={design.canvas.height} min={200} max={2160} onChange={v => edit(d => { d.canvas.height = Math.round(v); }, 'ch')} /></Row>
      <p className="text-xs text-mute">Use o mesmo tamanho na fonte de navegador do OBS.</p>
    </Section>
    <Section title="Estados">
      <Check label="Esconder o widget com a fila vazia" value={design.states.hideWhenIdle} onChange={v => edit(d => { d.states.hideWhenIdle = v; })} />
      <Row label="Título vazio"><Txt label="Título com fila vazia" value={design.states.idleTitle} onChange={v => edit(d => { d.states.idleTitle = v; }, 'it')} /></Row>
      <Row label="Subtítulo vazio"><Txt label="Subtítulo com fila vazia" value={design.states.idleSubtitle} onChange={v => edit(d => { d.states.idleSubtitle = v; }, 'is')} /></Row>
      <p className="text-xs text-mute">Cada componente também pode aparecer só tocando ou só com a fila vazia (aba Exibição).</p>
    </Section>
  </>;
}

function ComponentProps({ c, design }: { c: WidgetComponent; design: WidgetDesign }) {
  const { editComponent: ec, edit, select, styleClipboard, set } = useEditor();
  const p = design.palette;
  const up = (fn: (c: WidgetComponent) => void, merge?: string) => ec(c.id, fn, merge);
  const isVideo = c.type === 'video';
  const minSide = isVideo ? 200 : 1;
  const align = (k: 'l' | 'cx' | 'r' | 't' | 'cy' | 'b') => up(x => {
    const W = design.canvas.width, H = design.canvas.height;
    if (k === 'l') x.x = 0; if (k === 'cx') x.x = Math.round((W - x.w) / 2); if (k === 'r') x.x = W - x.w;
    if (k === 't') x.y = 0; if (k === 'cy') x.y = Math.round((H - x.h) / 2); if (k === 'b') x.y = H - x.h;
  });
  const restore = () => {
    const preset = buildPreset(asThemeId(design.themeId), asPresentation(design.presentation));
    const orig = preset.components.find(x => x.id === c.id) ?? preset.components.find(x => x.type === c.type);
    if (orig) up(x => { Object.assign(x, { ...orig, id: x.id, name: x.name }); });
  };

  return <>
    <div className="border-b border-line px-3 py-3">
      <input aria-label="Nome do componente" className="w-full rounded bg-transparent text-sm font-semibold outline-none focus:bg-bg" value={c.name} maxLength={60} onChange={e => up(x => { x.name = e.target.value || TYPE_LABEL[x.type]; }, 'name')} />
      <p className="text-xs text-mute">{TYPE_LABEL[c.type]}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        <Icon label="Copiar estilo" onClick={() => set({ styleClipboard: { box: structuredClone(c.box), text: structuredClone(c.text) } })}><Copy size={14} /></Icon>
        <Icon label="Colar estilo" disabled={!styleClipboard} onClick={() => styleClipboard && up(x => { x.box = structuredClone(styleClipboard.box); x.text = structuredClone(styleClipboard.text); })}><ClipboardPaste size={14} /></Icon>
        <Icon label="Restaurar o original do tema" onClick={restore}><RotateCcw size={14} /></Icon>
        {!isVideo && <Icon label="Duplicar (Ctrl+D)" onClick={() => { const id = newId(c.type); edit(d => { const i = d.components.findIndex(x => x.id === c.id); d.components.splice(i + 1, 0, { ...structuredClone(c), id, name: `${c.name} (cópia)`, x: c.x + 16, y: c.y + 16 }); }); select(id); }}><CopyPlus size={14} /></Icon>}
        {!isVideo && <Icon label="Excluir (Delete)" onClick={() => { edit(d => { d.components = d.components.filter(x => x.id !== c.id); }); select(null); }}><Trash2 size={14} /></Icon>}
      </div>
    </div>

    <Section title="Posição e tamanho">
      <Row label="X / Y"><Num label="X" value={c.x} onChange={v => up(x => { x.x = Math.round(v); }, 'x')} /><Num label="Y" value={c.y} onChange={v => up(x => { x.y = Math.round(v); }, 'y')} /></Row>
      <Row label="Largura / alt."><Num label="Largura" value={c.w} min={minSide} onChange={v => up(x => { x.w = Math.round(v); }, 'w')} /><Num label="Altura" value={c.h} min={minSide} onChange={v => up(x => { x.h = Math.round(v); }, 'h')} /></Row>
      <Row label="Rotação"><Num label="Rotação" value={c.rotation} min={-360} max={360} suffix="°" onChange={v => up(x => { x.rotation = v; }, 'rot')} /></Row>
      <Row label="Opacidade"><input aria-label="Opacidade" type="range" min={0} max={1} step={0.05} value={c.opacity} disabled={isVideo} onChange={e => up(x => { x.opacity = +e.target.value; }, 'op')} className="w-full accent-[#9146FF]" /><span className="w-9 text-right text-xs text-mute">{Math.round(c.opacity * 100)}%</span></Row>
      <Row label="Alinhar">
        {([['l', AlignStartVertical], ['cx', AlignCenterVertical], ['r', AlignEndVertical], ['t', AlignStartHorizontal], ['cy', AlignCenterHorizontal], ['b', AlignEndHorizontal]] as const).map(([k, I]) =>
          <Icon key={k} label={{ l: 'Alinhar à esquerda', cx: 'Centralizar na horizontal', r: 'Alinhar à direita', t: 'Alinhar ao topo', cy: 'Centralizar na vertical', b: 'Alinhar à base' }[k]} onClick={() => align(k)}><I size={14} /></Icon>)}
      </Row>
      {isVideo && <p className="text-xs text-mute">Regra do YouTube: o player fica sempre visível e com no mínimo 200 × 200.</p>}
    </Section>

    <Section title="Exibição">
      {!isVideo && <Check label="Visível" value={c.visible} onChange={v => up(x => { x.visible = v; })} />}
      {!isVideo && <Row label="Aparece"><Sel label="Quando aparece" value={c.showWhen} onChange={v => up(x => { x.showWhen = v; })} options={[['always', 'Sempre'], ['playing', 'Só tocando'], ['idle', 'Só com fila vazia']]} /></Row>}
      <Row label="Entrada"><Sel label="Animação de entrada" value={c.enter} onChange={v => up(x => { x.enter = v; })} options={ANIMATIONS.map(a => [a, ANIM_LABEL[a]] as [typeof a, string])} /></Row>
      {(c.type === 'title' || c.type === 'requester') && <p className="text-xs text-mute">A animação também toca a cada troca de música.</p>}
    </Section>

    {!NO_TEXT.includes(c.type) && <Section title="Texto">
      <Row label="Fonte"><Sel label="Fonte" value={c.text.font} onChange={v => up(x => { x.text.font = v; })} options={FONTS.map(f => [f, f] as [typeof f, string])} /></Row>
      <Row label="Tamanho / peso"><Num label="Tamanho da fonte" value={c.text.size} min={6} max={200} suffix="px" onChange={v => up(x => { x.text.size = v; }, 'fs')} />
        <Sel label="Peso" value={c.text.weight} onChange={v => up(x => { x.text.weight = v; })} options={[400, 500, 600, 700, 800].map(w => [w, String(w)] as [number, string])} /></Row>
      <Row label="Cor"><ColorField label="Cor do texto" value={c.text.color} palette={p} onChange={v => up(x => { x.text.color = v; })} /></Row>
      <Row label="Destaque"><ColorField label="Cor de destaque" value={c.text.highlight} palette={p} onChange={v => up(x => { x.text.highlight = v; })} /></Row>
      <Row label="Alinhamento"><Sel label="Alinhamento" value={c.text.align} onChange={v => up(x => { x.text.align = v; })} options={[['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']]} /></Row>
      <Row label="Espaçamento"><Num label="Espaçamento entre letras" value={c.text.letterSpacing} min={-5} max={30} onChange={v => up(x => { x.text.letterSpacing = v; }, 'ls')} /></Row>
      <Row label="Máx. linhas"><Num label="Máximo de linhas" value={c.text.maxLines} min={1} max={10} onChange={v => up(x => { x.text.maxLines = Math.round(v); }, 'ml')} /></Row>
      <div className="grid grid-cols-2 gap-1.5 pt-1">
        <Check label="Itálico" value={c.text.italic} onChange={v => up(x => { x.text.italic = v; })} />
        <Check label="Maiúsculas" value={c.text.uppercase} onChange={v => up(x => { x.text.uppercase = v; })} />
        <Check label="Sombra" value={c.text.shadow} onChange={v => up(x => { x.text.shadow = v; })} />
        <Check label="Contorno" value={c.text.outline} onChange={v => up(x => { x.text.outline = v; })} />
      </div>
    </Section>}

    <Section title="Fundo e borda" open={c.type === 'panel' || c.type === 'progress'}>
      <Row label="Preenchimento"><Sel label="Tipo de preenchimento" value={c.box.fill.kind} onChange={v => up(x => { x.box.fill.kind = v; })} options={[['none', 'Nenhum'], ['solid', 'Cor sólida'], ['linear', 'Gradiente']]} /></Row>
      {c.box.fill.kind !== 'none' && c.box.fill.colors.map((col, i) => <Row key={i} label={c.box.fill.kind === 'linear' ? `Cor ${i + 1}` : 'Cor'}>
        <ColorField label={`Cor ${i + 1}`} value={col} palette={p} onChange={v => up(x => { x.box.fill.colors[i] = v; })} />
        {c.box.fill.kind === 'linear' && c.box.fill.colors.length > 1 && <button className="text-xs text-mute hover:text-live" onClick={() => up(x => { x.box.fill.colors.splice(i, 1); })} aria-label="Remover cor">✕</button>}
      </Row>)}
      {c.box.fill.kind === 'linear' && <>
        {c.box.fill.colors.length < 4 && <button className="text-xs text-accent" onClick={() => up(x => { x.box.fill.colors.push('$surface'); })}>+ cor</button>}
        <Row label="Ângulo"><Num label="Ângulo do gradiente" value={c.box.fill.angle} min={0} max={360} suffix="°" onChange={v => up(x => { x.box.fill.angle = v; }, 'ang')} /></Row>
      </>}
      <Check label="Linhas de velocidade" value={c.box.fill.stripes} onChange={v => up(x => { x.box.fill.stripes = v; })} />
      <Row label="Borda"><Num label="Espessura da borda" value={c.box.borderWidth} min={0} max={20} suffix="px" onChange={v => up(x => { x.box.borderWidth = v; }, 'bw')} /></Row>
      {c.box.borderWidth > 0 && <Row label="Cor da borda"><ColorField label="Cor da borda" value={c.box.borderColor} palette={p} allowTransparent onChange={v => up(x => { x.box.borderColor = v; })} /></Row>}
      <Row label="Cantos"><Num label="Arredondamento" value={c.box.radius} min={0} max={200} suffix="px" onChange={v => up(x => { x.box.radius = v; }, 'rad')} /></Row>
      <Row label="Inclinação"><Num label="Inclinação" value={c.box.skew} min={-30} max={30} suffix="°" onChange={v => up(x => { x.box.skew = v; }, 'skew')} /></Row>
      <Row label="Padding"><Num label="Espaçamento interno" value={c.box.padding} min={0} max={100} suffix="px" onChange={v => up(x => { x.box.padding = v; }, 'pad')} /></Row>
      <div className="grid grid-cols-2 gap-1.5 pt-1">
        <Check label="Sombra" value={c.box.shadow} onChange={v => up(x => { x.box.shadow = v; })} />
        <Check label="Brilho" value={c.box.glow} onChange={v => up(x => { x.box.glow = v; })} />
      </div>
    </Section>

    <Specific c={c} up={up} design={design} />
  </>;
}

function Specific({ c, up, design }: { c: WidgetComponent; up: (fn: (c: WidgetComponent) => void, merge?: string) => void; design: WidgetDesign }) {
  switch (c.type) {
    case 'image': return <Section title="Imagem"><AssetPicker value={c.props.assetId ?? null} onChange={id => up(x => { x.props.assetId = id; })} /></Section>;
    case 'text': return <Section title="Conteúdo"><textarea aria-label="Texto" maxLength={500} className="h-20 w-full rounded-md border border-line bg-bg p-2 text-[13px] outline-none focus:border-accent" value={c.props.content ?? ''} onChange={e => up(x => { x.props.content = e.target.value; }, 'content')} /></Section>;
    case 'upNext': case 'ranking': return <Section title="Itens"><Row label="Quantidade"><Num label="Quantidade" value={c.props.count ?? 3} min={1} max={10} onChange={v => up(x => { x.props.count = Math.round(v); })} /></Row></Section>;
    case 'time': return <Section title="Tempo"><Row label="Mostrar"><Sel label="Formato do tempo" value={c.props.timeMode ?? 'both'} onChange={v => up(x => { x.props.timeMode = v; })} options={[['both', 'Atual / total'], ['elapsed', 'Só o atual'], ['total', 'Só o total']]} /></Row></Section>;
    case 'progress': return <Section title="Barra">
      <Row label="Cor da barra"><ColorField label="Cor da barra" value={c.props.barColor ?? '$accent'} palette={design.palette} onChange={v => up(x => { x.props.barColor = v; })} /></Row>
      <Check label="Reflexo animado" value={!!c.props.shimmer} onChange={v => up(x => { x.props.shimmer = v; })} />
    </Section>;
    case 'lyrics': return <Section title="Letra"><Check label="Mostrar a próxima linha" value={!!c.props.showNext} onChange={v => up(x => { x.props.showNext = v; })} /><p className="text-xs text-mute">Só aparece se as letras estiverem ligadas em Permissões e regras.</p></Section>;
    default: return null;
  }
}

function AssetPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const [items, setItems] = useState<{ id: string; name: string }[] | null>(null);
  useEffect(() => { void api('/api/assets').then(r => setItems(r.items.filter((a: { category: string; mime: string }) => a.mime.startsWith('image/') && !['controle', 'teclas'].includes(a.category)))); }, []);
  if (!items) return <p className="text-xs text-mute">Carregando…</p>;
  return <div>
    <div className="grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto">
      <button onClick={() => onChange(null)} className={`checker grid aspect-square place-items-center rounded-md border text-[11px] text-mute ${!value ? 'border-accent' : 'border-line'}`}>Nenhuma</button>
      {items.map(a => <button key={a.id} title={a.name} onClick={() => onChange(a.id)} className={`checker aspect-square overflow-hidden rounded-md border p-1 ${value === a.id ? 'border-accent' : 'border-line'}`}>
        <img src={`/media/${a.id}`} alt={a.name} className="h-full w-full object-contain" loading="lazy" /></button>)}
    </div>
    <Link to="/assets" className="mt-2 inline-block text-xs text-accent">Enviar imagens ou GIFs</Link>
  </div>;
}

function Icon({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return <button title={label} aria-label={label} disabled={disabled} onClick={onClick} className="grid h-7 w-7 place-items-center rounded-md border border-line text-mute hover:bg-white/5 hover:text-ink disabled:opacity-30">{children}</button>;
}
