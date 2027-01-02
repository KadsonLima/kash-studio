import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brush, MessageSquareOff, Mic, MonitorPlay } from 'lucide-react';
import { api, hours } from '../lib/api.ts';
import { useLive, useSession } from '../lib/session.tsx';
import { Card, PageHeader, Pill, Button } from '../shell/ui.tsx';
import { CopyUrl, NowPlaying, WidgetPreview, useWidget } from '../shell/music.tsx';
import { chatLabel } from '../shell/twitchStatus.tsx';
import { sampleState } from '../widget/sample.ts';

interface Summary { today: { requests: number; participants: number; playedSec: number }; recent: { at: string; title: string | null; name: string | null }[]; chat: { enabled: boolean; status: string } }

export default function Dashboard() {
  const { me } = useSession();
  const live = useLive();
  const { widget } = useWidget();
  const [sum, setSum] = useState<Summary | null>(null);
  useEffect(() => {
    const load = () => api<Summary>(`/api/dashboard?since=${new Date(new Date().setHours(0, 0, 0, 0)).toISOString()}`).then(setSum).catch(() => {});
    void load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [live.state?.playId]);

  const s = live.state;
  const [chatText, chatTone] = chatLabel(live.connected ? live.chat : sum?.chat.status ?? 'disconnected');
  const setupDone = sum?.chat.enabled && s?.playerConnected;
  return <>
    <PageHeader title={`Olá, ${me?.displayName}`} sub="Tudo o que está acontecendo com as músicas da sua live.">
      <CopyUrl url={widget?.overlayUrl ?? ''} />
      <Link to="/music/editor"><Button variant="primary"><Brush size={16} />Personalizar widget</Button></Link>
    </PageHeader>

    {me?.role === 'recorder' && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent-soft p-4">
      <div><p className="font-semibold">Você pode gravar a voz do DJ</p><p className="mt-1 text-sm text-mute">Grave as falas e sua voz pode virar uma das opções do DJ no site.</p></div>
      <Link to="/gravar-voz"><Button variant="primary"><Mic size={16} />Gravar voz</Button></Link>
    </div>}

    {sum && !setupDone && <div className="mb-6 rounded-xl border border-accent/40 bg-accent-soft p-4">
      <p className="font-semibold">Falta pouco para tocar pedidos na live</p>
      <ul className="mt-2 space-y-1 text-sm text-mute">
        {!sum.chat.enabled && <li><Link className="text-ink underline" to="/integrations">Conecte o chat da Twitch</Link> para receber os comandos.</li>}
        {!s?.playerConnected && <li><Link className="text-ink underline" to="/music/setup">Adicione o widget no OBS</Link>: é ele que toca o som.</li>}
      </ul>
    </div>}

    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <NowPlaying />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Na fila" value={s ? String(s.queue.length) : '–'} />
          <Stat label="Pedidos hoje" value={sum ? String(sum.today.requests) : '–'} />
          <Stat label="Participantes hoje" value={sum ? String(sum.today.participants) : '–'} />
          <Stat label="Tempo tocado hoje" value={sum ? hours(sum.today.playedSec) : '–'} />
        </div>
        <Card title="Tocadas recentemente" action={<Link to="/music/queue" className="text-sm text-mute hover:text-ink">Ver fila</Link>}>
          {sum?.recent.length ? <ul className="divide-y divide-line">
            {sum.recent.map((r, i) => <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="truncate">{r.title || 'sem título'}</span>
              <span className="shrink-0 text-xs text-mute">{r.name ? `@${r.name} · ` : ''}{new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
            </li>)}
          </ul> : <p className="text-sm text-mute">Nenhuma música tocou ainda.</p>}
        </Card>
      </div>
      <div className="space-y-6">
        <Card title="Widget publicado" action={<Link to="/music/themes" className="text-sm text-mute hover:text-ink">Trocar tema</Link>}>
          <div className="checker rounded-lg p-3">
            {widget && <WidgetPreview design={widget.published} state={s?.current ? s : sampleState()} progress={live.progress.duration ? live.progress : { position: 74, duration: 229 }} />}
          </div>
          <p className="mt-2 text-xs text-mute">{s?.current ? 'Com os dados da sua fila agora.' : 'Com dados de exemplo enquanto a fila está vazia.'}</p>
        </Card>
        <Card title="Conexões">
          <div className="space-y-3 text-sm">
            <Row icon={<MessageSquareOff size={16} />} label="Chat da Twitch" right={sum?.chat.enabled ? <Pill tone={chatTone}>{chatText}</Pill> : <Pill>Desligado</Pill>} />
            <Row icon={<MonitorPlay size={16} />} label="Widget no OBS" right={s?.playerConnected ? <Pill tone="ok">Conectado</Pill> : <Pill>Offline</Pill>} />
          </div>
        </Card>
        <Card title="Top DJs" action={<Link to="/music/statistics" className="text-sm text-mute hover:text-ink">Estatísticas</Link>}>
          {s?.ranking.length ? <ol className="space-y-1.5 text-sm">{s.ranking.slice(0, 5).map((r, i) => <li key={r.name} className="flex justify-between"><span>{['👑', '🥈', '🥉'][i] ?? `${i + 1}.`} {r.name}</span><span className="text-mute">{r.count}</span></li>)}</ol>
            : <p className="text-sm text-mute">O ranking começa quando a primeira música pedida tocar.</p>}
        </Card>
      </div>
    </div>
  </>;
}

const Stat = ({ label, value }: { label: string; value: string }) =>
  <div className="rounded-xl border border-line bg-card px-4 py-3"><p className="wide text-2xl font-bold">{value}</p><p className="text-xs text-mute">{label}</p></div>;
const Row = ({ icon, label, right }: { icon: React.ReactNode; label: string; right: React.ReactNode }) =>
  <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-mute">{icon}{label}</span>{right}</div>;
