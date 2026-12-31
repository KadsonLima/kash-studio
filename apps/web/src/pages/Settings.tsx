import { useState } from 'react';
import { KeyRound, LogOut, Trash2 } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.tsx';
import { Button, Card, Input, PageHeader, Pill, useAction } from '../shell/ui.tsx';
import { CopyUrl, useWidget } from '../shell/music.tsx';

export default function Settings() {
  const { me } = useSession();
  const { widget, reload } = useWidget();
  const { run, busy } = useAction();
  const [confirm, setConfirm] = useState('');
  return <>
    <PageHeader title="Configurações" />
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Conta">
        <div className="flex items-center gap-3">
          {me?.avatarUrl ? <img src={me.avatarUrl} alt="" className="h-12 w-12 rounded-full" /> : <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-on-accent text-lg font-bold">{me?.displayName[0]}</span>}
          <div><p className="font-semibold">{me?.displayName}</p><p className="text-sm text-mute">twitch.tv/{me?.login}</p></div>
          <span className="ml-auto"><Pill tone="accent">Plano {me?.plan === 'premium' ? 'Premium' : 'Gratuito'}</Pill></span>
        </div>
        <Button className="mt-4" onClick={() => run('all', async () => { await api('/api/auth/logout-all', { method: 'POST' }); location.href = '/login'; })}><LogOut size={16} />Sair de todos os dispositivos</Button>
      </Card>
      <Card title="URL do widget">
        <p className="mb-3 text-sm text-mute">Se a URL vazou (apareceu na live, por exemplo), gere outra. A antiga para de funcionar na hora e o OBS precisa da nova.</p>
        <div className="flex flex-wrap gap-2">
          <CopyUrl url={widget?.overlayUrl ?? ''} />
          <Button variant="danger" busy={busy === 'rot'} onClick={() => window.confirm('Gerar uma nova URL? A atual deixa de funcionar no OBS.') && run('rot', () => api('/api/widget/token', { method: 'POST' }).then(reload), 'Nova URL gerada. Atualize a fonte no OBS.')}><KeyRound size={16} />Gerar nova URL</Button>
        </div>
      </Card>
      <Card title="Excluir conta" className="lg:col-span-2">
        <p className="mb-3 text-sm text-mute">Apaga sua fila, histórico, estatísticas, temas salvos, playlists e arquivos, e revoga o acesso à Twitch. Não dá para desfazer. Digite <b className="text-ink">{me?.login}</b> para confirmar.</p>
        <form className="flex max-w-md gap-2" onSubmit={e => { e.preventDefault(); void run('del', async () => { await api('/api/account', { method: 'DELETE', body: { confirm } }); location.href = '/'; }); }}>
          <Input value={confirm} onChange={e => setConfirm(e.target.value)} aria-label="Confirme seu login" />
          <Button variant="danger" disabled={confirm !== me?.login} busy={busy === 'del'}><Trash2 size={16} />Excluir</Button>
        </form>
      </Card>
    </div>
  </>;
}
