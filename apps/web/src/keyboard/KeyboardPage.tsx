import { useEffect, useRef, useState } from 'react';
import { Download, Keyboard, RotateCcw, Upload } from 'lucide-react';
import { DEFAULT_KEYBOARD, KEYBOARD_COLOR_KEYS, KEYBOARD_DARK, KEYBOARD_LAYOUTS, THEMES, THEME_IDS, keyboardCanvas, keyboardColors, type KeyboardArt, type KeyboardConfig, type KeyboardLayout } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { uploadSheet } from '../lib/pieces.ts';
import { Button, Card, Field, PageHeader, Select, Spinner, Toggle, useAction } from '../shell/ui.tsx';
import { CopyUrl } from '../shell/music.tsx';
import { PressFxCard } from '../pressfx/PressFxCard.tsx';
import { KeyArtCard } from './KeyArtCard.tsx';
import { KeyPicturesCard } from './KeyPicturesCard.tsx';
import { KeyboardView } from './KeyboardView.tsx';
import { ReadyKeysCard } from './ReadyKeysCard.tsx';
import { withoutPhotos } from './keyPictures.ts';
import { demoKeys, watchPageKeys } from './keys.ts';

const COLOR_LABEL: Record<(typeof KEYBOARD_COLOR_KEYS)[number], string> = { key: 'Tecla', border: 'Borda', label: 'Letra', pressed: 'Tecla apertada', pressedLabel: 'Letra apertada' };
const HIDE: [number, string][] = [[0, 'Sempre visível'], [5, '5 segundos parado'], [15, '15 segundos parado'], [60, '1 minuto parado']];
const PRESETS = [{ id: 'dark', name: 'Escuro', colors: KEYBOARD_DARK }, ...THEME_IDS.map(t => ({ id: t as string, name: THEMES[t].name, colors: keyboardColors(t) }))];
const NONE: ReadonlySet<string> = new Set();
const chip = (on: boolean) => `rounded-lg border p-2.5 text-left text-sm ${on ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`;

