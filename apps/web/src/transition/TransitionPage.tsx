import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Copy, Download, ImagePlus, Music, Plus, Save, Trash2, X } from 'lucide-react';
import { DEFAULT_TRANSITION, FONTS, MAX_TRANSITIONS, MIN_HOLD_MS, MIN_MOVE_MS, THEMES, THEME_IDS, TRANSITION_PRESETS, TRANSITION_STYLES, cutMs, transitionColors, type SavedTransition, type Transition, type TransitionStyle } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { save as saveFile } from '../lib/pieces.ts';
import { useSession } from '../lib/session.tsx';
import { Button, Card, Field, Input, PageHeader, Select, Spinner, Toggle, useAction } from '../shell/ui.tsx';
import { exportTransition } from './exporter.ts';
import { Preview, Thumb } from './Preview.tsx';
import type { Pictures } from './render.ts';
import { buildSound, readSound } from './sound.ts';

const TABS = [['look', 'Modelos'], ['shape', 'Animação'], ['colors', 'Cores'], ['content', 'Logo e texto'], ['effects', 'Efeitos'], ['sound', 'Som']] as const;
const SIDES = { right: 'Para a direita', left: 'Para a esquerda', down: 'Para baixo', up: 'Para cima' };
const PATTERNS = { none: 'Nenhuma', lines: 'Listras', dots: 'Pontos', grid: 'Grade', rays: 'Raios' };
const PARTICLES = { none: 'Nenhuma', sparks: 'Faíscas', confetti: 'Confete', stars: 'Estrelas', leaves: 'Folhas', bubbles: 'Bolhas' };
const MOVES = { zoom: 'Crescer', drop: 'Cair', spin: 'Girar', slide: 'Deslizar', fade: 'Aparecer aos poucos', letters: 'Letra por letra' };
const SOUNDS = { none: 'Sem som', whoosh: 'Vento', impact: 'Impacto', digital: 'Digital', rise: 'Subida', upload: 'O meu som' };
const SIZES = { '1080p': '1920 × 1080', '720p': '1280 × 720', vertical: '1080 × 1920 (vertical)' };
const chip = (on: boolean) => `rounded-lg border p-2 text-left text-sm ${on ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`;
const sec = (ms: number) => `${(ms / 1000).toFixed(2).replace(/0$/, '').replace('.', ',')} s`;

const Options = <K extends string>({ label, value, options, onChange }: { label: string; value: K; options: Record<K, string>; onChange: (v: K) => void }) =>
  <Field label={label}><Select value={value} onChange={e => onChange(e.target.value as K)}>{Object.entries<string>(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>;
const Slider = ({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) =>
  <Field label={label}><input type="range" className="w-full accent-[#9146FF]" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} /></Field>;
const Color = ({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children?: ReactNode }) =>
  <span className="flex items-center gap-1"><label className="flex items-center gap-2 text-[13px] text-mute"><input type="color" value={value} onChange={e => onChange(e.target.value.toUpperCase())} className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-line bg-bg p-0.5" />{label}</label>{children}</span>;

function PictureField({ label, asset, category, onChange }: { label: string; asset: string | null; category: 'logo' | 'fundo'; onChange: (asset: string | null) => void }) {
  const { run, busy } = useAction();
  const send = (f: File | undefined) => f && run('up', async () => {
    const fd = new FormData(); fd.append('name', f.name.replace(/\.\w+$/, '')); fd.append('category', category); fd.append('file', f);
    onChange((await api<{ id: string }>('/api/assets', { form: fd })).id);
  });
  return <div className="flex items-center gap-3">
    <span className="checker grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-line">{asset ? <img src={`/media/${asset}`} alt="" className="h-full w-full object-contain" /> : <ImagePlus size={20} className="text-mute" aria-hidden="true" />}</span>
    <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-[13px] font-medium focus-within:border-accent hover:border-mute">
      {busy === 'up' ? 'Enviando…' : asset ? 'Trocar' : label}<input type="file" className="sr-only" accept="image/png,image/webp,image/jpeg,image/gif" disabled={busy === 'up'} onChange={e => { void send(e.target.files?.[0]); e.target.value = ''; }} /></label>
    {asset && <Button size="sm" variant="quiet" onClick={() => onChange(null)}><X size={14} />Tirar</Button>}
  </div>;
}

/** picture by id, ready to draw */
function usePicture(asset: string | undefined): HTMLImageElement | null {
  const [img, setImg] = useState<{ asset: string; img: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!asset) return;
    const i = new Image(); let on = true;
    i.onload = () => { if (on) setImg({ asset, img: i }); };
    i.src = `/media/${asset}`;
    return () => { on = false; };
  }, [asset]);
  return asset && img?.asset === asset ? img.img : null;
}

