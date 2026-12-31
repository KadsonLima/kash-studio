import { useEffect, useMemo, useRef, useState } from 'react';
import { Gamepad2, RotateCcw, Upload } from 'lucide-react';
import { CONTROLLER_COLOR_KEYS, CONTROLLER_MODELS, CONTROLLER_SKINS, CONTROLLER_SKIN_IDS, CONTROLLER_STYLES, DEFAULT_CONTROLLER, THEMES, THEME_IDS, controllerCanvas, controllerColors, type ControllerConfig, type ControllerModel, type ControllerStyle } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { uploadSheet } from '../lib/pieces.ts';
import { Button, Card, Field, PageHeader, Pill, Select, Spinner, Toggle, useAction } from '../shell/ui.tsx';
import { CopyUrl } from '../shell/music.tsx';
import { PressFxCard } from '../pressfx/PressFxCard.tsx';
import { ArtCard } from './ArtCard.tsx';
import { ControllerView } from './ControllerView.tsx';
import { EMPTY_PAD, demoPad, watchPad, type PadState } from './pad.ts';

const COLOR_LABEL: Record<(typeof CONTROLLER_COLOR_KEYS)[number], string> = { body: 'Corpo', border: 'Linhas', button: 'Botões', label: 'Letras', pressed: 'Botão apertado', pressedLabel: 'Letra apertada' };
const HIDE: [number, string][] = [[0, 'Sempre visível'], [5, '5 segundos parado'], [15, '15 segundos parado'], [60, '1 minuto parado']];
const chip = (on: boolean) => `rounded-lg border p-2.5 text-left text-sm ${on ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`;

