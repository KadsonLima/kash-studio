import { useEffect, useRef, useState } from 'react';
import { Images, Music, Upload, Trash2, Search } from 'lucide-react';
import { api } from '../lib/api.ts';
import { Button, Empty, Input, PageHeader, Select, useAction } from '../shell/ui.tsx';

interface Asset { id: string; name: string; category: string; mime: string; size: number; width: number; height: number; createdAt: string }
const CATS: Record<string, string> = { geral: 'Geral', avatar: 'Avatares', logo: 'Logos', moldura: 'Molduras', fundo: 'Fundos', decoracao: 'Decoração', controle: 'Controle', teclas: 'Teclas', som: 'Sons' };
const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;

export default function Assets() {
  const { run, busy } = useAction();
  const [data, setData] = useState<{ items: Asset[]; usedBytes: number; quotaBytes: number } | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [upCat, setUpCat] = useState('geral');
  const [drag, setDrag] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const load = () => api('/api/assets').then(setData);
  useEffect(() => { void load(); }, []);

  const upload = (files: FileList | null) => files && run('up', async () => {
    for (const f of [...files].slice(0, 10)) {
      const fd = new FormData();
      fd.append('name', f.name.replace(/\.\w+$/, ''));
      fd.append('category', upCat);
      fd.append('file', f);
      await api('/api/assets', { form: fd });
    }
    await load();
  }, 'Arquivos enviados');

  const items = data?.items.filter(a => (!cat || a.category === cat) && a.name.toLowerCase().includes(q.toLowerCase())) ?? [];
  return <>
    <PageHeader title="Meus arquivos" sub="Avatares animados, logos, molduras e fundos para usar no editor. PNG, GIF, JPEG ou WebP." />
    <div onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files); }}
      className={`mb-6 flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center transition-colors sm:flex-row sm:text-left ${drag ? 'border-accent bg-accent-soft' : 'border-line'}`}>
      <Upload className="text-mute" />
      <div className="flex-1"><p className="font-medium">Arraste imagens aqui</p><p className="text-sm text-mute">Até 8 MB e 4096 × 4096 cada. {data && `${mb(data.usedBytes)} de ${mb(data.quotaBytes)} usados.`}</p></div>
      <Select value={upCat} onChange={e => setUpCat(e.target.value)} aria-label="Categoria do envio" className="sm:w-40">{Object.entries(CATS).filter(([k]) => k !== 'som').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      <input ref={file} type="file" accept="image/png,image/gif,image/jpeg,image/webp" multiple hidden onChange={e => { void upload(e.target.files); e.target.value = ''; }} />
      <Button variant="primary" busy={busy === 'up'} onClick={() => file.current?.click()}>Escolher arquivos</Button>
    </div>
    {data && data.quotaBytes > 0 && <div className="-mt-4 mb-6 h-1 overflow-hidden rounded-full bg-line"><div className="h-full bg-accent" style={{ width: `${Math.min(100, (data.usedBytes / data.quotaBytes) * 100)}%` }} /></div>}

    <div className="mb-4 flex flex-wrap gap-2">
      <div className="relative w-full sm:w-64"><Search size={15} className="absolute top-3 left-3 text-mute" /><Input className="pl-9" placeholder="Buscar" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar arquivos" /></div>
      <Select value={cat} onChange={e => setCat(e.target.value)} aria-label="Filtrar categoria" className="sm:w-44"><option value="">Todas as categorias</option>{Object.entries(CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
    </div>
    {data && !items.length ? <Empty icon={<Images size={28} />} title={data.items.length ? 'Nada encontrado' : 'Nenhum arquivo ainda'}>Os GIFs de avatar dançando do widget antigo podem ser enviados aqui e usados nos componentes de imagem.</Empty> :
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{items.map(a => <li key={a.id} className="overflow-hidden rounded-xl border border-line bg-card">
        {a.mime.startsWith('audio/') ? <div className="flex aspect-square flex-col items-center justify-center gap-4 p-2 text-mute"><Music size={28} /><audio controls preload="none" src={`/media/${a.id}`} aria-label={a.name} className="w-full" /></div> : <a href={`/media/${a.id}`} target="_blank" rel="noreferrer" className="checker block aspect-square p-2"><img src={`/media/${a.id}`} alt={a.name} loading="lazy" className="h-full w-full object-contain" /></a>}
        <div className="space-y-1.5 p-2.5">
          <input aria-label="Nome do arquivo" defaultValue={a.name} maxLength={80} className="w-full truncate rounded bg-transparent text-sm font-medium outline-none focus:bg-bg"
            onBlur={e => e.target.value.trim() && e.target.value !== a.name && run('ren', () => api(`/api/assets/${a.id}`, { method: 'PATCH', body: { name: e.target.value.trim() } }).then(load))} />
          <div className="flex items-center gap-1">
            <select aria-label="Categoria" value={a.category} disabled={a.category === 'som'} onChange={e => run('cat', () => api(`/api/assets/${a.id}`, { method: 'PATCH', body: { category: e.target.value } }).then(load))} className="min-w-0 flex-1 rounded bg-bg px-1 py-0.5 text-xs text-mute">
              {Object.entries(CATS).filter(([k]) => k !== 'som' || a.category === 'som').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button aria-label="Excluir" onClick={() => confirm(`Excluir "${a.name}"?`) && run('del', () => api(`/api/assets/${a.id}`, { method: 'DELETE' }).then(load))} className="p-1 text-mute hover:text-live"><Trash2 size={14} /></button>
          </div>
          <p className="text-[11px] text-mute">{a.width ? `${a.width}×${a.height} · ` : ''}{(a.size / 1024).toFixed(0)} KB</p>
        </div>
      </li>)}</ul>}
  </>;
}
