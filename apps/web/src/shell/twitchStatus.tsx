import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { ChatStatus } from '@kash/contracts';
import { useLive, useSession } from '../lib/session.tsx';
import { Button } from './ui.tsx';
import { Twitch } from './brand.tsx';

type Tone = 'ok' | 'live' | 'mute';
const LABEL: Record<ChatStatus, [string, Tone]> = {
  connected: ['Conectado', 'ok'], disconnected: ['Desconectado', 'mute'], reconnecting: ['Reconectando…', 'mute'],
  'error:config': ['Chave da Twitch recusada', 'live'], 'error:token': ['Login expirado', 'live'], 'error:permission': ['Sem permissão no chat', 'live'],
  'error:revoked': ['Acesso removido na Twitch', 'live'], 'error:subscribe': ['Sem conexão', 'live'],
};
export const chatLabel = (s: string): [string, Tone] => LABEL[s as ChatStatus] ?? [s, 'mute'];

/** cause and next step for each failure; null while there is nothing the user needs to know */
function explain(s: ChatStatus, admin: boolean): { cause: string; fix: ReactNode; login?: boolean } | null {
  switch (s) {
    case 'error:config': return { cause: 'A Twitch recusou a chave deste servidor.', fix: admin
      ? <>Confira <code>TWITCH_CLIENT_ID</code> e <code>TWITCH_CLIENT_SECRET</code> no servidor e reinicie a API. Gerar uma chave nova na Twitch invalida a anterior em todos os sites que usam o mesmo aplicativo.</>
      : 'Só o administrador do Jamaica Studio pode corrigir. Avise que a chave da Twitch foi recusada.' };
    case 'error:token': return { cause: 'Seu login com a Twitch não vale mais.', fix: 'Entre de novo para voltar a receber os pedidos.', login: true };
    case 'error:permission': return { cause: 'A Twitch não deixou o Jamaica Studio ler o seu chat.', fix: 'Entre de novo e aceite as permissões de chat.', login: true };
    case 'error:revoked': return { cause: 'O acesso do Jamaica Studio foi removido na sua conta da Twitch.', fix: 'Entre de novo para autorizar.', login: true };
    case 'error:subscribe': return { cause: 'Não estamos conseguindo conectar à Twitch.', fix: <>Continuamos tentando sozinhos. Se demorar, veja se a Twitch está fora do ar em <a className="underline" href="https://status.twitch.com" target="_blank" rel="noreferrer">status.twitch.com</a>.</> };
    default: return null;
  }
}

export function TwitchAlert() {
  const { chat } = useLive();
  const { me } = useSession();
  const e = explain(chat, me?.role === 'admin');
  if (!e) return null;
  return <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-live/40 bg-live/10 px-4 py-3 text-sm md:px-6">
    <AlertTriangle size={18} className="shrink-0 text-live" />
    <div className="min-w-0 flex-1 basis-64">
      <p className="font-semibold">{e.cause} Os pedidos do chat podem não chegar.</p>
      <p className="text-mute">{e.fix}</p>
    </div>
    {e.login && <a href="/api/auth/twitch/login"><Button size="sm" variant="primary"><Twitch size={14} />Entrar de novo</Button></a>}
  </div>;
}