const newId = () => crypto.randomUUID().slice(0, 13);

export default function TransitionPage() {
  const { me } = useSession();
  const { run, busy } = useAction();
  const fresh = (name: string): SavedTransition => ({ id: newId(), name, config: { ...DEFAULT_TRANSITION, text: { ...DEFAULT_TRANSITION.text, value: (me?.displayName ?? '').slice(0, 40) } } });
  const [items, setItems] = useState<SavedTransition[] | null>(null);
  const [cur, setCur] = useState<SavedTransition>(() => fresh('Minha transição'));
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('look');
  const [hover, setHover] = useState('');
  const [own, setOwn] = useState<{ asset: string; channels: Float32Array[] } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => { void run('load', async () => { const r = await api<{ items: SavedTransition[] }>('/api/transitions'); setItems(r.items); if (r.items[0]) setCur(r.items[0]); }); }, [run]);
  useEffect(() => () => stop.current?.abort(), []);

  const t = cur.config, saved = items?.find(x => x.id === cur.id), dirty = JSON.stringify(saved) !== JSON.stringify(cur);
  const set = (p: Partial<Transition>) => { setDone(null); setCur(x => ({ ...x, config: { ...x.config, ...p } })); };
  const sub = <K extends 'colors' | 'pattern' | 'text' | 'particles' | 'sound' | 'video'>(k: K, p: Partial<Transition[K]>) => set({ [k]: { ...t[k], ...p } } as Partial<Transition>);

  const logo = usePicture(t.logo?.asset), background = usePicture(t.background?.asset);
  const pics = useMemo<Pictures>(() => ({ logo, background }), [logo, background]);
  const soundAsset = t.sound.kind === 'upload' ? t.sound.asset : null;
  useEffect(() => {
    if (!soundAsset || own?.asset === soundAsset) return;
    let on = true;
    fetch(`/media/${soundAsset}`).then(r => { if (!r.ok) throw new Error(); return r.blob(); }).then(readSound).then(s => { if (on) setOwn({ asset: soundAsset, channels: s.channels }); }).catch(() => {});
    return () => { on = false; };
  }, [soundAsset, own]);
  const ownReady = own?.asset === soundAsset ? own!.channels : null;
  const sound = useMemo(() => buildSound(t, ownReady), [t.sound, t.durationMs, ownReady]);  // eslint-disable-line react-hooks/exhaustive-deps

  const store = async () => {
    const item = { ...cur, name: cur.name.trim() || 'Minha transição' };
    await api(`/api/transitions/${item.id}`, { method: 'PUT', body: { name: item.name, config: item.config } });
    setCur(item); setItems(l => (l!.some(x => x.id === item.id) ? l!.map(x => (x.id === item.id ? item : x)) : [...l!, item]));
  };
  const go = (next: SavedTransition) => { if (dirty && saved && !confirm(`Sair de "${cur.name}" sem salvar as mudanças?`)) return; setDone(null); setCur(next); };
  const full = (items?.length ?? 0) >= MAX_TRANSITIONS;
  const download = () => run('export', async () => {
    if ((t.logo && !logo) || (t.background && !background) || (soundAsset && !ownReady)) throw new Error('uma imagem ou o som ainda não carregou: espere um pouco e tente de novo');
    if (dirty) await store();
    stop.current = new AbortController(); setProgress(0);
    try {
      const blob = await exportTransition(t, pics, sound, setProgress, stop.current.signal);
      const file = `transicao-${cur.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kash'}.webm`;
      saveFile(blob, file); setDone(`${file} (${(blob.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB)`);
    } catch (e) { if (!stop.current.signal.aborted) throw e; } finally { setProgress(null); }
  });

  const preset = (c: Transition) => set({ ...c, logo: t.logo, background: t.background, row: t.row, video: t.video, text: { ...c.text, value: t.text.value, sub: t.text.sub }, sound: t.sound.kind === 'upload' ? t.sound : c.sound });
  const style = TRANSITION_STYLES[t.style], move = (t.durationMs - t.holdMs) / 2;
  const plain = useMemo(() => ({ ...t, text: { ...t.text, value: '', sub: '' }, logo: null, background: null, flash: false, particles: { ...t.particles, kind: 'none' as const } }), [t]);
  const styleThumbs = useMemo(() => (Object.keys(TRANSITION_STYLES) as TransitionStyle[]).map(id => ({ id, t: { ...plain, style: id } })), [plain]);
  const over = (id: string) => ({ onPointerEnter: () => setHover(id), onPointerLeave: () => setHover(''), onFocus: () => setHover(id), onBlur: () => setHover('') });

  if (!items) return <><PageHeader title="Transições" />{busy === 'load' ? <Spinner /> : <p className="text-mute">Não deu para abrir as suas transições. Recarregue a página.</p>}</>;
  return <>
    <PageHeader title="Transições" sub="A animação que cobre a tela quando você troca de cena no OBS. Deixe do seu jeito e baixe o vídeo pronto." />
    <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Minhas transições">
      {items.map(i => <button key={i.id} aria-pressed={i.id === cur.id} onClick={() => i.id !== cur.id && go(i)} className={`h-8 max-w-52 truncate rounded-lg border px-3 text-[13px] ${i.id === cur.id ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>{i.name}</button>)}
      {!!items.length && <Button size="sm" variant="quiet" disabled={full} onClick={() => go(fresh(`Transição ${items.length + 1}`))}><Plus size={14} />Nova</Button>}
    </div>

    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-6 lg:sticky lg:top-0">
        <Preview t={t} pics={pics} sound={sound} />
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label="Nome da transição" value={cur.name} maxLength={40} onChange={e => setCur(x => ({ ...x, name: e.target.value }))} className="min-w-0 flex-1 basis-40" />
          <Button onClick={() => run('save', store, 'Transição salva')} disabled={!dirty || progress !== null} busy={busy === 'save'}><Save size={15} />{dirty ? 'Salvar' : 'Salva'}</Button>
          {saved && <Button size="icon" variant="quiet" disabled={full} aria-label="Duplicar" title="Duplicar" onClick={() => go({ ...structuredClone(cur), id: newId(), name: `${cur.name.slice(0, 32)} (cópia)` })}><Copy size={16} /></Button>}
          {saved && <Button size="icon" variant="quiet" aria-label="Apagar" title="Apagar" onClick={() => confirm(`Apagar "${cur.name}"? O vídeo que você já baixou continua funcionando.`) && run('del', async () => { await api(`/api/transitions/${cur.id}`, { method: 'DELETE' }); const rest = items.filter(x => x.id !== cur.id); setItems(rest); setDone(null); setCur(rest[0] ?? fresh('Minha transição')); })}><Trash2 size={16} /></Button>}
        </div>
        <Card title="Colocar no OBS">
          {progress === null ? <Button variant="primary" onClick={download} busy={busy === 'export'}><Download size={15} />Baixar para o OBS</Button>
            : <div className="flex items-center gap-3"><div className="h-2 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Gerando o vídeo" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} /></div><span className="w-10 text-right text-sm">{Math.round(progress * 100)}%</span><Button size="sm" onClick={() => stop.current?.abort()}>Cancelar</Button></div>}
          <p role="status" className="mt-2 text-sm text-ok empty:hidden">{done && `Pronto: ${done}`}</p>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-mute [&_b]:text-ink">
            <li>Guarde o vídeo em uma pasta que você não vai apagar.</li>
            <li>No OBS, em <b>Transições de cena</b>, clique em <b>+</b> e escolha <b>Stinger</b>.</li>
            <li>Em <b>Arquivo de vídeo</b>, escolha o vídeo que você baixou.</li>
            <li>Em <b>Tipo de ponto de transição</b>, deixe <b>Tempo</b>. Em <b>Ponto de transição</b>, coloque <b className="rounded bg-accent-soft px-1.5 py-0.5">{cutMs(t)} ms</b>.</li>
          </ol>
          <p className="mt-3 text-xs text-mute">Mudou alguma coisa aqui? Baixe de novo e escolha o vídeo novo no OBS.</p>
        </Card>
      </div>

      <div className="min-w-0 rounded-xl border border-line bg-card">
        <div role="tablist" aria-label="O que personalizar" className="flex flex-wrap gap-0.5 border-b border-line p-2">
          {TABS.map(([id, name]) => <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="painel" onClick={() => setTab(id)} className={`h-8 rounded-lg px-2 text-[13px] font-medium ${tab === id ? 'bg-accent-soft text-ink' : 'text-mute hover:bg-white/5 hover:text-ink'}`}>{name}</button>)}
        </div>
        <div role="tabpanel" id="painel" aria-labelledby={`tab-${tab}`} className="space-y-5 p-4">
          {tab === 'look' && <>
            <p className="text-sm text-mute">Escolha um ponto de partida. O seu logo, texto e fundo continuam.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">{TRANSITION_PRESETS.map(p => <button key={p.id} {...over(`p-${p.id}`)} onClick={() => preset(p.config)} className={chip(false)}><Thumb t={p.config} active={hover === `p-${p.id}`} /><span className="mt-1.5 block font-medium">{p.name}</span></button>)}</div>
          </>}

          {tab === 'shape' && <>
            <div role="radiogroup" aria-label="Formato da animação" className="grid grid-cols-3 gap-2">{styleThumbs.map(s => <button key={s.id} role="radio" aria-checked={t.style === s.id} {...over(`s-${s.id}`)} onClick={() => set({ style: s.id })} className={chip(t.style === s.id)}><Thumb t={s.t} active={hover === `s-${s.id}`} /><span className="mt-1.5 block text-[13px] font-medium">{TRANSITION_STYLES[s.id].name}</span></button>)}</div>
            {style.sides && <Options label="Direção" value={t.side} options={SIDES} onChange={side => set({ side })} />}
            {style.pieces && <Slider label={`Quantidade de partes: ${t.pieces}`} min={1} max={10} value={t.pieces} onChange={pieces => set({ pieces })} />}
            <Slider label={`Duração total: ${sec(t.durationMs)}`} min={600} max={5000} step={50} value={t.durationMs} onChange={durationMs => set({ durationMs, holdMs: Math.min(t.holdMs, durationMs - 2 * MIN_MOVE_MS) })} />
            <Slider label={`Tela coberta: ${sec(t.holdMs)}`} min={MIN_HOLD_MS} max={Math.min(3000, t.durationMs - 2 * MIN_MOVE_MS)} step={50} value={t.holdMs} onChange={holdMs => set({ holdMs })} />
            <p className="text-xs text-mute">Entra em {sec(move)}, cobre por {sec(t.holdMs)} e sai em {sec(move)}. A cena troca no meio.</p>
            <div className="grid grid-cols-2 gap-3"><Options label="Tamanho do vídeo" value={t.video.size} options={SIZES} onChange={size => sub('video', { size })} />
              <Field label="Quadros por segundo"><Select value={t.video.fps} onChange={e => sub('video', { fps: Number(e.target.value) as 30 | 60 })}><option value={60}>60</option><option value={30}>30</option></Select></Field></div>
          </>}

          {tab === 'colors' && <>
            <div className="grid grid-cols-2 gap-2">{THEME_IDS.map(id => { const c = transitionColors(id), on = JSON.stringify(c.colors) === JSON.stringify(t.colors); return <button key={id} aria-pressed={on} onClick={() => set({ colors: c.colors, text: { ...t.text, color: c.ink }, pattern: { ...t.pattern, color: c.detail }, particles: { ...t.particles, color: c.detail } })} className={`flex items-center gap-2.5 ${chip(on)}`}>
              <span className="flex h-6 w-12 shrink-0 overflow-hidden rounded border border-line" aria-hidden="true">{[c.colors.main, c.colors.main2, ...c.colors.trail].map((x, i) => <i key={i} className="flex-1" style={{ background: x }} />)}</span><span className="truncate">{THEMES[id].name}</span></button>; })}</div>
            <div className="flex flex-wrap gap-x-5 gap-y-3"><Color label="Cor principal" value={t.colors.main} onChange={main => sub('colors', { main })} />{t.colors.gradient && <Color label="Segunda cor" value={t.colors.main2} onChange={main2 => sub('colors', { main2 })} />}</div>
            <Toggle checked={t.colors.gradient} onChange={gradient => sub('colors', { gradient })} label="Misturar duas cores no fundo" />
            <div><p className="mb-2 text-[13px] font-medium text-mute">Camadas coloridas em volta</p><div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              {t.colors.trail.map((x, i) => <Color key={i} label={`Camada ${i + 1}`} value={x} onChange={v => sub('colors', { trail: t.colors.trail.map((y, j) => (j === i ? v : y)) })}><button onClick={() => sub('colors', { trail: t.colors.trail.filter((_, j) => j !== i) })} aria-label={`Tirar a camada ${i + 1}`} className="p-1 text-mute hover:text-live"><X size={14} /></button></Color>)}
              {t.colors.trail.length < 3 && <Button size="sm" onClick={() => sub('colors', { trail: [...t.colors.trail, '#FFFFFF'] })}><Plus size={14} />Camada</Button>}</div></div>
            <div><p className="mb-2 text-[13px] font-medium text-mute">Imagem no fundo</p><PictureField label="Enviar imagem" category="fundo" asset={t.background?.asset ?? null} onChange={a => set({ background: a ? { asset: a, opacity: t.background?.opacity ?? 1 } : null })} /></div>
            {t.background && <Slider label={`Força da imagem: ${Math.round(t.background.opacity * 100)}%`} min={0.05} max={1} step={0.05} value={t.background.opacity} onChange={opacity => set({ background: { ...t.background!, opacity } })} />}
          </>}

          {tab === 'content' && <>
            <div><p className="mb-2 text-[13px] font-medium text-mute">Logo</p><PictureField label="Enviar logo" category="logo" asset={t.logo?.asset ?? null} onChange={a => set({ logo: a ? { size: 0.4, move: 'zoom', ...t.logo, asset: a } : null })} />
              {t.logo ? <div className="mt-3 space-y-4"><Slider label={`Tamanho do logo: ${Math.round(t.logo.size * 100)}%`} min={0.1} max={0.95} step={0.05} value={t.logo.size} onChange={size => set({ logo: { ...t.logo!, size } })} />
                <Options label="Como o logo aparece" value={t.logo.move} options={(({ letters: _, ...m }) => m)(MOVES)} onChange={m => set({ logo: { ...t.logo!, move: m } })} />
                <Toggle checked={t.row} onChange={row => set({ row })} label="Logo ao lado do texto" /></div> : <p className="mt-2 text-xs text-mute">PNG com fundo transparente fica melhor. Em GIF, vale só a primeira imagem.</p>}</div>
            <Field label="Texto"><Input value={t.text.value} maxLength={40} placeholder="Nome do canal" onChange={e => sub('text', { value: e.target.value })} /></Field>
            <Field label="Texto menor"><Input value={t.text.sub} maxLength={60} placeholder="Opcional" onChange={e => sub('text', { sub: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Fonte"><Select value={t.text.font} onChange={e => sub('text', { font: e.target.value as Transition['text']['font'] })}>{FONTS.map(f => <option key={f} style={{ fontFamily: f }}>{f}</option>)}</Select></Field>
              <Options label="Como o texto aparece" value={t.text.move} options={MOVES} onChange={m => sub('text', { move: m })} /></div>
            <Slider label={`Tamanho do texto: ${Math.round(t.text.size * 100)}`} min={0.04} max={0.3} step={0.01} value={t.text.size} onChange={size => sub('text', { size })} />
            <Color label="Cor do texto" value={t.text.color} onChange={color => sub('text', { color })} />
            <Toggle checked={t.text.outline} onChange={outline => sub('text', { outline })} label="Contorno nas letras" />
          </>}

          {tab === 'effects' && <>
            <div className="grid grid-cols-2 items-end gap-3"><Options label="Estampa do fundo" value={t.pattern.kind} options={PATTERNS} onChange={kind => sub('pattern', { kind })} />{t.pattern.kind !== 'none' && <Color label="Cor" value={t.pattern.color} onChange={color => sub('pattern', { color })} />}</div>
            {t.pattern.kind !== 'none' && <Slider label={`Força da estampa: ${Math.round(t.pattern.opacity * 100)}%`} min={0.02} max={1} step={0.02} value={t.pattern.opacity} onChange={opacity => sub('pattern', { opacity })} />}
            <div className="grid grid-cols-2 items-end gap-3"><Options label="Partículas" value={t.particles.kind} options={PARTICLES} onChange={kind => sub('particles', { kind })} />{t.particles.kind !== 'none' && <Color label="Cor" value={t.particles.color} onChange={color => sub('particles', { color })} />}</div>
            {t.particles.kind !== 'none' && <Slider label={`Quantidade: ${t.particles.amount}`} min={1} max={10} value={t.particles.amount} onChange={amount => sub('particles', { amount })} />}
            <Toggle checked={t.flash} onChange={flash => set({ flash })} label="Clarão na hora da troca" hint="Um flash branco rápido. Pode incomodar quem é sensível a luz." />
          </>}

          {tab === 'sound' && <>
            <div role="radiogroup" aria-label="Som" className="grid grid-cols-2 gap-2">{(Object.keys(SOUNDS) as (keyof typeof SOUNDS)[]).filter(k => k !== 'upload' || t.sound.asset).map(k => <button key={k} role="radio" aria-checked={t.sound.kind === k} onClick={() => sub('sound', { kind: k })} className={`h-10 ${chip(t.sound.kind === k)}`}>{SOUNDS[k]}</button>)}</div>
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium focus-within:border-accent hover:border-mute"><Music size={15} />{busy === 'sound' ? 'Enviando…' : t.sound.asset ? 'Trocar o meu som' : 'Enviar o meu som'}
              <input type="file" accept="audio/*" className="sr-only" disabled={busy === 'sound'} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run('sound', async () => { const s = await readSound(f), fd = new FormData(); fd.append('name', f.name.replace(/\.\w+$/, '')); fd.append('category', 'som'); fd.append('file', s.wav, 'som.wav'); const { id } = await api<{ id: string }>('/api/assets', { form: fd }); setOwn({ asset: id, channels: s.channels }); sub('sound', { kind: 'upload', asset: id }); }); }} /></label>
            <p className="text-xs text-mute">O som começa junto com a animação e para quando ela acaba.</p>
            {t.sound.kind !== 'none' && <Slider label={`Volume: ${Math.round(t.sound.volume * 100)}%`} min={0} max={1} step={0.05} value={t.sound.volume} onChange={volume => sub('sound', { volume })} />}
            <p className="text-xs text-mute">Para ouvir aqui, ligue o som na prévia.</p>
          </>}
        </div>
      </div>
    </div>
  </>;
}
