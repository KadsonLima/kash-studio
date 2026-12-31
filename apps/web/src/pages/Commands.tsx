import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Save } from 'lucide-react';
import { COMMAND_IDS, COMMAND_LABEL, type CommandId } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { useSettings } from '../lib/useSettings.ts';
import { Button, PageHeader, Spinner, Toggle, inputCls, useAction } from '../shell/ui.tsx';

const WHAT: Record<CommandId, string> = {
  request: 'nome, link do YouTube, faixa do Spotify ou playlist', skip: 'vota para pular (ou pula direto, conforme permissão)', remove: 'tira o último pedido da pessoa',
  removePlaylist: 'tira a última playlist pedida', pause: 'pausa ou continua', resume: 'continua a música pausada', volume: 'volume de 0 a 100',
  clear: 'esvazia a fila', queue: 'mostra as próximas músicas', nowPlaying: 'mostra a música atual com o link', top: 'mostra o top 3 de DJs', help: 'lista os comandos ativos',
};

export default function Commands() {
  const { draft, update, save, dirty, saving, reset } = useSettings();
  if (!draft) return <Spinner />;
  return <>
    <PageHeader title="Comandos" sub="Renomeie, desligue ou crie apelidos. Quem pode usar cada um fica em Permissões e regras.">
      {dirty && <Button variant="quiet" onClick={reset}>Descartar</Button>}
      <Button variant="primary" onClick={save} busy={saving} disabled={!dirty}><Save size={16} />Salvar</Button>
    </PageHeader>
    <Replies />
    <div className="overflow-x-auto rounded-xl border border-line bg-card">
      <table className="w-full min-w-[860px] text-sm">
        <thead className="text-left text-xs text-mute"><tr className="border-b border-line">
          <th className="px-4 py-3 font-medium">Ativo</th><th className="px-2 py-3 font-medium">Comando</th><th className="px-2 py-3 font-medium">Apelidos</th>
          <th className="px-2 py-3 font-medium">Espera (s)</th><th className="px-2 py-3 font-medium">Responder no chat</th><th className="px-2 py-3 font-medium">Aviso no widget</th>
        </tr></thead>
        <tbody>{COMMAND_IDS.map(id => {
          const c = draft.commands[id];
          return <tr key={id} className="border-b border-line last:border-0 align-top">
            <td className="px-4 py-3"><input type="checkbox" className="mt-2 accent-accent" aria-label={`Ativar ${COMMAND_LABEL[id]}`} checked={c.enabled} onChange={e => update(s => { s.commands[id].enabled = e.target.checked; })} /></td>
            <td className="px-2 py-3"><input className={`${inputCls} h-9 w-36`} aria-label={`Nome de ${COMMAND_LABEL[id]}`} value={c.name} onChange={e => update(s => { s.commands[id].name = e.target.value.toLowerCase().replace(/\s/g, ''); })} />
              <p className="mt-1 max-w-56 text-xs text-mute">{COMMAND_LABEL[id]}: {WHAT[id]}</p></td>
            <td className="px-2 py-3"><Aliases value={c.aliases} onChange={v => update(s => { s.commands[id].aliases = v; })} label={COMMAND_LABEL[id]} /></td>
            <td className="px-2 py-3"><input type="number" min={0} max={3600} className={`${inputCls} h-9 w-24`} aria-label={`Espera de ${COMMAND_LABEL[id]}`} value={c.cooldownSec} onChange={e => update(s => { s.commands[id].cooldownSec = Math.max(0, Math.min(3600, Math.round(+e.target.value || 0))); })} /></td>
            <td className="px-2 py-3"><input type="checkbox" className="mt-2 accent-accent" aria-label={`Responder no chat: ${COMMAND_LABEL[id]}`} checked={c.chatReply} onChange={e => update(s => { s.commands[id].chatReply = e.target.checked; })} /></td>
            <td className="px-2 py-3"><input type="checkbox" className="mt-2 accent-accent" aria-label={`Aviso no widget: ${COMMAND_LABEL[id]}`} checked={c.overlayNotify} onChange={e => update(s => { s.commands[id].overlayNotify = e.target.checked; })} /></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <p className="mt-3 text-xs text-mute">A coluna Responder no chat escolhe quais comandos respondem quando a opção acima está ligada. A espera vale por pessoa; quem tem a permissão "Ignorar cooldown" não espera. Nomes e apelidos não podem se repetir entre comandos.</p>
  </>;
}

interface Chat { linked: boolean; chatEnabled: boolean; chatReplies: boolean }
/** the channel-wide switch; saves by itself, unlike the table */
function Replies() {
  const { run, busy } = useAction();
  const [tw, setTw] = useState<Chat | null>(null);
  const load = () => api<{ twitch: Chat }>('/api/integrations').then(i => setTw(i.twitch));
  useEffect(() => { void load().catch(() => {}); }, []);
  if (!tw) return null;
  const listening = tw.linked && tw.chatEnabled;
  return <div className="mb-4 rounded-xl border border-line bg-card px-4 py-2">
    <Toggle label="Responder no chat" hint='O Jamaica Studio avisa no chat, pela sua conta: "🎵 @fulano adicionou: nome da música".' checked={listening && tw.chatReplies} disabled={!listening || busy === 'replies'}
      onChange={v => void run('replies', () => api('/api/integrations/twitch', { method: 'PUT', body: { chatEnabled: tw.chatEnabled, chatReplies: v } }).then(load), v ? 'Respostas ligadas' : 'Respostas desligadas')} />
    {!listening && <p className="pb-2 text-xs text-mute">Para usar, {tw.linked ? 'ligue "Ouvir comandos do chat"' : 'conecte a Twitch'} em <Link className="text-ink underline" to="/integrations">Integrações</Link>.</p>}
  </div>;
}

function Aliases({ value, onChange, label }: { value: string[]; onChange: (v: string[]) => void; label: string }) {
  const [txt, setTxt] = useState(value.join(' '));
  return <input className={`${inputCls} h-9 w-52`} aria-label={`Apelidos de ${label}`} placeholder="!sr !pedir" value={txt}
    onChange={e => { setTxt(e.target.value); onChange(e.target.value.toLowerCase().split(/[\s,]+/).filter(Boolean).slice(0, 5)); }} />;
}
