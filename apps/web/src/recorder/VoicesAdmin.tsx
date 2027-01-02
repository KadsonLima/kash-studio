import { useEffect, useRef, useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import { api } from '../lib/api.ts';
import { Button, Card, Input, Pill, Toggle, useAction } from '../shell/ui.tsx';
import { ALL_LINES, textOf } from './lines.ts';

interface Voice { id: string; name: string; description: string; base: string | null; live: boolean; login: string; lines: number; recordings: { id: string; line: string; approved: boolean }[] }

/** the admin hears what was recorded, approves it and puts the voice in the DJ's list */
export function VoicesAdmin() {
  const [list, setList] = useState<Voice[]>([]), { run } = useAction();
  const load = () => api<Voice[]>('/api/admin/dj-voices').then(setList);
  useEffect(() => { void run('load', load); }, [run]);
  return <Card className="mt-6" title="Vozes do DJ">
    {list.length ? <div className="divide-y divide-line">{list.map(v => <VoiceRow key={v.id} v={v} load={load} />)}</div>
      : <p className="text-sm text-mute">Nenhuma voz gravada. Na lista de usuários, mude o papel de alguém para Gravador de voz: a página Gravar voz aparece no menu da pessoa.</p>}
  </Card>;
}

function VoiceRow({ v, load }: { v: Voice; load: () => Promise<void> }) {
  const { run, busy } = useAction(), audio = useRef<HTMLAudioElement | null>(null);
  const [name, setName] = useState(v.name), [about, setAbout] = useState(v.description);
  useEffect(() => () => audio.current?.pause(), []);
  const wait = v.recordings.filter(r => !r.approved), ok = v.recordings.length - wait.length;
  const patch = (body: object, msg: string) => run('v', () => api(`/api/admin/dj-voices/${v.id}`, { method: 'PATCH', body }).then(load), msg);
  const play = (id: string) => { audio.current?.pause(); audio.current = new Audio(`/api/dj/recordings/${id}`); void audio.current.play().catch(() => {}); };
  return <div className="py-4 first:pt-0 last:pb-0">
    <div className="flex flex-wrap items-center gap-2 text-sm"><b>{v.name}</b><span className="text-mute">{v.login}</span><Pill>{v.lines} de {ALL_LINES.length} falas</Pill>{wait.length > 0 && <Pill tone="accent">{wait.length} para aprovar</Pill>}{v.base && <Pill>completa a voz que já vem no site</Pill>}</div>
    {!v.base && <div className="mt-3 flex flex-wrap gap-2"><Input className="max-w-48" maxLength={30} value={name} onChange={e => setName(e.target.value)} aria-label="Nome da voz" /><Input className="max-w-sm" maxLength={80} placeholder="Como ela é (aparece para os streamers)" value={about} onChange={e => setAbout(e.target.value)} aria-label="Descrição da voz" />
      <Button disabled={!name.trim() || (name === v.name && about === v.description)} onClick={() => patch({ name, description: about }, 'Voz salva')}>Salvar</Button></div>}
    <Toggle label={v.base ? 'Usar as falas aprovadas no DJ' : 'Streamers podem escolher esta voz'} hint={ok ? `${ok} aprovadas` : 'Aprove alguma fala primeiro'} checked={v.live} disabled={!!busy || (!ok && !v.live)} onChange={live => patch({ live }, live ? 'Voz no ar' : 'Voz fora do ar')} />
    {wait.length > 0 && <Button size="sm" variant="primary" disabled={!!busy} onClick={() => patch({ approve: wait.map(r => r.id) }, 'Falas aprovadas')}>Aprovar as {wait.length}</Button>}
    {v.recordings.length > 0 && <details className="mt-3" open={wait.length > 0}><summary className="cursor-pointer text-sm text-mute">Ouvir as gravações</summary>
      <ul className="mt-2 max-h-80 space-y-1 overflow-y-auto">{[...wait, ...v.recordings.filter(r => r.approved)].map(r => <li key={r.id} className="flex items-center gap-2 text-sm">
        <Button size="icon" variant="quiet" aria-label={`Ouvir: ${textOf(r.line)}`} title="Ouvir" onClick={() => play(r.id)}><Play size={15} /></Button><span className="min-w-0 flex-1">{textOf(r.line)}</span>
        {r.approved ? <Pill tone="ok">Aprovada</Pill> : <Button size="sm" disabled={!!busy} onClick={() => patch({ approve: [r.id] }, 'Fala aprovada')}>Aprovar</Button>}
        <Button size="icon" variant="quiet" aria-label={`Apagar: ${textOf(r.line)}`} title="Apagar" disabled={!!busy} onClick={() => confirm('Apagar esta gravação? Não dá para desfazer.') && run('v', () => api(`/api/admin/dj-recordings/${r.id}`, { method: 'DELETE' }).then(load), 'Gravação apagada')}><Trash2 size={15} /></Button></li>)}</ul></details>}
  </div>;
}
