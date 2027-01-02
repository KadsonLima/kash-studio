import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.tsx';
import { VoicesAdmin } from '../recorder/VoicesAdmin.tsx';
import { Button, Card, Input, PageHeader, Pill, Spinner, Toggle, useAction } from '../shell/ui.tsx';

interface Overview {
  users: number; activeUsers7d: number; chats: { status: string; count: number }[]; overlaysConnected: number; channelsLoaded: number; storageBytes: number; requests24h: number;
  apiUsage: Record<string, number>; failures: { at: string; login: string; videoId: string; title: string | null }[];
  audit: { id: string; actorId: string | null; action: string; target: string | null; at: string }[]; system: { maintenance: boolean; announcement: string };
}
interface U { id: string; login: string; displayName: string; role: string; plan: string; blocked: boolean; createdAt: string; lastLoginAt: string }

export default function Admin() {
  const { me } = useSession();
  const { run } = useAction();
  const [o, setO] = useState<Overview | null>(null);
  const [users, setUsers] = useState<U[]>([]);
  const [q, setQ] = useState('');
  const [sys, setSys] = useState({ maintenance: false, announcement: '' });
  const load = () => api<Overview>('/api/admin/overview').then(x => { setO(x); setSys(x.system); });
  useEffect(() => { if (me?.role === 'admin') void load(); }, [me]);
  useEffect(() => { if (me?.role === 'admin') { const t = setTimeout(() => api<U[]>(`/api/admin/users?q=${encodeURIComponent(q)}`).then(setUsers), 250); return () => clearTimeout(t); } }, [q, me]);
  if (me?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  if (!o) return <Spinner />;
  const patch = (id: string, body: object) => run('u', () => api(`/api/admin/users/${id}`, { method: 'PATCH', body }).then(() => api<U[]>(`/api/admin/users?q=${encodeURIComponent(q)}`).then(setUsers)), 'Usuário atualizado');

  return <>
    <PageHeader title="Administração" sub="Visão da plataforma inteira. Toda ação aqui fica no log de auditoria." />
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {([['Usuários', o.users], ['Ativos em 7 dias', o.activeUsers7d], ['Widgets conectados', o.overlaysConnected], ['Pedidos em 24 h', o.requests24h],
        ['Canais carregados', o.channelsLoaded], ['Armazenamento', `${(o.storageBytes / 1048576).toFixed(1)} MB`], ['Unidades YouTube', o.apiUsage.youtubeUnits], ['Falhas de rede', o.apiUsage.failures]] as const).map(([l, v]) =>
        <div key={l} className="rounded-xl border border-line bg-card px-4 py-3"><p className="wide text-2xl font-bold">{v}</p><p className="text-xs text-mute">{l}</p></div>)}
    </div>
    <p className="mt-2 text-xs text-mute">Consumo de APIs desde o último reinício do servidor. Chats: {o.chats.map(c => `${c.status} ${c.count}`).join(', ') || 'nenhum ligado'}.</p>

    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <Card title="Plataforma">
        <Toggle label="Modo manutenção" hint="Só administradores usam o painel. Widgets já abertos continuam tocando." checked={sys.maintenance} onChange={v => setSys(s => ({ ...s, maintenance: v }))} />
        <Input className="mt-2" placeholder="Aviso para todos os usuários (vazio = nenhum)" maxLength={300} value={sys.announcement} onChange={e => setSys(s => ({ ...s, announcement: e.target.value }))} aria-label="Aviso da plataforma" />
        <Button className="mt-3" variant="primary" onClick={() => run('sys', () => api('/api/admin/system', { method: 'PUT', body: sys }).then(load), 'Configuração salva')}>Salvar</Button>
      </Card>
      <Card title="Erros de reprodução (24 h)">
        {o.failures.length ? <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">{o.failures.map((f, i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{f.title || f.videoId}</span><span className="shrink-0 text-xs text-mute">{f.login}</span></li>)}</ul> : <p className="text-sm text-mute">Nenhum.</p>}
      </Card>
    </div>

    <Card className="mt-6" title="Usuários" action={<Input className="w-56" placeholder="Buscar login" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar usuário" />}>
      <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs text-mute"><tr><th className="py-2 font-medium">Login</th><th className="font-medium">Criado</th><th className="font-medium">Último acesso</th><th className="font-medium">Plano</th><th className="font-medium">Papel</th><th /></tr></thead>
        <tbody>{users.map(u => <tr key={u.id} className="border-t border-line">
          <td className="py-2">{u.displayName} {u.blocked && <Pill tone="live">bloqueado</Pill>}</td>
          <td className="text-mute">{new Date(u.createdAt).toLocaleDateString('pt-BR')}</td>
          <td className="text-mute">{new Date(u.lastLoginAt).toLocaleDateString('pt-BR')}</td>
          <td><select className="rounded bg-bg px-1 py-0.5" value={u.plan} aria-label="Plano" onChange={e => patch(u.id, { plan: e.target.value })}><option value="free">Gratuito</option><option value="premium">Premium</option></select></td>
          <td><select className="rounded bg-bg px-1 py-0.5" value={u.role} aria-label="Papel" disabled={u.id === me.id} onChange={e => patch(u.id, { role: e.target.value })}><option value="user">Usuário</option><option value="recorder">Gravador de voz</option><option value="admin">Admin</option></select></td>
          <td className="text-right">{u.id !== me.id && <Button size="sm" variant={u.blocked ? 'ghost' : 'danger'} onClick={() => confirm(`${u.blocked ? 'Desbloquear' : 'Bloquear'} ${u.login}?`) && patch(u.id, { blocked: !u.blocked })}>{u.blocked ? 'Desbloquear' : 'Bloquear'}</Button>}</td>
        </tr>)}</tbody>
      </table></div>
    </Card>

    <VoicesAdmin />

    <Card className="mt-6" title="Auditoria">
      <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">{o.audit.map(a => <li key={a.id} className="flex gap-3"><span className="w-36 shrink-0 text-xs text-mute">{new Date(a.at).toLocaleString('pt-BR')}</span><span>{a.action}</span><span className="truncate text-xs text-mute">{a.target}</span></li>)}</ul>
    </Card>
  </>;
}
