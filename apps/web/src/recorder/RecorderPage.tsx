import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Mic, Play, Square, Trash2 } from 'lucide-react';
import { DJ_LINES } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.tsx';
import { Button, Card, PageHeader, Pill, Spinner, useAction, useToast } from '../shell/ui.tsx';
import { ALL_LINES, PARTS, textOf, WHEN } from './lines.ts';
import { lineToWav, MAX_LINE_SEC } from './sound.ts';

interface Take { id: string; line: string; approved: boolean }
interface Mine { consent: boolean; live: boolean; name: string; recordings: Take[]; ready: string[] }

/** people with the "recorder" role record the lines of a DJ voice here */
export default function RecorderPage() {
  const { me } = useSession(), toast = useToast(), { run, busy } = useAction();
  const [mine, setMine] = useState<Mine | null>(null), [agree, setAgree] = useState(false), [missing, setMissing] = useState(false);
  const [line, setLine] = useState<string | null>(null), [saving, setSaving] = useState<string | null>(null);
  const mic = useRef<MediaStream | null>(null), rec = useRef<MediaRecorder | null>(null), audio = useRef<HTMLAudioElement | null>(null), starting = useRef(false), gone = useRef(false);
  const allowed = me?.role === 'recorder' || me?.role === 'admin';
  useEffect(() => { if (allowed) void run('load', () => api<Mine>('/api/dj/mine').then(setMine)); }, [allowed, run]);
  useEffect(() => { gone.current = false; return () => { gone.current = true; if (rec.current?.state === 'recording') rec.current.stop(); mic.current?.getTracks().forEach(t => t.stop()); audio.current?.pause(); }; }, []);
  if (!allowed) return <Navigate to="/dashboard" replace />;
  if (!mine) return <Spinner />;

  if (!mine.consent) return <>
    <PageHeader title="Gravar voz" sub="Grave as falas e vire uma das vozes do DJ." />
    <Card title="Antes de começar" className="max-w-2xl">
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-mute">
        <li>Suas gravações ficam guardadas no Jamaica Studio. Só você e a administração ouvem, até serem aprovadas.</li>
        <li>Depois de aprovada, qualquer streamer do site pode escolher a sua voz para o DJ, e ela toca nas lives.</li>
        <li>Você pode apagar qualquer gravação aqui. Apagar a conta apaga todas.</li>
      </ul>
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm"><input type="checkbox" className="mt-0.5 accent-accent" checked={agree} onChange={e => setAgree(e.target.checked)} />Tenho 18 anos ou mais, a voz é minha e autorizo esse uso.</label>
      <Button className="mt-4" variant="primary" disabled={!agree} busy={busy === 'ok'} onClick={() => run('ok', () => api<Mine>('/api/dj/mine', { body: { consent: true } }).then(setMine))}>Começar a gravar</Button>
    </Card>
  </>;

  const takes = (l: string) => mine.recordings.filter(r => r.line === l), done = (l: string) => takes(l).length > 0 || mine.ready.includes(l);
  const play = (id: string) => { audio.current?.pause(); audio.current = new Audio(`/api/dj/recordings/${id}`); audio.current.play().catch(() => toast('error', 'não consegui tocar essa gravação')); };
  const start = async (l: string) => {
    if (starting.current || rec.current?.state === 'recording') return;
    starting.current = true; audio.current?.pause();
    try {
      if (!mic.current?.active) mic.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false } });
      if (gone.current) return mic.current.getTracks().forEach(t => t.stop());
      const parts: Blob[] = [], r = rec.current = new MediaRecorder(mic.current, { audioBitsPerSecond: 160_000 }), limit = setTimeout(() => r.state === 'recording' && r.stop(), MAX_LINE_SEC * 1000);
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = async () => {
        clearTimeout(limit); setLine(null);
        if (gone.current) return;
        setSaving(l);
        try {
          const form = new FormData(); form.append('file', await lineToWav(new Blob(parts, { type: r.mimeType })), `${l}.wav`);
          const t = await api<Take>(`/api/dj/recordings/${l}`, { form });
          setMine(m => m && { ...m, recordings: [...m.recordings.filter(x => x.line !== l || x.approved), t] });
        } catch (e) { toast('error', e instanceof Error ? e.message : String(e)); }
        setSaving(null);
      };
      r.start(); setLine(l);
    } catch (e) { toast('error', (e as Error).name === 'NotAllowedError' ? 'O navegador bloqueou o microfone. Clique no ícone ao lado do endereço e permita.' : 'Não achei o microfone. Veja se ele está ligado.'); }
    finally { starting.current = false; }
  };
  const count = ALL_LINES.filter(done).length, waiting = mine.recordings.filter(r => !r.approved).length;

  return <>
    <PageHeader title="Gravar voz" sub="Clique em Gravar, fale e clique em Parar. Pode mudar as palavras para o seu jeito, mantendo o sentido. Cada fala é salva na hora." />
    <div className="sticky top-0 z-10 mb-5 rounded-xl border border-line bg-card px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><span><b>{count}</b> de {ALL_LINES.length} gravadas{waiting > 0 && <span className="text-mute"> · {waiting} esperando aprovação</span>}</span>
        <label className="flex cursor-pointer items-center gap-2 text-mute"><input type="checkbox" className="accent-accent" checked={missing} onChange={e => setMissing(e.target.checked)} />Só as que faltam</label></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full bg-brand" style={{ width: `${(count / ALL_LINES.length) * 100}%` }} /></div>
    </div>
    {PARTS.map(p => <section key={p.title} className="mb-8"><h2 className="mb-3 text-lg font-semibold">{p.title}</h2>
      <div className="grid gap-4 lg:grid-cols-2">{p.moments.map(m => {
        const lines = (DJ_LINES[m] as readonly string[]).filter(l => !missing || !done(l) || l === line || l === saving);
        return lines.length > 0 && <Card key={m} title={WHEN[m]}><ul className="space-y-3">{lines.map(l => {
          const t = takes(l), last = t.find(x => !x.approved) ?? t[0], on = line === l;
          return <li key={l} data-line={l} className="flex flex-wrap items-center gap-2">
            <div className="min-w-48 flex-1 text-sm"><p>{textOf(l)}</p><div className="mt-1 flex gap-1.5">
              {t.some(x => x.approved) ? <Pill tone="ok">Aprovada</Pill> : mine.ready.includes(l) && <Pill tone="ok">Já no site</Pill>}{t.some(x => !x.approved) && <Pill tone="accent">{t.length > 1 ? 'Nova versão em análise' : 'Em análise'}</Pill>}</div></div>
            {last && !on && <><Button size="icon" variant="quiet" aria-label={`Ouvir: ${textOf(l)}`} title="Ouvir" disabled={!!line} onClick={() => play(last.id)}><Play size={16} /></Button>
              <Button size="icon" variant="quiet" aria-label={`Apagar: ${textOf(l)}`} title="Apagar" disabled={!!line || !!busy || !!saving} onClick={() => confirm('Apagar esta gravação?') && run('del', () => api<Mine>(`/api/dj/recordings/${last.id}`, { method: 'DELETE' }).then(setMine))}><Trash2 size={16} /></Button></>}
            <Button size="sm" variant={on ? 'danger' : 'ghost'} busy={saving === l} disabled={(!!line && !on) || !!saving} onClick={() => (on ? rec.current?.stop() : void start(l))}>{on ? <><Square size={13} />Parar</> : <><Mic size={14} />{last ? 'Gravar de novo' : 'Gravar'}</>}</Button>
          </li>; })}</ul></Card>; })}</div></section>)}
  </>;
}
