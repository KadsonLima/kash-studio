import { useState } from 'react';
import type { KeyboardArt, KeyboardConfig } from '@kash/contracts';
import { Card, useAction } from '../shell/ui.tsx';
import { KeyboardView } from './KeyboardView.tsx';
import { READY_ART, READY_KEYS, readySheet } from './readyKeys.ts';

const W: ReadonlySet<string> = new Set(['W']);
export function ReadyKeysCard({ config: c, onArt }: { config: KeyboardConfig; onArt: (art: KeyboardArt, blob: Blob) => void }) {
  const { run, busy } = useAction();
  const [picked, setPicked] = useState<string | null>(null);
  const pick = (id: string) => {
    if (c.art && !picked && !confirm('Trocar o desenho que está nas teclas por este? O atual é apagado quando você publicar.')) return;
    void run(id, async () => {
      const r = await fetch(readySheet(id));
      if (!r.ok) throw new Error('não deu para carregar estas teclas, tente de novo');
      onArt(READY_ART, await r.blob()); setPicked(id);
    }, 'Teclas prontas. Confira e clique em Publicar.');
  };
  return <Card title="Teclas prontas">
    <div className="grid gap-3 sm:grid-cols-2">
      {READY_KEYS.map(k => { const on = picked === k.id && c.skin === 'upload' && !!c.art; return <button key={k.id} type="button" aria-pressed={on} disabled={!!busy} onClick={() => pick(k.id)} className={`flex items-center gap-4 rounded-lg border p-3 text-left text-sm ${on ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>
        <span className="block w-32 shrink-0"><KeyboardView config={{ ...c, skin: 'upload', art: READY_ART, photos: null, layout: 'wasd', mouse: false, fx: { ...c.fx, effect: 'none' } }} artSrc={readySheet(k.id)} down={W} /></span>
        <span><b className="block font-medium">{busy === k.id ? 'Carregando…' : k.name}</b><span className="text-xs text-mute">{k.description}</span></span>
      </button>; })}
    </div>
    <p className="mt-3 text-xs text-mute">Servem em qualquer formato: escolha em Teclas, mais abaixo. Clique em Publicar para mostrar na live.</p>
  </Card>;
}