export default function ControllerPage() {
  const { run, busy } = useAction();
  const [saved, setSaved] = useState<ControllerConfig | null>(null);
  const [c, setC] = useState<ControllerConfig>(DEFAULT_CONTROLLER);
  const [url, setUrl] = useState('');
  const [pad, setPad] = useState<PadState>(EMPTY_PAD);
  const [info, setInfo] = useState<{ id: string; standard: boolean } | null>(null);
  const [demo, setDemo] = useState(false);
  useEffect(() => { void run('load', async () => { const r = await api<{ config: ControllerConfig; overlayUrl: string }>('/api/controller'); setSaved(r.config); setC(r.config); setUrl(r.overlayUrl); }); }, [run]);

  useEffect(() => watchPad({ pad: c.pad, deadzone: c.deadzone }, (p, i) => { setInfo(i); setPad(p ?? EMPTY_PAD); }), [c.pad, c.deadzone]);
  const started = useRef(0);
  useEffect(() => {
    if (!demo) return setPad(EMPTY_PAD);
    started.current = performance.now();
    let f = requestAnimationFrame(function step(now) { setPad(demoPad(now - started.current)); f = requestAnimationFrame(step); });
    return () => cancelAnimationFrame(f);
  }, [demo]);
  useEffect(() => { if (info) setDemo(false); }, [info]);  // a real controller wins over the demo

  const set = (p: Partial<ControllerConfig>) => setC(x => ({ ...x, ...p }));
  // art chosen but not uploaded yet lives only in this tab
  const [local, setLocal] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => () => { if (local) URL.revokeObjectURL(local.url); }, [local]);
  const custom = c.skin === 'custom', size = controllerCanvas(c);
  const resized = !!saved && (controllerCanvas(saved).width !== size.width || controllerCanvas(saved).height !== size.height);
  const dirty = JSON.stringify(c) !== JSON.stringify(saved);
  const theme = useMemo(() => THEME_IDS.find(t => JSON.stringify(controllerColors(t)) === JSON.stringify(c.colors)), [c.colors]);
  const publish = () => run('save', async () => {
    let next = c;
    if (local && c.art) {
      next = { ...c, art: { ...c.art, asset: await uploadSheet(local.blob, 'Minha arte do controle', 'controle') } };
      setC(next); setLocal(null);
    }
    await api('/api/controller', { method: 'PUT', body: next });
    const old = saved?.art?.asset;
    if (old && old !== next.art?.asset) await api(`/api/assets/${old}`, { method: 'DELETE' }).catch(() => {});  // replaced, nothing uses it anymore
    setSaved(next);
  }, 'Publicado. O OBS já mostra o novo visual.');

  return <>
    <PageHeader title="Controle na tela" sub="Mostra na live os botões e analógicos que você mexe. Escolha um controle realista, envie a sua arte ou monte um com as suas cores, copie a URL e adicione no OBS." />
    {!saved ? <Spinner /> : <div className="space-y-6">
      <section className="overflow-hidden rounded-xl border border-line bg-card" aria-label="Seu controle">
        <div className="checker flex justify-center p-5"><div className="w-full max-w-[600px]"><ControllerView config={c} pad={pad} artSrc={local?.url} /></div></div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line p-4">
          <div className="min-w-0 flex-1 basis-64 text-sm">
            {info ? <><Pill tone="ok">Controle conectado</Pill><p className="mt-1 truncate text-mute" title={info.id}>{info.id}</p>
              {!info.standard && <p className="mt-1 text-live">O navegador não reconhece o modelo deste controle, então os botões podem aparecer trocados.</p>}</>
              : <p className="text-mute">{resized && <span className="block text-ink">Tamanho ideal no OBS agora: {size.width} × {size.height}.</span>}Ligue o controle e aperte um botão para testar aqui. Sem controle por perto? Use a demonstração.</p>}
          </div>
          <Button onClick={() => setDemo(d => !d)} disabled={!!info} aria-pressed={demo}><Gamepad2 size={16} />{demo ? 'Parar demonstração' : 'Demonstração'}</Button>
          <CopyUrl url={url} />
          <Button variant="primary" onClick={publish} disabled={!dirty} busy={busy === 'save'}><Upload size={15} />{dirty ? 'Publicar' : 'Publicado'}</Button>
        </div>
      </section>

      <PressFxCard fx={c.fx} onChange={fx => { if (fx.effect !== c.fx.effect && !info) setDemo(fx.effect !== 'none'); set({ fx }); }} note="L1, R1 e os gatilhos só acendem, sem efeito." />

      <Card title="Realistas">
        <div role="radiogroup" aria-label="Controles realistas" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CONTROLLER_SKIN_IDS.map(s => <button key={s} role="radio" aria-checked={c.skin === s} onClick={() => set({ skin: s })} className={`flex flex-col ${chip(c.skin === s)}`}>
            <span className="flex h-28 w-full items-center justify-center"><span className="block" style={{ width: Math.min(150, (108 * CONTROLLER_SKINS[s].width) / CONTROLLER_SKINS[s].height) }}><ControllerView config={{ ...c, skin: s, opacity: 1 }} pad={EMPTY_PAD} /></span></span>
            <span className="mt-2 block font-medium">{CONTROLLER_SKINS[s].name}</span></button>)}
        </div>
        <p className="mt-3 text-xs text-mute">Desenhos de <a className="underline hover:text-ink" href="https://github.com/e7d/gamepad-viewer" target="_blank" rel="noreferrer">Gamepad Viewer</a>, de Michaël Ferrand (e7d), refeitos a partir dos de mrmcpowned. <a className="underline hover:text-ink" href="/licencas-terceiros.txt" target="_blank">Licença MIT</a>.</p>
      </Card>

      <ArtCard art={c.art} src={local?.url} active={c.skin === 'upload'} onUse={() => set({ skin: 'upload' })} onClear={() => { setLocal(null); set({ art: null, ...(c.skin === 'upload' && { skin: 'xbox-black' }) }); }} onArt={(art, blob) => { setLocal({ blob, url: URL.createObjectURL(blob) }); set({ skin: 'upload', art }); }} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Com as suas cores">
          <div role="radiogroup" aria-label="Modelo do controle" className="grid grid-cols-3 gap-2">
            {(Object.keys(CONTROLLER_MODELS) as ControllerModel[]).map(m => <button key={m} role="radio" aria-checked={custom && c.model === m} title={CONTROLLER_MODELS[m].description} onClick={() => set({ skin: 'custom', model: m })} className={chip(custom && c.model === m)}>
              <ControllerView config={{ ...c, skin: 'custom', model: m, opacity: 1 }} pad={EMPTY_PAD} /><span className="mt-2 block font-medium">{CONTROLLER_MODELS[m].name}</span></button>)}
          </div>
        </Card>
        {custom && <Card title="Estilo">
          <div role="radiogroup" aria-label="Estilo do desenho" className="grid grid-cols-3 gap-2">
            {(Object.keys(CONTROLLER_STYLES) as ControllerStyle[]).map(s => <button key={s} role="radio" aria-checked={c.style === s} title={CONTROLLER_STYLES[s].description} onClick={() => set({ style: s })} className={chip(c.style === s)}>
              <ControllerView config={{ ...c, style: s, opacity: 1 }} pad={EMPTY_PAD} /><span className="mt-2 block font-medium">{CONTROLLER_STYLES[s].name}</span></button>)}
          </div>
        </Card>}

        {custom && <Card title="Cores" action={<Button size="sm" variant="quiet" onClick={() => set({ colors: controllerColors('classic') })}><RotateCcw size={14} />Restaurar</Button>}>
          <div role="radiogroup" aria-label="Cores prontas" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {THEME_IDS.map(t => { const p = controllerColors(t); return <button key={t} role="radio" aria-checked={theme === t} onClick={() => set({ colors: p })} className={`flex items-center gap-2.5 ${chip(theme === t)}`}>
              <span className="flex h-6 w-10 shrink-0 overflow-hidden rounded border border-line" aria-hidden="true">{[p.body, p.button, p.pressed].map((x, i) => <i key={i} className="flex-1" style={{ background: x }} />)}</span>{THEMES[t].name}</button>; })}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {CONTROLLER_COLOR_KEYS.map(k => <label key={k} className="flex items-center gap-2 text-[13px] text-mute">
              <input type="color" value={c.colors[k]} onChange={e => set({ colors: { ...c.colors, [k]: e.target.value.toUpperCase() } })} className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-line bg-bg p-0.5" />{COLOR_LABEL[k]}</label>)}
          </div>
          <div className="mt-3"><Toggle checked={c.classicFace} onChange={v => set({ classicFace: v })} label="Botões coloridos do original" hint="Cada botão de ação usa a cor do controle de verdade." /></div>
        </Card>}

        <Card title="Opções">
          {custom && <><Toggle checked={c.showLabels} onChange={v => set({ showLabels: v })} label="Mostrar letras e símbolos" />
          <Toggle checked={c.glow} onChange={v => set({ glow: v })} label="Brilho ao apertar" /></>}
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Esconder quando parado"><Select value={c.hideAfterSec} onChange={e => set({ hideAfterSec: Number(e.target.value) })}>{HIDE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
            <Field label="Qual controle"><Select value={c.pad} onChange={e => set({ pad: Number(e.target.value) })}><option value={-1}>O que eu usar</option>{[0, 1, 2, 3].map(i => <option key={i} value={i}>Controle {i + 1}</option>)}</Select></Field>
            <Field label={`Opacidade: ${Math.round(c.opacity * 100)}%`}><input type="range" className="w-full accent-accent" min={0.2} max={1} step={0.05} value={c.opacity} onChange={e => set({ opacity: Number(e.target.value) })} /></Field>
            <Field label={`Zona morta: ${Math.round(c.deadzone * 100)}%`} hint="Aumente se o analógico se mexe sozinho."><input type="range" className="w-full accent-accent" min={0} max={0.5} step={0.01} value={c.deadzone} onChange={e => set({ deadzone: Number(e.target.value) })} /></Field>
          </div>
        </Card>
      </div>

      <Card title="Colocar no OBS">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-mute [&_b]:text-ink">
          <li>Copie a URL e adicione uma fonte <b>Navegador</b> na sua cena.</li>
          <li>Use <b>{size.width}</b> de largura e <b>{size.height}</b> de altura. Em outro tamanho o desenho se ajusta sozinho.</li>
          <li>Ligue o controle no mesmo PC do OBS e <b>aperte um botão</b>: ele só aparece depois do primeiro toque.</li>
        </ol>
        <p className="mt-3 text-xs text-mute">O que você aperta fica só no seu PC, nada é enviado para o Jamaica Studio. A URL é secreta: não mostre na live.</p>
        <Button className="mt-3" size="sm" variant="quiet" busy={busy === 'token'} onClick={() => confirm('Gerar uma URL nova? A atual para de funcionar no OBS.') && run('token', async () => setUrl((await api('/api/controller/token', { method: 'POST' })).overlayUrl), 'URL nova pronta. Cole no OBS.')}><RotateCcw size={14} />Gerar URL nova</Button>
      </Card>
    </div>}
  </>;
}
