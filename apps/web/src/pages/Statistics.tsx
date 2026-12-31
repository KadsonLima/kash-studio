import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { api, hours } from '../lib/api.ts';
import { useLive } from '../lib/session.tsx';
import { Button, Card, PageHeader, Spinner, inputCls } from '../shell/ui.tsx';
import { useControl } from '../shell/music.tsx';

interface Stats {
  totals: { requests: number; plays: number; skips: number; votes: number; failures: number; playedSec: number; participants: number };
  topUsers: { login: string; name: string; count: number }[]; topSongs: { videoId: string; title: string; count: number }[]; byHour: number[];
}
const RANGES = { today: 'Hoje', '7d': '7 dias', '30d': '30 dias', all: 'Tudo', custom: 'Período' } as const;
type Range = keyof typeof RANGES;

function bounds(r: Range, from: string, to: string): [Date, Date] {
  const end = new Date(Date.now() + 60_000), start = new Date();
  if (r === 'today') start.setHours(0, 0, 0, 0);
  else if (r === '7d') start.setTime(Date.now() - 7 * 864e5);
  else if (r === '30d') start.setTime(Date.now() - 30 * 864e5);
  else if (r === 'all') start.setTime(0);
  else return [new Date(`${from}T00:00`), new Date(new Date(`${to}T00:00`).getTime() + 864e5)];
  return [start, end];
}

export default function Statistics() {
  const live = useLive();
  const { control } = useControl();
  const [range, setRange] = useState<Range>('7d');
  const today = new Date().toLocaleDateString('sv');  // YYYY-MM-DD in local time
  const [from, setFrom] = useState(today), [to, setTo] = useState(today);
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => {
    const [a, b] = bounds(range, from, to);
    if (isNaN(+a) || isNaN(+b)) return;
    setS(null);
    void api<Stats>(`/api/music/stats?from=${a.toISOString()}&to=${b.toISOString()}&tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`).then(setS);
  }, [range, from, to]);
  const peak = s ? Math.max(1, ...s.byHour) : 1;

  return <>
    <PageHeader title="Estatísticas" sub="Contadas a partir do histórico do canal. Zerar o ranking do widget não apaga nada daqui." />
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <div role="radiogroup" aria-label="Período" className="flex rounded-lg border border-line p-0.5">
        {(Object.keys(RANGES) as Range[]).map(r => <button key={r} role="radio" aria-checked={range === r} onClick={() => setRange(r)} className={`rounded-md px-3 py-1.5 text-sm ${range === r ? 'bg-card' : 'text-mute hover:text-ink'}`}>{RANGES[r]}</button>)}
      </div>
      {range === 'custom' && <><input type="date" className={`${inputCls} w-40`} value={from} onChange={e => setFrom(e.target.value)} aria-label="De" /><input type="date" className={`${inputCls} w-40`} value={to} onChange={e => setTo(e.target.value)} aria-label="Até" /></>}
    </div>
    {!s ? <Spinner /> : <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        {([['Pedidos', s.totals.requests], ['Reproduções', s.totals.plays], ['Puladas', s.totals.skips], ['Votos', s.totals.votes], ['Falhas', s.totals.failures], ['Participantes', s.totals.participants], ['Tempo tocado', hours(s.totals.playedSec)]] as const).map(([l, v]) =>
          <div key={l} className="rounded-xl border border-line bg-card px-4 py-3"><p className="wide text-2xl font-bold">{v}</p><p className="text-xs text-mute">{l}</p></div>)}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Quem mais pediu"><Ranked rows={s.topUsers.map(u => [u.name, u.count])} empty="Sem pedidos no período." /></Card>
        <Card title="Músicas mais tocadas"><Ranked rows={s.topSongs.map(u => [u.title, u.count])} empty="Nada tocou no período." /></Card>
        <Card title="Pedidos por hora" className="lg:col-span-2">
          <div className="flex h-40 gap-1" role="img" aria-label={`Pedidos por hora; pico às ${s.byHour.indexOf(Math.max(...s.byHour))}h`}>
            {s.byHour.map((n, h) => <div key={h} className="flex flex-1 flex-col items-center gap-1" title={`${h}h: ${n} pedidos`}>
              {/* the bar's % needs a parent with a definite height */}
              <div className="relative w-full flex-1"><div className="absolute inset-x-0 bottom-0 rounded-t bg-accent/80" style={{ height: `${(n / peak) * 100}%`, minHeight: n ? 3 : 0 }} /></div>
              <span className="h-4 text-[10px] text-mute">{h % 3 === 0 ? h : ''}</span>
            </div>)}
          </div>
        </Card>
      </div>
    </>}
    <Card className="mt-6" title={<span className="flex items-center gap-2"><Trophy size={16} className="text-accent" />Ranking do widget (Top DJs)</span>}
      action={<Button size="sm" variant="danger" onClick={() => confirm('Zerar o ranking mostrado no widget? O histórico e estas estatísticas continuam.') && control('resetRanking')}>Zerar ranking</Button>}>
      <Ranked rows={(live.state?.ranking ?? []).map(r => [r.name, r.count])} empty="Vazio. Conta quando uma música pedida começa a tocar." />
    </Card>
  </>;
}

function Ranked({ rows, empty }: { rows: [string, number][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-mute">{empty}</p>;
  const max = rows[0][1] || 1;
  return <ol className="space-y-2">{rows.map(([label, n], i) => <li key={i} className="text-sm">
    <div className="flex justify-between gap-3"><span className="truncate">{i + 1}. {label}</span><span className="text-mute">{n}</span></div>
    <div className="mt-1 h-1 rounded-full bg-line"><div className="h-full rounded-full bg-accent/70" style={{ width: `${(n / max) * 100}%` }} /></div>
  </li>)}</ol>;
}
