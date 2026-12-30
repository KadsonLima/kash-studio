import { useState } from 'react';
import { Download, ImagePlus } from 'lucide-react';
import { CONTROLLER_PARTS, CONTROLLER_SKINS, CONTROLLER_SKIN_IDS, type ControllerArt, type ControllerSkin } from '@kash/contracts';
import { Button, Card, Field, Select, useAction } from '../shell/ui.tsx';
import { ArtView } from './ArtView.tsx';
import { buildArt, templateZip } from './art.ts';
import { EMPTY_PAD } from './pad.ts';

export function ArtCard({ art, src, active, onUse, onArt }: { art: ControllerArt | null; src?: string; active: boolean; onUse: () => void; onArt: (art: ControllerArt, blob: Blob) => void }) {
  const { run, busy } = useAction();
  const [skin, setSkin] = useState<ControllerSkin>('xbox-black');
  const [drag, setDrag] = useState(false);
  const [ignored, setIgnored] = useState<string[]>([]);
  const download = () => run('zip', async () => {
    const url = URL.createObjectURL(await templateZip(skin)), a = document.createElement('a');
    a.href = url; a.download = `controle-${skin}.zip`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
  const add = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.length) void run('art', async () => { setIgnored([]); const r = await buildArt(files, art && { art, url: src ?? `/media/${art.asset}` }); setIgnored(r.ignored); onArt(r.art, r.blob); }, 'Peças prontas. Confira e clique em Publicar.');
  };
  const missing = art ? CONTROLLER_PARTS.filter(p => !art.parts[`${p}-apertado`]) : [];

  return <Card title="Com a sua arte">
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <p className="text-sm text-mute">Baixe um modelo com cada peça em um PNG, edite no Photoshop ou outro editor e envie de volta. Mantenha o nome e o tamanho dos arquivos: a peça aparece onde você a deixar.</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-44"><Field label="Começar pelo modelo"><Select value={skin} onChange={e => setSkin(e.target.value as ControllerSkin)}>{CONTROLLER_SKIN_IDS.map(s => <option key={s} value={s}>{CONTROLLER_SKINS[s].name}</option>)}</Select></Field></div>
          <Button onClick={download} busy={busy === 'zip'}><Download size={15} />Baixar modelo</Button>
        </div>
      </div>
      <div className="space-y-3">
        <label onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
          className={`relative flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center text-sm focus-within:border-accent ${drag ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>
          <ImagePlus size={20} aria-hidden="true" /><span className="font-medium">{busy === 'art' ? 'Montando…' : art ? 'Enviar ou trocar peças' : 'Enviar as peças'}</span>
          <span className="text-xs text-mute">Arraste os PNG para cá ou clique e selecione todos.{art && ' Para mudar um botão, envie só ele.'}</span>
          <input type="file" multiple accept="image/png,image/webp" className="sr-only" disabled={busy === 'art'} onChange={e => { add(e.target.files); e.target.value = ''; }} />
        </label>
        {!!ignored.length && <p role="status" className="text-sm text-live">Não reconheci: {ignored.slice(0, 5).join(', ')}{ignored.length > 5 && ` e mais ${ignored.length - 5}`}. Use os nomes do modelo.</p>}
        {art && <button type="button" aria-pressed={active} onClick={onUse} className={`flex w-full items-center gap-4 rounded-lg border p-3 text-left text-sm ${active ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>
          <span className="block w-28 shrink-0"><ArtView art={art} src={src} pad={EMPTY_PAD} opacity={1} /></span>
          <span><b className="block font-medium">{active ? 'Usando a sua arte' : 'Usar a sua arte'}</b><span className="text-xs text-mute">{missing.length ? `Não acendem ao apertar: ${missing.join(', ')}.` : 'Todas as peças enviadas.'}</span></span>
        </button>}
      </div>
    </div>
  </Card>;
}
