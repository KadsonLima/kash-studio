import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Volume2 } from 'lucide-react';
import { DJ_CHAT_WHO, type DjSettings, type DjVoiceOption, type MusicSettings } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { useLive } from '../lib/session.tsx';
import { useVoice } from '../lib/voice.ts';
import { Button, Card, Field, Select, Toggle, useAction } from './ui.tsx';

const EVERY: [number, string][] = [[30, '30 segundos'], [60, '1 minuto'], [120, '2 minutos'], [300, '5 minutos'], [600, '10 minutos']];
/** the DJ's voice in the widget: on or off, and how loud. Saves by itself */
export function DjCard() {
  const live = useLive();
  const { wake } = useVoice();
  const { run, busy } = useAction();
  const [dj, setDj] = useState<DjSettings | null>(null);
  const [voices, setVoices] = useState<DjVoiceOption[] | null>(null);
  useEffect(() => { void api<DjVoiceOption[]>('/api/dj/voices').then(setVoices).catch(() => {}); }, []);
  useEffect(() => { void api<MusicSettings>('/api/music/settings').then(s => setDj(s.dj)).catch(() => {}); }, []);
  if (!dj || !voices) return null;
  const silent = dj.voice === 'ana' && !voices.some(v => v.id === 'ana'), chosen = voices.some(v => v.id === dj.voice) ? dj.voice : 'jamaica';  // a voice taken away: the server uses the first one
  const save = (p: Partial<DjSettings>, ok?: string) => run('dj', async () => setDj((await api<MusicSettings>('/api/music/settings', { method: 'PATCH', body: { dj: p } })).dj), ok);
  return <Card title={<span className="flex items-center gap-2"><Volume2 size={16} className="text-accent" />Voz do DJ</span>} action={<Link to="/music/dj" className="text-sm text-mute hover:text-ink">Quando ele fala</Link>}>
    <Toggle label="DJ falar" hint={`Responde em voz alta quando você chama: "${wake}, pula". Para ele falar também com o chat, use as opções abaixo.`} checked={dj.enabled} disabled={busy === 'dj'} onChange={v => save({ enabled: v }, v ? 'O DJ vai falar' : 'O DJ ficou quieto')} />
    {dj.enabled && <>
      {voices.length > 1 && <div role="radiogroup" aria-label="Quem é o DJ" className="mt-3 grid grid-cols-2 gap-2">
        {voices.map(v => <button key={v.id} type="button" role="radio" aria-checked={chosen === v.id} disabled={busy === 'dj'} onClick={() => chosen !== v.id && save({ voice: v.id }, `Agora quem fala é: ${v.name}`)}
          className={`cursor-pointer rounded-lg border p-3 text-left text-sm ${chosen === v.id ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}><b className="block font-medium">{v.name}</b><span className="text-xs text-mute">{v.description}</span></button>)}
      </div>}
      <label className="mt-2 flex items-center gap-3 text-sm"><span className="shrink-0">Volume da voz</span>
        <input type="range" min={0} max={100} step={5} value={dj.volume} className="w-full accent-accent" onChange={e => setDj({ ...dj, volume: +e.target.value })} onPointerUp={() => save({ volume: dj.volume })} onKeyUp={() => save({ volume: dj.volume })} />
        <span className="w-8 text-right text-xs text-mute">{dj.volume}</span></label>
      <div className="mt-3 border-t border-line pt-2">
        <Toggle label="Falar quando o chat mexe na música" hint="Quando alguém do chat adiciona uma música ou pula a que está tocando." checked={dj.chatMusic} disabled={busy === 'dj'} onChange={v => save({ chatMusic: v }, v ? 'O DJ vai falar dos pedidos do chat' : 'O DJ não fala mais dos pedidos do chat')} />
        <Toggle label="Conversar com o chat" hint='Quem escrever "!dj tem alguma piada?" ouve a resposta na live. É só conversa: por aqui ninguém pula nem pede música.' checked={dj.chat} disabled={busy === 'dj'} onChange={v => save({ chat: v }, v ? 'O chat pode conversar com o DJ' : 'O DJ não responde mais o chat')} />
        {(dj.chat || dj.chatMusic) && <div className="mt-2 space-y-3">
          {dj.chat && <Field label="Quem pode conversar"><Select value={dj.chatWho} disabled={busy === 'dj'} onChange={e => save({ chatWho: e.target.value as DjSettings['chatWho'] }, 'Salvo')}>{Object.entries(DJ_CHAT_WHO).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select></Field>}
          <Field label="Com o chat, falar no máximo a cada" hint={dj.chat ? 'Na conversa, cada pessoa ainda espera pelo menos 3 minutos.' : undefined}><Select value={dj.chatEverySec} disabled={busy === 'dj'} onChange={e => save({ chatEverySec: +e.target.value }, 'Salvo')}>
            {EVERY.map(([s, t]) => <option key={s} value={s}>{t}</option>)}{!EVERY.some(([s]) => s === dj.chatEverySec) && <option value={dj.chatEverySec}>{dj.chatEverySec} segundos</option>}</Select></Field>
          {live.connected && live.chat !== 'connected' && <p className="text-xs text-mute">O chat da Twitch não está conectado. Ligue em <Link className="text-ink underline" to="/integrations">Integrações</Link>.</p>}
        </div>}
      </div>
      <Button size="sm" className="mt-3" disabled={!live.state?.playerConnected || silent} busy={busy === 'test'} onClick={() => run('test', () => api('/api/music/dj', { body: { moment: 'called' } }))}>Testar no widget</Button>
      <p className="mt-3 text-xs text-mute">{silent ? 'Esta voz ainda não foi gravada. Até lá, o DJ fica em silêncio.' : !live.state?.playerConnected ? 'Abra o widget de música no OBS para ouvir.' : 'O som sai pelo widget de música no OBS, e a música abaixa enquanto ele fala.'}</p>
    </>}
  </Card>;
}
