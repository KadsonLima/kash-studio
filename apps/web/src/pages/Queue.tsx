import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Play, ArrowUpToLine, Trash2, Ban, Plus, Search, Eraser, FlaskConical, ListMusic } from 'lucide-react';
import { ROLES, ROLE_LABEL, type PublicTrack, type Role } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { useLive } from '../lib/session.tsx';
import { Button, Card, Empty, Input, PageHeader, Pill, useAction } from '../shell/ui.tsx';
import { DjCard } from '../shell/DjCard.tsx';
import { VoiceCard } from '../shell/VoiceCard.tsx';
import { VoiceMessagesCard } from '../shell/VoiceMessagesCard.tsx';
import { LyricsCard } from '../shell/LyricsCard.tsx';
import { NowPlaying, ShortcutsCard, SOURCE_LABEL, useBlock, useControl, type Block } from '../shell/music.tsx';

export default function Queue() {
  const live = useLive();
  const { run, busy } = useAction();
  const { control } = useControl();
  const block = useBlock();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'queue' | 'history'>('queue');
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const queue = live.state?.queue ?? [];
  const filtered = q ? queue.filter(t => `${t.title} ${t.requester?.name ?? ''}`.toLowerCase().includes(q.toLowerCase())) : queue;

  const set = (p: Promise<any>) => p.then(live.setState);
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = queue.findIndex(t => t.key === e.active.id), to = queue.findIndex(t => t.key === e.over!.id);
    const keys = arrayMove(queue, from, to).map(t => t.key);
    live.setState({ ...live.state!, queue: arrayMove(queue, from, to) });  // optimistic
    void run('order', () => set(api('/api/music/queue/order', { method: 'PUT', body: { keys } }))
      .catch(async e => { live.setState(await api('/api/music/state')); throw e; }));  // not accepted: show the real order again
  };
  const act = (t: PublicTrack, op: 'remove' | 'top' | 'play') => run(op + t.key, () => set(api(`/api/music/queue/${t.key}/${op}`, { method: 'POST' })));

  return <>
    <PageHeader title="Fila e player" sub="Controle o que toca, mude a ordem e responda ao chat. Tudo aparece no OBS na hora." />
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        <NowPlaying block={block} />
        <Recent block={block} />
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (text.trim()) void run('add', () => set(api('/api/music/request', { body: { text } })).then(() => setText(''))); }}>
          <Input value={text} onChange={e => setText(e.target.value)} placeholder="Nome da música ou link do YouTube, Spotify ou playlist" aria-label="Adicionar música" />
          <Button variant="primary" busy={busy === 'add'}><Plus size={16} />Adicionar</Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" className="flex rounded-lg border border-line p-0.5">
            {(['queue', 'history'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 text-sm ${tab === t ? 'bg-card text-ink' : 'text-mute hover:text-ink'}`}>{t === 'queue' ? `Fila (${queue.length})` : 'Histórico'}</button>)}
          </div>
          {tab === 'queue' && <>
            <div className="relative ml-auto w-full sm:w-64"><Search size={15} className="absolute top-3 left-3 text-mute" /><Input className="pl-9" placeholder="Buscar na fila" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar na fila" /></div>
            <Button size="md" variant="danger" disabled={!queue.length} onClick={() => confirm('Limpar todos os pedidos da fila?') && control('clear')}><Eraser size={16} />Limpar</Button>
          </>}
        </div>

        {tab === 'history' ? <History block={block} /> : !queue.length ? <Empty icon={<ListMusic size={28} />} title="A fila está vazia">Quando alguém mandar {live.state?.commandNames.request ?? '!musica'} no chat, o pedido aparece aqui.</Empty> :
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={filtered.map(t => t.key)} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2">
                {filtered.map(t => <Row key={t.key} t={t} index={queue.indexOf(t)} draggable={!q}
                  onTop={() => act(t, 'top')} onPlay={() => act(t, 'play')} onRemove={() => act(t, 'remove')}
                  onBlock={() => block.set({ videoId: t.videoId, title: t.title }, true)} />)}
              </ol>
            </SortableContext>
          </DndContext>}
      </div>
      <div className="space-y-6"><VoiceCard /><DjCard /><VoiceMessagesCard /><ShortcutsCard /><LyricsCard /><Simulator /></div>
    </div>
  </>;
}

function Row({ t, index, draggable, onTop, onPlay, onRemove, onBlock }: { t: PublicTrack; index: number; draggable: boolean; onTop: () => void; onPlay: () => void; onRemove: () => void; onBlock: () => void }) {
  const s = useSortable({ id: t.key, disabled: !draggable });
  return <li ref={s.setNodeRef} style={{ transform: CSS.Transform.toString(s.transform), transition: s.transition }}
    className={`flex items-center gap-3 rounded-xl border border-line bg-card p-2.5 pr-3 ${s.isDragging ? 'relative z-10 border-accent shadow-2xl' : ''}`}>
    <button {...s.attributes} {...s.listeners} className={`touch-none text-mute ${draggable ? 'cursor-grab hover:text-ink' : 'opacity-30'}`} aria-label={`Arrastar ${t.title}`}><GripVertical size={18} /></button>
    <span className="w-6 text-center text-sm text-mute">{index + 1}</span>
    <img src={`https://i.ytimg.com/vi/${t.videoId}/default.jpg`} alt="" className="h-10 w-14 shrink-0 rounded object-cover" loading="lazy" />
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium">{t.title || t.videoId}</p>
      <p className="truncate text-xs text-mute">{t.requester ? `@${t.requester.name}` : '—'} · {SOURCE_LABEL[t.source]}{t.groupId && <Pill tone="accent">playlist</Pill>}</p>
    </div>
    <div className="flex shrink-0">
      <Button size="icon" variant="quiet" onClick={onPlay} title="Tocar agora" aria-label="Tocar agora"><Play size={16} /></Button>
      <Button size="icon" variant="quiet" onClick={onTop} title="Mover para o início" aria-label="Mover para o início"><ArrowUpToLine size={16} /></Button>
      <Button size="icon" variant="quiet" onClick={onBlock} title="Bloquear música" aria-label="Bloquear música"><Ban size={16} /></Button>
      <Button size="icon" variant="quiet" onClick={onRemove} title="Remover" aria-label="Remover"><Trash2 size={16} /></Button>
    </div>
  </li>;
}

interface Played { id: string; at: string; videoId: string; title: string | null; name: string | null; source: string }
/** what played lately, refreshed at each new song */
function usePlayed(limit: number): Played[] | null {
  const playId = useLive().state?.playId;
  const [rows, setRows] = useState<Played[] | null>(null);
  useEffect(() => { let on = true; void api<Played[]>(`/api/music/history?limit=${limit}`).then(r => { if (on) setRows(r); }).catch(() => {}); return () => { on = false; }; }, [limit, playId]);
  return rows;
}
function BlockButton({ song, block }: { song: Played; block: Block }) {
  const on = block.blocked.has(song.videoId), title = song.title || song.videoId;
  return <Button size="sm" variant={on ? 'quiet' : 'danger'} disabled={block.busy} aria-label={`${on ? 'Desbloquear' : 'Bloquear'} ${title}`} onClick={() => block.set({ videoId: song.videoId, title }, !on)}>{!on && <Ban size={14} />}{on ? 'Desbloquear' : 'Bloquear'}</Button>;
}

/** the songs that just passed, for when it ends before there is time to block it */
function Recent({ block }: { block: Block }) {
  const live = useLive(), rows = usePlayed(20), now = live.state?.current?.videoId;
  const songs = [...new Map((rows ?? []).filter(r => r.videoId !== now).reverse().map(r => [r.videoId, r])).values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
  if (!songs.length) return null;
  return <Card title="Acabaram de tocar">
    <ul className="divide-y divide-line">{songs.map(r => <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
      <img src={`https://i.ytimg.com/vi/${r.videoId}/default.jpg`} alt="" className="h-9 w-12 shrink-0 rounded object-cover" loading="lazy" />
      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.title || r.videoId}</span><span className="block truncate text-xs text-mute">{r.name ? `@${r.name}` : SOURCE_LABEL[r.source] ?? ''}</span></span>
      <BlockButton song={r} block={block} />
    </li>)}</ul>
  </Card>;
}

function History({ block }: { block: Block }) {
  const rows = usePlayed(100);
  if (!rows) return null;
  if (!rows.length) return <Empty icon={<ListMusic size={28} />} title="Nada tocou ainda" />;
  return <ol className="divide-y divide-line rounded-xl border border-line bg-card">
    {rows.map(r => <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
      <span className="w-24 shrink-0 text-xs text-mute">{new Date(r.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
      <a className="min-w-0 flex-1 truncate hover:underline" href={`https://youtu.be/${r.videoId}`} target="_blank" rel="noreferrer">{r.title || r.videoId}</a>
      <span className="shrink-0 text-xs text-mute">{r.name ? `@${r.name}` : SOURCE_LABEL[r.source] ?? ''}</span>
      <BlockButton song={r} block={block} />
    </li>)}
  </ol>;
}

/** runs a chat line on your own channel as if a viewer typed it; for testing commands and permissions */
function Simulator() {
  const live = useLive();
  const { run, busy } = useAction();
  const [login, setLogin] = useState('espectador_teste');
  const [roles, setRoles] = useState<Role[]>([]);
  const [text, setText] = useState('');
  const examples = live.state ? [`${live.state.commandNames.request} https://youtu.be/dQw4w9WgXcQ`, live.state.commandNames.skip, '!fila', '!tocando', '!dj tudo bem?'] : [];
  return <Card title={<span className="flex items-center gap-2"><FlaskConical size={16} className="text-accent" />Simular chat</span>} className="h-fit">
    <p className="mb-3 text-xs text-mute">Teste comandos sem abrir a Twitch. Roda no seu canal, com os cargos que você escolher. Com as respostas ligadas em <Link className="text-ink underline" to="/music/commands">Comandos</Link>, elas vão de verdade para o seu chat.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (text.trim()) void run('sim', () => api('/api/music/simulate', { body: { login, roles: roles.filter(r => r !== 'everyone'), text } }).then(s => { live.setState(s); setText(''); })); }}>
      <Input value={login} onChange={e => setLogin(e.target.value.replace(/\W/g, '').slice(0, 25))} aria-label="Nome do espectador" />
      <div className="flex flex-wrap gap-1.5">
        {ROLES.filter(r => r !== 'everyone' && r !== 'broadcaster').map(r => <button type="button" key={r} onClick={() => setRoles(x => x.includes(r) ? x.filter(y => y !== r) : [...x, r])}
          className={`rounded-full border px-2.5 py-0.5 text-xs ${roles.includes(r) ? 'border-accent bg-accent-soft' : 'border-line text-mute'}`}>{ROLE_LABEL[r]}</button>)}
      </div>
      <Input value={text} onChange={e => setText(e.target.value)} placeholder="!musica nome da música" aria-label="Mensagem" />
      <Button variant="primary" className="w-full justify-center" busy={busy === 'sim'}>Enviar como @{login || '…'}</Button>
    </form>
    <div className="mt-3 flex flex-wrap gap-1.5">{examples.map(x => <button key={x} onClick={() => setText(x)} className="rounded bg-bg px-2 py-1 text-xs text-mute hover:text-ink">{x.length > 28 ? x.slice(0, 26) + '…' : x}</button>)}</div>
    {live.replies.length > 0 && <div className="mt-4 border-t border-line pt-3 text-xs" aria-live="polite">
      <p className="mb-2 font-medium">Respostas no chat</p>
      <ul className="space-y-2">
        {live.replies.slice(-6).reverse().map(r => <li key={r.id} className="break-words">{r.text}
          <span className={`block ${r.status === 'failed' ? 'text-live' : 'text-mute'}`}>{r.status === 'sent' ? 'Enviada' : r.status === 'off' ? 'Não enviada: respostas desligadas' : `Não enviada: ${r.problem}`}</span></li>)}
      </ul>
    </div>}
  </Card>;
}
