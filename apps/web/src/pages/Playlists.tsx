import { useEffect, useState } from 'react';
import { ListVideo, Plus, Trash2, ArrowUp, ArrowDown, Link2 } from 'lucide-react';
import type { MusicSettings } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { Button, Card, Empty, Input, PageHeader, Pill, Toggle, useAction, useToast } from '../shell/ui.tsx';

interface Item { videoId: string; title: string }
interface Playlist { id: string; name: string; items: Item[] }

export default function Playlists() {
  const { run, busy } = useAction();
  const [lists, setLists] = useState<Playlist[] | null>(null);
  const [settings, setSettings] = useState<MusicSettings | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState('');
  const load = () => Promise.all([api<Playlist[]>('/api/playlists').then(setLists), api<MusicSettings>('/api/music/settings').then(setSettings)]);
  useEffect(() => { void load(); }, []);

  const saveFallback = (f: Partial<MusicSettings['fallback']>) => settings && run('fb', async () => setSettings(await api('/api/music/settings', { method: 'PATCH', body: { fallback: f } })), 'Playlist reserva atualizada');
  const fb = settings?.fallback;

  return <>
    <PageHeader title="Playlists" sub="A playlist reserva toca quando ninguém pediu nada. Pedidos do chat sempre têm prioridade." />
    {fb && <Card title="Playlist reserva" className="mb-6">
      <div className="grid gap-x-8 md:grid-cols-2">
        <Toggle label="Tocar a playlist reserva com a fila vazia" checked={fb.enabled} disabled={!fb.playlistId} hint={!fb.playlistId ? 'Escolha uma playlist abaixo primeiro.' : undefined} onChange={v => saveFallback({ enabled: v })} />
        <Toggle label="Ordem aleatória" checked={fb.shuffle} onChange={v => saveFallback({ shuffle: v })} hint="Cada volta passa por todas as músicas antes de repetir." />
        <Toggle label="Pedido corta a música reserva" checked={fb.interruptForRequests} onChange={v => saveFallback({ interruptForRequests: v })} hint="Desligado: o pedido espera a música reserva terminar." />
      </div>
    </Card>}

    <form className="mb-4 flex gap-2" onSubmit={e => { e.preventDefault(); if (name.trim()) void run('new', async () => { const p = await api<Playlist>('/api/playlists', { body: { name } }); setName(''); await load(); setOpen(p.id); }); }}>
      <Input value={name} onChange={e => setName(e.target.value)} placeholder="Nome da nova playlist" maxLength={80} aria-label="Nome da nova playlist" />
      <Button variant="primary" busy={busy === 'new'}><Plus size={16} />Criar</Button>
    </form>

    {lists && !lists.length && <Empty icon={<ListVideo size={28} />} title="Nenhuma playlist">Crie uma e cole links de músicas ou de uma playlist do YouTube.</Empty>}
    <div className="space-y-3">
      {lists?.map(p => <Card key={p.id} title={<button onClick={() => setOpen(open === p.id ? null : p.id)} className="flex items-center gap-2 text-left">{p.name}<span className="text-sm font-normal text-mute">{p.items.length} músicas</span></button>}
        action={<div className="flex items-center gap-2">
          {fb?.playlistId === p.id ? <Pill tone="ok">Reserva</Pill> : <Button size="sm" variant="quiet" onClick={() => saveFallback({ playlistId: p.id })}>Usar como reserva</Button>}
          <Button size="sm" variant="quiet" aria-label="Excluir playlist" onClick={() => confirm(`Excluir a playlist "${p.name}"?`) && run('del', () => api(`/api/playlists/${p.id}`, { method: 'DELETE' }).then(load))}><Trash2 size={15} /></Button>
        </div>}>
        {open === p.id ? <Editor p={p} onChange={load} /> : <button className="text-sm text-mute hover:text-ink" onClick={() => setOpen(p.id)}>Abrir para editar</button>}
      </Card>)}
    </div>
  </>;
}

function Editor({ p, onChange }: { p: Playlist; onChange: () => void }) {
  const { run, busy } = useAction();
  const toast = useToast();
  const [url, setUrl] = useState('');
  const add = () => run('imp', async () => {
    const r = await api<{ added: number; skipped: number; left: number; songOnly: boolean }>(`/api/playlists/${p.id}/import`, { body: { url } });
    setUrl(''); onChange();
    const songs = (n: number) => (n === 1 ? '1 música' : `${n} músicas`);
    toast('ok', [
      r.added ? `${songs(r.added)} na playlist.` : 'Nada novo: essas músicas já estavam na playlist ou não podem tocar aqui.',
      r.added && r.skipped && `${songs(r.skipped)} ficaram de fora porque o YouTube não deixa tocar aqui.`,
      r.left && `${songs(r.left)} não couberam: o limite é 500 por playlist.`,
      r.songOnly && 'O YouTube não deixa ler essa lista (é privada ou um mix automático), então entrou só a música do link.',
    ].filter(Boolean).join(' '));
  });
  const save = (items: Item[]) => run('save', () => api(`/api/playlists/${p.id}`, { method: 'PUT', body: { name: p.name, items } }).then(onChange));
  const move = (i: number, d: number) => { const it = [...p.items]; [it[i], it[i + d]] = [it[i + d], it[i]]; void save(it); };
  return <>
    <form className="mb-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (url.trim()) void add(); }}>
      <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="Link de um vídeo ou de uma playlist do YouTube" aria-label="Adicionar por link" />
      <Button busy={busy === 'imp'}><Link2 size={15} />{busy === 'imp' ? 'Adicionando…' : 'Adicionar'}</Button>
    </form>
    {!p.items.length ? <p className="text-sm text-mute">Vazia por enquanto.</p> : <ol className="max-h-96 divide-y divide-line overflow-y-auto">
      {p.items.map((it, i) => <li key={it.videoId} className="flex items-center gap-3 py-1.5 text-sm">
        <span className="w-6 text-right text-mute">{i + 1}</span>
        <span className="min-w-0 flex-1 truncate">{it.title || it.videoId}</span>
        <button aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)} className="text-mute hover:text-ink disabled:opacity-20"><ArrowUp size={15} /></button>
        <button aria-label="Descer" disabled={i === p.items.length - 1} onClick={() => move(i, 1)} className="text-mute hover:text-ink disabled:opacity-20"><ArrowDown size={15} /></button>
        <button aria-label="Remover" onClick={() => save(p.items.filter((_, j) => j !== i))} className="text-mute hover:text-live"><Trash2 size={15} /></button>
      </li>)}
    </ol>}
  </>;
}
