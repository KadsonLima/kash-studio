import { useEffect, useState } from 'react';
import { MonitorPlay, Music } from 'lucide-react';
import { Twitch, Youtube } from '../shell/brand.tsx';
import { api } from '../lib/api.ts';
import { Button, Card, PageHeader, Pill, Spinner, Toggle, useAction } from '../shell/ui.tsx';
import { Link } from 'react-router-dom';

interface Info { twitch: { configured: boolean; linked: boolean; chatEnabled: boolean; chatReplies: boolean; status: string; scopes: string[] }; youtube: { searchByName: boolean; playlists: boolean } }
const STATUS: Record<string, [string, 'ok' | 'live' | 'mute']> = {
  connected: ['Conectado', 'ok'], disconnected: ['Desconectado', 'mute'], reconnecting: ['Reconectando…', 'mute'],
  'error:subscribe': ['Erro ao assinar o chat', 'live'], 'error:token': ['Login expirado: entre de novo', 'live'], 'error:revoked': ['Acesso revogado na Twitch', 'live'],
};

export default function Integrations() {
  const { run, busy } = useAction();
  const [i, setI] = useState<Info | null>(null);
  const load = () => api<Info>('/api/integrations').then(setI);
  useEffect(() => { void load(); const t = setInterval(load, 10_000); return () => clearInterval(t); }, []);
  if (!i) return <Spinner />;
  const tw = i.twitch, [label, tone] = STATUS[tw.status] ?? [tw.status, 'mute'];
  const setChat = (p: Partial<Pick<Info['twitch'], 'chatEnabled' | 'chatReplies'>>) => run('chat', () => api('/api/integrations/twitch', { method: 'PUT', body: { chatEnabled: tw.chatEnabled, chatReplies: tw.chatReplies, ...p } }).then(load));

  return <>
    <PageHeader title="Integrações" sub="O que está ligado ao seu canal. Senhas e tokens ficam só no servidor, criptografados." />
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title={<span className="flex items-center gap-2"><Twitch size={18} className="text-accent" />Chat da Twitch</span>} action={tw.chatEnabled && <Pill tone={tone}>{label}</Pill>}>
        {!tw.configured ? <p className="text-sm text-mute">O login com a Twitch ainda não foi configurado neste servidor (TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET). Até lá, use o simulador de chat na página da fila.</p>
          : !tw.linked ? <><p className="mb-3 text-sm text-mute">Entre com a Twitch para autorizar a leitura e o envio de mensagens no seu chat.</p><a href="/api/auth/twitch/login"><Button variant="primary"><Twitch size={16} />Conectar com a Twitch</Button></a></>
          : <>
            <Toggle label="Ouvir comandos do chat" hint="Recebe as mensagens do seu canal pelo EventSub oficial da Twitch." checked={tw.chatEnabled} disabled={busy === 'chat'} onChange={v => setChat({ chatEnabled: v })} />
            <Toggle label="Responder no chat" hint="As respostas saem pela sua conta. Escolha por comando em Comandos." checked={tw.chatReplies} disabled={busy === 'chat' || !tw.chatEnabled} onChange={v => setChat({ chatReplies: v })} />
            <p className="mt-2 text-xs text-mute">Permissões concedidas: {tw.scopes.join(', ') || '—'}</p>
            <Button size="sm" variant="danger" className="mt-4" onClick={() => confirm('Desconectar a Twitch? O token é revogado e o chat para de ser ouvido. Você continua logado nesta sessão.') && run('dc', () => api('/api/integrations/twitch/disconnect', { method: 'POST' }).then(load), 'Twitch desconectada')}>Desconectar Twitch</Button>
          </>}
      </Card>
      <Card title={<span className="flex items-center gap-2"><Youtube size={18} className="text-live" />YouTube</span>}>
        <ul className="space-y-2 text-sm">
          <li className="flex justify-between"><span>Links de vídeo</span><Pill tone="ok">Funcionando</Pill></li>
          <li className="flex justify-between"><span>Pedido pelo nome e pelo Spotify</span>{i.youtube.searchByName ? <Pill tone="ok">Ligado</Pill> : <Pill>Desligado</Pill>}</li>
          <li className="flex justify-between"><span>Playlists do YouTube</span>{i.youtube.playlists ? <Pill tone="ok">Ligado</Pill> : <Pill>Desligado</Pill>}</li>
        </ul>
        {!i.youtube.searchByName && <p className="mt-3 text-xs text-mute">Busca e playlists usam a API oficial do YouTube e precisam de YOUTUBE_API_KEY no servidor. Sem ela, os espectadores pedem por link.</p>}
      </Card>
      <Card title={<span className="flex items-center gap-2"><Music size={18} className="text-ok" />Spotify</span>}>
        <p className="text-sm text-mute">O Spotify não deixa tocar fora do app dele. Quando alguém manda um link de faixa, o Kash pega o nome da música e toca a versão do YouTube. Playlists e álbuns do Spotify não são aceitos.</p>
      </Card>
      <Card title={<span className="flex items-center gap-2"><MonitorPlay size={18} />OBS</span>}>
        <p className="text-sm text-mute">O widget é uma fonte de navegador comum. Não precisa de plugin nem da senha do WebSocket do OBS. <Link className="text-ink underline" to="/music/setup">Ver o passo a passo</Link>.</p>
      </Card>
    </div>
  </>;
}
