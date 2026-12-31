import { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { DjSettings, MusicSettings } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { useLive } from '../lib/session.tsx';
import { useVoice } from '../lib/voice.ts';
import { djRecorded } from '../overlay/dj.ts';
import { Button, Card, Toggle, useAction } from './ui.tsx';

/** the DJ's voice in the widget: on or off, and how loud. Saves by itself */
export function DjCard() {
  const live = useLive();
  const { wake } = useVoice();
  const { run, busy } = useAction();
  const [dj, setDj] = useState<DjSettings | null>(null);
  useEffect(() => { void api<MusicSettings>('/api/music/settings').then(s => setDj(s.dj)).catch(() => {}); }, []);
  if (!dj) return null;
  const save = (p: Partial<DjSettings>, ok?: string) => run('dj', async () => setDj((await api<MusicSettings>('/api/music/settings', { method: 'PATCH', body: { dj: p } })).dj), ok);
  return <Card title={<span className="flex items-center gap-2"><Volume2 size={16} className="text-accent" />Voz do DJ</span>}>
    <Toggle label="DJ falar" hint={`Responde em voz alta quando você chama: "${wake}, pula". Os comandos do chat não fazem ele falar.`} checked={dj.enabled} disabled={busy === 'dj'} onChange={v => save({ enabled: v }, v ? 'O DJ vai falar' : 'O DJ ficou quieto')} />
    {dj.enabled && <>
      <label className="mt-2 flex items-center gap-3 text-sm"><span className="shrink-0">Volume da voz</span>
        <input type="range" min={0} max={100} step={5} value={dj.volume} className="w-full accent-accent" onChange={e => setDj({ ...dj, volume: +e.target.value })} onPointerUp={() => save({ volume: dj.volume })} onKeyUp={() => save({ volume: dj.volume })} />
        <span className="w-8 text-right text-xs text-mute">{dj.volume}</span></label>
      <Button size="sm" className="mt-3" disabled={!live.state?.playerConnected || !djRecorded} busy={busy === 'test'} onClick={() => run('test', () => api('/api/music/dj', { body: { moment: 'called' } }))}>Testar no widget</Button>
      <p className="mt-3 text-xs text-mute">{!djRecorded ? 'As falas ainda não foram gravadas. Até lá, o DJ fica em silêncio.' : !live.state?.playerConnected ? 'Abra o widget de música no OBS para ouvir.' : 'O som sai pelo widget de música no OBS, e a música abaixa enquanto ele fala.'}</p>
    </>}
  </Card>;
}
