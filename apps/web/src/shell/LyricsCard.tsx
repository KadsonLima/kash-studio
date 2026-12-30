import { MicVocal } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useLive } from '../lib/session.tsx';
import { currentLine } from '../widget/lyrics.ts';
import { Button, Card, Toggle, useAction } from './ui.tsx';

const step = 0.5;

/** turn the synced lyrics on, see whether this song has them, and nudge them when they run ahead or behind */
export function LyricsCard() {
  const live = useLive(), s = live.state;
  const { run, busy } = useAction();
  if (!s) return null;
  const on = s.lyricsStatus !== 'off', off = s.lyricsOffset;
  const move = (v: number) => run('lyr', () => api('/api/music/lyrics-offset', { method: 'PUT', body: { offset: v } }).then(live.setState));
  const line = s.lyrics?.[currentLine(s.lyrics, live.progress.position, off)]?.[1] || '♪';
  return <Card title={<span className="flex items-center gap-2"><MicVocal size={16} className="text-accent" />Letra na tela</span>}>
    <Toggle label="Mostrar a letra no ritmo da música" checked={on} disabled={busy === 'lyron'}
      hint="Aparece na peça Letra sincronizada do widget; o modelo Completo já tem. As letras têm direitos autorais: ligue só se puder exibi-las."
      onChange={v => void run('lyron', () => api('/api/music/settings', { method: 'PATCH', body: { lyricsEnabled: v } }).then(() => api('/api/music/state')).then(live.setState as (x: unknown) => void))} />
    {on && s.current && <div className="mt-2 border-t border-line pt-3 text-sm">
      {s.lyricsStatus === 'found' ? <>
        <p className="truncate font-medium">{line}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={busy === 'lyr'} onClick={() => move(off - step)}>Adiantar</Button>
          <Button size="sm" disabled={busy === 'lyr'} onClick={() => move(off + step)}>Atrasar</Button>
          <span className="text-xs text-mute">{off ? `${Math.abs(off).toLocaleString('pt-BR')} s ${off > 0 ? 'mais tarde' : 'mais cedo'}. Fica salvo para este vídeo.` : 'Fora do tempo? Ajuste de meio em meio segundo.'}</span>
          {off !== 0 && <Button size="sm" variant="quiet" onClick={() => move(0)}>Voltar ao original</Button>}
        </div>
      </> : <p className="text-xs text-mute">{s.lyricsStatus === 'none' ? 'Não achei uma letra no tempo deste vídeo.' : s.playerConnected ? 'Procurando a letra…' : 'A letra é procurada quando a música começa a tocar no OBS.'}</p>}
    </div>}
  </Card>;
}
