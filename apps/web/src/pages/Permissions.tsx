import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { PERMISSIONS, PERMISSION_LABEL, ROLES, ROLE_LABEL, type Rules } from '@kash/contracts';
import { useSettings } from '../lib/useSettings.ts';
import { parseLines, parseLogins } from '../lib/settingsPatch.ts';
import { Button, Card, Field, PageHeader, Spinner, Toggle, inputCls } from '../shell/ui.tsx';

export default function Permissions() {
  const { draft, update, save, dirty, saving, reset } = useSettings();
  if (!draft) return <Spinner />;
  const r = draft.rules;
  const num = (k: keyof Rules, label: string, hint?: string, factor = 1) => <Field label={label} hint={hint}>
    <input type="number" className={inputCls} value={Math.round((r[k] as number) / factor)} onChange={e => update(s => { (s.rules[k] as number) = Math.max(0, Math.round(+e.target.value || 0)) * factor; })} />
  </Field>;
  const list = (k: 'blockedVideos' | 'blockedUsers' | 'blockedKeywords', label: string, hint: string) => <Field label={label} hint={hint}>
    <Lines value={r[k]} parse={k === 'blockedUsers' ? parseLogins : parseLines} onChange={v => update(s => { s.rules[k] = v; })} />
  </Field>;

  return <>
    <PageHeader title="Permissões e regras" sub="O servidor confere tudo isso a cada comando. Nada depende do navegador de quem está no chat.">
      {dirty && <Button variant="quiet" onClick={reset}>Descartar</Button>}
      <Button variant="primary" onClick={save} busy={saving} disabled={!dirty}><Save size={16} />Salvar</Button>
    </PageHeader>

    <Card title="Quem pode fazer o quê" className="mb-6">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-xs text-mute"><th className="py-2 font-medium">Ação</th>{ROLES.map(role => <th key={role} className="px-2 py-2 text-center font-medium">{ROLE_LABEL[role]}</th>)}</tr></thead>
          <tbody>{PERMISSIONS.map(p => <tr key={p} className="border-t border-line">
            <td className="py-2.5 pr-4">{PERMISSION_LABEL[p]}</td>
            {ROLES.map(role => {
              const owner = role === 'broadcaster';
              const on = owner || draft.permissions[p].includes(role);
              return <td key={role} className="px-2 text-center">
                <input type="checkbox" className="accent-[#9146FF]" disabled={owner} checked={on} aria-label={`${PERMISSION_LABEL[p]}: ${ROLE_LABEL[role]}`}
                  title={owner ? 'O dono do canal sempre pode' : undefined}
                  onChange={e => update(s => { s.permissions[p] = e.target.checked ? [...s.permissions[p], role] : s.permissions[p].filter(x => x !== role); })} />
              </td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-mute">"Todos" inclui qualquer pessoa no chat. Quem pediu a música atual sempre pode pulá-la. Seguidores não aparecem aqui porque a Twitch não informa isso nas mensagens do chat.</p>
    </Card>

    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Pedidos">
        <Toggle label="Pedidos abertos" checked={r.requestsOpen} onChange={v => update(s => { s.rules.requestsOpen = v; })} hint="Fechado: só quem tem 'Ignorar limites' consegue pedir." />
        <Toggle label="Permitir músicas repetidas na fila" checked={r.allowDuplicates} onChange={v => update(s => { s.rules.allowDuplicates = v; })} />
        <div className="mt-3 grid grid-cols-2 gap-4">
          {num('maxPerUser', 'Pedidos por pessoa na fila')}
          {num('maxQueue', 'Tamanho máximo da fila')}
          {num('maxPlaylistItems', 'Músicas por playlist pedida')}
          {num('votesToSkip', 'Votos para pular')}
          {num('maxDurationSec', 'Duração máxima (min)', undefined, 60)}
          {num('minDurationSec', 'Duração mínima (s)')}
        </div>
      </Card>
      <Card title="Bloqueios">
        <div className="space-y-4">
          {list('blockedUsers', 'Usuários bloqueados', 'Um login por linha. Os comandos dessas pessoas são ignorados.')}
          {list('blockedKeywords', 'Palavras bloqueadas', 'Uma por linha. Vale para o título do vídeo e para a busca. Use para bloquear artistas.')}
          {list('blockedVideos', 'Músicas bloqueadas', 'IDs de vídeo do YouTube. O botão de bloquear na fila adiciona aqui.')}
        </div>
      </Card>
      <Card title="Letras e OBS">
        <Toggle label="Letras sincronizadas" checked={draft.lyricsEnabled} onChange={v => update(s => { s.lyricsEnabled = v; })}
          hint="Busca a letra no lrclib.net e mostra no ritmo da música, quando existe uma no tempo daquele vídeo. As letras têm direitos autorais: ligue só se puder exibi-las." />
        <Toggle label="Pausar quando a fonte for ocultada no OBS" checked={draft.pauseWhenHidden} onChange={v => update(s => { s.pauseWhenHidden = v; })}
          hint="Substitui o atalho antigo de mutar a fonte, sem precisar da senha do WebSocket do OBS." />
      </Card>
    </div>
  </>;
}

/** keeps the text as typed (new lines and spaces included) and hands over the clean list */
function Lines({ value, parse, onChange }: { value: string[]; parse: (text: string) => string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join('\n'));
  const list = value.join('\n');
  // changed from outside (Descartar, or the saved version): show that one
  useEffect(() => { setText(t => (parse(t).join('\n') === list ? t : list)); }, [list, parse]);
  return <textarea className={`${inputCls} h-24 py-2`} value={text} onChange={e => { setText(e.target.value); onChange(parse(e.target.value)); }} />;
}