export default function KeyboardPage() {
  const { run, busy } = useAction();
  const [saved, setSaved] = useState<KeyboardConfig | null>(null);
  const [c, setC] = useState<KeyboardConfig>(DEFAULT_KEYBOARD);
  const [url, setUrl] = useState('');
  const [down, setDown] = useState<ReadonlySet<string>>(NONE);
  const [demo, setDemo] = useState(false);
  useEffect(() => { void run('load', async () => { const r = await api<{ config: KeyboardConfig; overlayUrl: string }>('/api/keyboard'); setSaved(r.config); setC(r.config); setUrl(r.overlayUrl); }); }, [run]);
  const started = useRef(0);
  useEffect(() => {
    setDown(NONE);
    if (!demo) return watchPageKeys(setDown);
    started.current = performance.now();
    const t = setInterval(() => setDown(demoKeys(performance.now() - started.current)), 90);
    return () => clearInterval(t);
  }, [demo]);

  // pictures chosen but not uploaded yet live only in this tab
  const [local, setLocal] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => () => { if (local) URL.revokeObjectURL(local.url); }, [local]);
  const set = (p: Partial<KeyboardConfig>) => setC(x => ({ ...x, ...p }));
  const applyArt = (art: KeyboardArt, blob: Blob, photos: KeyboardConfig['photos'] = null) => { setLocal({ blob, url: URL.createObjectURL(blob) }); set({ skin: 'upload', art, photos }); };
  // art from elsewhere replaces what the picture card was editing, so that card starts over
  const [round, setRound] = useState(0);
  const restart = () => setRound(n => n + 1);
  const size = keyboardCanvas(c), dirty = JSON.stringify(c) !== JSON.stringify(saved);
  const publish = () => run('save', async () => {
    let next = c;
    if (local && c.art) { next = { ...c, art: { ...c.art, asset: await uploadSheet(local.blob, 'Minhas teclas', 'teclas') } }; setC(next); setLocal(null); }
    await api('/api/keyboard', { method: 'PUT', body: next });
    const old = saved?.art?.asset;
    if (old && old !== next.art?.asset) await api(`/api/assets/${old}`, { method: 'DELETE' }).catch(() => {});  // replaced, nothing uses it anymore
    setSaved(next);
  }, 'Publicado. O OBS já mostra o novo visual.');

  return <>
    <PageHeader title="Teclas na tela" sub="Mostra na live as teclas que você aperta no jogo. Escolha o visual, adicione o script no OBS uma vez e pronto." />
    {!saved ? <Spinner /> : <div className="space-y-6">
      <section className="overflow-hidden rounded-xl border border-line bg-card" aria-label="Suas teclas">
        <div className="checker flex justify-center p-6"><div className="w-full" style={{ maxWidth: Math.min(560, size.width) }}><KeyboardView config={c} down={down} artSrc={local?.url} /></div></div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line p-4">
          <p className="min-w-0 flex-1 basis-64 text-sm text-mute">Aperte as teclas aqui para testar o visual.</p>
          <Button onClick={() => setDemo(d => !d)} aria-pressed={demo}><Keyboard size={16} />{demo ? 'Parar demonstração' : 'Demonstração'}</Button>
          <CopyUrl url={url} />
          <Button variant="primary" onClick={publish} disabled={!dirty} busy={busy === 'save'}><Upload size={15} />{dirty ? 'Publicar' : 'Publicado'}</Button>
        </div>
      </section>

      <PressFxCard fx={c.fx} onChange={fx => { if (fx.effect !== c.fx.effect) setDemo(fx.effect !== 'none'); set({ fx }); }} note={`Com efeito ou brilho, o desenho ganha uma folga em volta. No OBS, use ${size.width} × ${size.height} para as teclas ficarem do mesmo tamanho.`} />

      <KeyPicturesCard key={round} config={c} src={local?.url} onArt={applyArt} onChange={p => { if (p.art === null) setLocal(null); set(p); }} />

      <ReadyKeysCard config={c} onArt={(art, blob) => { restart(); applyArt(art, blob); }} />

      <KeyArtCard config={c} src={local?.url} onUse={() => set({ skin: 'upload' })} onClear={() => { restart(); setLocal(null); set({ skin: 'drawn', art: null, photos: null }); }} onArt={(art, blob, added) => { restart(); applyArt(art, blob, withoutPhotos(c, added).photos); }} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Teclas">
          <div role="radiogroup" aria-label="Quais teclas mostrar" className="grid grid-cols-2 gap-2">
            {(Object.keys(KEYBOARD_LAYOUTS) as KeyboardLayout[]).map(l => <button key={l} role="radio" aria-checked={c.layout === l} title={KEYBOARD_LAYOUTS[l].description} onClick={() => set({ layout: l })} className={`flex flex-col ${chip(c.layout === l)}`}>
              <span className="flex h-24 w-full items-center justify-center"><span className="block" style={{ width: Math.min(130, (92 * KEYBOARD_LAYOUTS[l].width) / KEYBOARD_LAYOUTS[l].height) }}><KeyboardView config={{ ...c, layout: l, mouse: false }} down={NONE} artSrc={local?.url} /></span></span>
              <span className="mt-2 block font-medium">{KEYBOARD_LAYOUTS[l].name}</span></button>)}
          </div>
          <div className="mt-3"><Toggle checked={c.mouse} onChange={v => set({ mouse: v })} label="Mostrar o mouse" hint="Os dois botões, ao lado das teclas." /></div>
        </Card>

        <Card title="Cores" action={c.skin === 'upload' && <Button size="sm" variant="quiet" onClick={() => set({ skin: 'drawn' })}>Usar teclas simples</Button>}>
          {c.skin === 'upload' && <p className="mb-3 text-sm text-mute">No seu desenho, só as cores das letras valem.</p>}
          <div role="radiogroup" aria-label="Cores prontas" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PRESETS.map(p => { const on = JSON.stringify(p.colors) === JSON.stringify(c.colors); return <button key={p.id} role="radio" aria-checked={on} onClick={() => set({ colors: p.colors })} className={`flex items-center gap-2.5 ${chip(on)}`}>
              <span className="flex h-6 w-10 shrink-0 overflow-hidden rounded border border-line" aria-hidden="true">{[p.colors.key, p.colors.label, p.colors.pressed].map((x, i) => <i key={i} className="flex-1" style={{ background: x }} />)}</span>{p.name}</button>; })}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {KEYBOARD_COLOR_KEYS.map(k => <label key={k} className="flex items-center gap-2 text-[13px] text-mute">
              <input type="color" value={c.colors[k]} onChange={e => set({ colors: { ...c.colors, [k]: e.target.value.toUpperCase() } })} className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-line bg-bg p-0.5" />{COLOR_LABEL[k]}</label>)}
          </div>
        </Card>

        <Card title="Opções">
          <Toggle checked={c.glow} onChange={v => set({ glow: v })} label="Brilho ao apertar" />
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label={`Fundo da tecla: ${Math.round(c.keyOpacity * 100)}%`}><input type="range" className="w-full accent-accent" min={0} max={1} step={0.05} value={c.keyOpacity} onChange={e => set({ keyOpacity: Number(e.target.value) })} /></Field>
            <Field label={`Cantos arredondados: ${Math.round(c.radius * 200)}%`}><input type="range" className="w-full accent-accent" min={0} max={0.5} step={0.02} value={c.radius} onChange={e => set({ radius: Number(e.target.value) })} /></Field>
            <Field label="Esconder quando parado"><Select value={c.hideAfterSec} onChange={e => set({ hideAfterSec: Number(e.target.value) })}>{HIDE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          </div>
        </Card>
      </div>

      <Card title="Colocar no OBS">
        <ol className="list-decimal space-y-2.5 pl-5 text-sm text-mute [&_b]:text-ink">
          <li><a href="/kash-teclas.lua" download className="font-medium text-ink underline"><Download size={14} className="mr-1 inline" aria-hidden="true" />Baixe o script</a> e guarde em uma pasta que você não vai apagar.</li>
          <li>No OBS, abra <b>Ferramentas → Scripts</b>, clique em <b>+</b> e escolha o arquivo. Só precisa fazer isso uma vez.</li>
          <li>Copie a URL e adicione uma fonte <b>Navegador</b> com <b>{size.width}</b> de largura e <b>{size.height}</b> de altura.</li>
        </ol>
        <p className="mt-3 text-xs text-mute">Funciona no Windows. Se o jogo abre como administrador, abra o OBS como administrador também.</p>
        <p className="mt-2 text-xs text-mute">O script lê só as teclas do jogo, não grava e não envia nada pela internet. Quem assiste vê as teclas que aparecem no widget, até quando você escreve no chat. Para mostrar só no jogo, escreva parte do nome da janela dele nas opções do script, por exemplo <b className="text-ink">FiveM</b>.</p>
        <Button className="mt-3" size="sm" variant="quiet" busy={busy === 'token'} onClick={() => confirm('Gerar uma URL nova? A atual para de funcionar no OBS.') && run('token', async () => setUrl((await api('/api/keyboard/token', { method: 'POST' })).overlayUrl), 'URL nova pronta. Cole no OBS.')}><RotateCcw size={14} />Gerar URL nova</Button>
      </Card>
    </div>}
  </>;
}
