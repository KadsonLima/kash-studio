import { useState } from 'react';
import { Download, ImagePlus, Trash2 } from 'lucide-react';
import { KEYBOARD_LAYOUTS, type KeyboardArt, type KeyboardConfig } from '@kash/contracts';
import { save } from '../lib/pieces.ts';
import { Button, Card, useAction } from '../shell/ui.tsx';
import { KeyboardView } from './KeyboardView.tsx';
import { buildKeyArt, keyTemplateZip } from './keyArt.ts';

const NONE: ReadonlySet<string> = new Set();
export function KeyArtCard({ config: c, src, onUse, onClear, onArt }: { config: KeyboardConfig; src?: string; onUse: () => void; onClear: () => void; onArt: (art: KeyboardArt, blob: Blob, added: string[]) => void }) {
  const { run, busy } = useAction();
  const [drag, setDrag] = useState(false);
  const [ignored, setIgnored] = useState<string[]>([]);
  const { art } = c, active = c.skin === 'upload';
  const add = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.length) void run('art', async () => { setIgnored([]); const r = await buildKeyArt(files, art && { art, url: src ?? `/media/${art.asset}` }); setIgnored(r.ignored); onArt(r.art, r.blob, r.added); }, 'Teclas prontas. Confira e clique em Publicar.');
  };
  const own = art ? KEYBOARD_LAYOUTS[c.layout].keys.filter(([id]) => art.parts[id] || art.parts[`${id}-on`]).length : 0;

  return <Card title="Com o seu desenho (Photoshop)">
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4 text-sm text-mute">
        <p>Edite só o <b className="text-ink">tecla.png</b> e ele vale para todas as teclas, com a letra por cima. Quer uma tecla diferente? Envie o PNG dela, como <b className="text-ink">w.png</b> ou <b className="text-ink">shift.png</b>.</p>
        <Button onClick={() => run('zip', async () => save(await keyTemplateZip(c.layout, c), `teclas-${c.layout}.zip`))} busy={busy === 'zip'}><Download size={15} />Baixar modelo {KEYBOARD_LAYOUTS[c.layout].name}</Button>
      </div>
      <div className="space-y-3">
        <label onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
          className={`relative flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center text-sm focus-within:border-accent ${drag ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>
          <ImagePlus size={20} aria-hidden="true" /><span className="font-medium">{busy === 'art' ? 'Montando…' : art ? 'Enviar ou trocar teclas' : 'Enviar o seu desenho'}</span>
          <span className="text-xs text-mute">Arraste os PNG para cá ou clique e selecione.{art && ' O que você não enviar continua igual.'}</span>
          <input type="file" multiple accept="image/png,image/webp" className="sr-only" disabled={busy === 'art'} onChange={e => { add(e.target.files); e.target.value = ''; }} />
        </label>
        {!!ignored.length && <p role="status" className="text-sm text-live">Não reconheci: {ignored.slice(0, 5).join(', ')}{ignored.length > 5 && ` e mais ${ignored.length - 5}`}. Use os nomes do modelo.</p>}
        {art && <button type="button" aria-pressed={active} onClick={onUse} className={`flex w-full items-center gap-4 rounded-lg border p-3 text-left text-sm ${active ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>
          <span className="block w-28 shrink-0"><KeyboardView config={{ ...c, skin: 'upload', mouse: false }} artSrc={src} down={NONE} /></span>
          <span><b className="block font-medium">{active ? 'Usando o seu desenho' : 'Usar o seu desenho'}</b><span className="text-xs text-mute">{[(art.parts.KEY || art.parts['KEY-on']) && 'Um desenho para todas', own > 0 && (own === 1 ? '1 tecla própria' : `${own} teclas próprias`)].filter(Boolean).join(', ') || 'Nenhuma tecla própria neste formato'}.</span></span>
        </button>}
        {art && <Button size="sm" variant="quiet" onClick={() => { if (confirm('Tirar o seu desenho e começar de novo? Ele só sai da live quando você publicar.')) { setIgnored([]); onClear(); } }}><Trash2 size={14} />Começar de novo</Button>}
      </div>
    </div>
  </Card>;
}
