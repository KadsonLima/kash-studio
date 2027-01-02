import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ListMusic, Brush, Palette, ListVideo, TerminalSquare, ShieldCheck, Images, BarChart3, Plug, MonitorPlay, Settings, Crown, PanelLeftClose, PanelLeftOpen, LogOut, Menu, X, Gamepad2, Keyboard, Clapperboard, Mic, Volume2 } from 'lucide-react';
import { api } from '../lib/api.ts';
import { LiveProvider, useLive, useSession } from '../lib/session.tsx';
import { Logo } from './Logo.tsx';
import { Spinner } from './ui.tsx';
import { voiceLoginPending } from '../lib/voiceWindow.ts';
import { TwitchAlert } from './twitchStatus.tsx';

const NAV = [
  { group: null, items: [{ to: '/dashboard', label: 'Painel', icon: LayoutDashboard }] },
  { group: 'Jamaica Music', items: [
    { to: '/music/queue', label: 'Fila e player', icon: ListMusic },
    { to: '/music/editor', label: 'Editor visual', icon: Brush },
    { to: '/music/themes', label: 'Temas', icon: Palette },
    { to: '/music/playlists', label: 'Playlists', icon: ListVideo },
    { to: '/music/commands', label: 'Comandos', icon: TerminalSquare },
    { to: '/music/dj', label: 'Voz do DJ', icon: Volume2 },
    { to: '/music/permissions', label: 'Permissões e regras', icon: ShieldCheck },
    { to: '/music/statistics', label: 'Estatísticas', icon: BarChart3 },
    { to: '/music/setup', label: 'Instalar no OBS', icon: MonitorPlay },
  ] },
  { group: 'Na tela', items: [{ to: '/controller', label: 'Controle', icon: Gamepad2 }, { to: '/keyboard', label: 'Teclas', icon: Keyboard }, { to: '/transitions', label: 'Transições', icon: Clapperboard }] },
  { group: 'Conta', items: [
    { to: '/assets', label: 'Meus arquivos', icon: Images },
    { to: '/integrations', label: 'Integrações', icon: Plug },
    { to: '/settings', label: 'Configurações', icon: Settings },
  ] },
];

export default function AppShell() {
  const { me, loading } = useSession();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (loc.pathname === '/dashboard' && voiceLoginPending()) return <Navigate to="/voz" replace />;
  return <LiveProvider><Shell /></LiveProvider>;
}

function Shell() {
  const { me } = useSession();
  const live = useLive();
  const nav = useNavigate();
  const loc = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('kash-rail') === '1');
  const [mobile, setMobile] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => { localStorage.setItem('kash-rail', collapsed ? '1' : ''); }, [collapsed]);
  useEffect(() => setMobile(false), [loc.pathname]);
  useEffect(() => { api('/api/system').then(s => setAnnouncement(s.announcement || '')).catch(() => {}); }, []);
  const editor = loc.pathname.startsWith('/music/editor');

  const logout = async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/'; };
  const records = me?.role === 'recorder' || me?.role === 'admin', items = [...NAV.map(g => (g.group === null && records ? { ...g, items: [...g.items, { to: '/gravar-voz', label: 'Gravar voz', icon: Mic }] } : g)), ...(me?.role === 'admin' ? [{ group: 'Plataforma', items: [{ to: '/admin', label: 'Administração', icon: Crown }] }] : [])];

  const rail = (wide: boolean) => <nav className="flex h-full flex-col gap-1 overflow-y-auto px-2.5 py-3" aria-label="Navegação principal">
    {items.map(g => <div key={g.group ?? 'top'} className="mb-2">
      {g.group && wide && <p className="px-2.5 pt-2 pb-1.5 text-xs text-mute/70">{g.group}</p>}
      {g.items.map(i => <NavLink key={i.to} to={i.to} title={wide ? undefined : i.label}
        className={({ isActive }) => `flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors ${isActive ? 'bg-accent-soft text-ink' : 'text-mute hover:bg-white/5 hover:text-ink'} ${wide ? '' : 'justify-center'}`}>
        {({ isActive }) => <><i.icon size={18} className={isActive ? 'text-accent' : ''} />{wide && i.label}</>}
      </NavLink>)}
    </div>)}
  </nav>;

  const onAir = live.state?.current && live.state.playerConnected;
  return <div className="flex h-dvh overflow-hidden">
    <aside className={`hidden shrink-0 flex-col border-r border-line bg-rail transition-[width] md:flex ${collapsed || editor ? 'w-[62px]' : 'w-60'}`}>
      <div className={`flex h-14 items-center border-b border-line px-3 ${collapsed || editor ? 'justify-center' : 'justify-between'}`}>
        {collapsed || editor ? <Logo compact /> : <Logo />}
        {!editor && !collapsed && <button className="text-mute hover:text-ink" onClick={() => setCollapsed(true)} aria-label="Recolher menu"><PanelLeftClose size={18} /></button>}
      </div>
      {rail(!(collapsed || editor))}
      {collapsed && !editor && <button className="mx-auto mb-3 text-mute hover:text-ink" onClick={() => setCollapsed(false)} aria-label="Expandir menu"><PanelLeftOpen size={18} /></button>}
    </aside>

    {mobile && <div className="fixed inset-0 z-40 md:hidden">
      <div className="absolute inset-0 bg-black/60" onClick={() => setMobile(false)} />
      <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-rail">
        <div className="flex h-14 items-center justify-between border-b border-line px-4"><Logo /><button onClick={() => setMobile(false)} aria-label="Fechar menu"><X size={20} /></button></div>
        {rail(true)}
      </aside>
    </div>}

    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4 md:px-6">
        <button className="md:hidden" onClick={() => setMobile(true)} aria-label="Abrir menu"><Menu size={20} /></button>
        <div className="flex items-center gap-2 text-sm">
          <span className={`h-2 w-2 rounded-full ${onAir ? 'onair-dot bg-live' : live.connected ? 'bg-mute/50' : 'bg-line'}`} />
          <span className="text-mute">{onAir ? 'No ar' : live.state?.playerConnected ? 'Widget conectado' : 'Widget offline'}</span>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <button onClick={() => nav('/settings')} className="flex items-center gap-2 text-sm">
            {me?.avatarUrl ? <img src={me.avatarUrl} alt="" className="h-7 w-7 rounded-full" /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-on-accent text-xs font-bold">{me?.displayName[0]?.toUpperCase()}</span>}
            <span className="hidden sm:inline">{me?.displayName}</span>
          </button>
          <button onClick={logout} className="text-mute hover:text-ink" aria-label="Sair" title="Sair"><LogOut size={18} /></button>
        </div>
      </header>
      <TwitchAlert />
      {announcement && <div className="border-b border-accent/30 bg-accent-soft px-6 py-2 text-sm">{announcement}</div>}
      <main className={`min-h-0 flex-1 ${editor ? 'overflow-hidden' : 'overflow-y-auto px-4 py-6 md:px-8 md:py-8'}`}>
        {editor ? <Outlet /> : <div className="mx-auto max-w-6xl"><Outlet /></div>}
      </main>
    </div>
  </div>;
}
