import { useEffect, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, Copy, Check, Radio, Ban, RotateCcw, RotateCw, RefreshCw, Keyboard, Download } from 'lucide-react';
import { Youtube } from './brand.tsx';
import type { Notice, PublicState, Shortcut, WidgetDesign } from '@kash/contracts';
import { WidgetCanvas, type Progress } from '../widget/Renderer.tsx';
import { api, mmss } from '../lib/api.ts';
import { useLive } from '../lib/session.tsx';
import { Button, Card, useAction, useToast } from './ui.tsx';

/** renders a design scaled to the width of its container */
export function WidgetPreview({ design, state, progress, notices = [], maxScale = 1, className = '' }: { design: WidgetDesign; state: PublicState; progress: Progress; notices?: Notice[]; maxScale?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const scale = w ? Math.min(maxScale, w / design.canvas.width) : 0;
  // canvas is absolute so its unscaled width never stretches a grid/flex parent
  return <div ref={box} className={`relative overflow-hidden ${className}`} style={{ height: design.canvas.height * scale }}>
    {scale > 0 && <div className="absolute inset-0"><WidgetCanvas ctx={{ design, state, progress, notices, assetBase: '/media/' }} scale={scale} /></div>}
  </div>;
}

export const SOURCE_LABEL: Record<string, string> = { chat: 'chat', panel: 'painel', playlist: 'playlist do chat', fallback: 'playlist reserva', related: 'parecida com a última' };

export function useControl() {
  const live = useLive();
  const { run, busy } = useAction();
  const control = (action: string, value?: number) => run(action, async () => live.setState(await api('/api/music/control', { body: { action, value } })));
  const shortcut = (action: Shortcut) => run(action, async () => live.setState(await api('/api/music/shortcut', { body: { action } })));
  const unstick = () => run('unstick', () => api('/api/music/unstick', { body: {} }), 'Destravando… a música volta em alguns segundos');
  return { control, shortcut, unstick, busy };
}

const PANEL_KEYS: Record<string, [Shortcut, string]> = {
  KeyN: ['skip', 'Pular'], KeyP: ['back', 'Voltar'], KeyJ: ['rewind', 'Retroceder 10 s'], KeyL: ['forward', 'Avançar 10 s'], KeyK: ['toggle', 'Pausar e continuar'],
};
/** the shortcut of a key pressed on the panel; null while typing or with Ctrl, Alt and the like */
export const panelShortcut = (e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'target'>): Shortcut | null => {
  const el = e.target as { closest?: (s: string) => unknown; isContentEditable?: boolean } | null;
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || el?.isContentEditable || el?.closest?.('input:not([type=range]), textarea, select')) return null;
  const a = Object.hasOwn(PANEL_KEYS, e.code) ? PANEL_KEYS[e.code][0] : null;
  return e.repeat && a !== 'rewind' && a !== 'forward' ? null : a;
};

export function ShortcutsCard() {
  const key = 'inline-grid h-7 min-w-7 place-items-center rounded-md border border-line bg-bg px-1.5 text-xs font-semibold text-ink';
  return <Card title={<span className="flex items-center gap-2"><Keyboard size={16} className="text-accent" />Atalhos</span>}>
    <p className="mb-3 text-sm text-mute">Com esta página aberta na frente:</p>
    <ul className="space-y-1.5 text-sm">{Object.entries(PANEL_KEYS).map(([code, [, label]]) => <li key={code} className="flex items-center gap-2.5"><kbd className={key}>{code.slice(3)}</kbd>{label}</li>)}</ul>
    <h3 className="mt-5 mb-2 text-sm font-semibold">Durante o jogo</h3>
    <ol className="list-decimal space-y-2 pl-5 text-sm text-mute [&_b]:text-ink">
      <li><a href="/kash-atalhos.lua" download className="font-medium text-ink underline"><Download size={14} className="mr-1 inline" aria-hidden="true" />Baixe o script</a> e guarde em uma pasta que você não vai apagar.</li>
      <li>No OBS, abra <b>Ferramentas → Scripts</b>, clique em <b>+</b> e escolha o arquivo.</li>
      <li>Abra <b>Configurações → Teclas de atalho</b>, procure por <b>Jamaica</b> e escolha as teclas.</li>
      <li>Clique com o botão direito no widget de música, abra <b>Propriedades</b> e use <b>Atualizar cache da página atual</b>.</li>
    </ol>
    <h3 className="mt-5 mb-2 text-sm font-semibold">Voz junto com o OBS</h3>
    <p className="text-sm text-mute">Na tela de scripts, selecione <b className="text-ink">kash-atalhos.lua</b> e marque <b className="text-ink">Abrir a janela de voz junto com o OBS</b>. Já usa o script? Baixe de novo e troque o arquivo.</p>
    <p className="mt-3 text-xs text-mute">Escolha teclas que o jogo não usa. Se o jogo abre como administrador, abra o OBS como administrador também.</p>
  </Card>;
}

/** songs nobody can request again. One click, no question: during a live there is no time, and it can be undone */
export function useBlock() {
  const live = useLive();
  const { run, busy } = useAction();
  const [blocked, setBlocked] = useState<ReadonlySet<string>>(new Set());
  const [last, setLast] = useState<{ videoId: string; title: string } | null>(null);
  useEffect(() => { void api('/api/music/settings').then(s => setBlocked(new Set(s.rules.blockedVideos))).catch(() => {}); }, []);
  const set = (song: { videoId: string; title: string }, on: boolean) => run('block', async () => {
    live.setState(await api('/api/music/block', { body: { videoId: song.videoId, blocked: on } }));
    setBlocked(b => { const n = new Set(b); if (on) n.add(song.videoId); else n.delete(song.videoId); return n; });
    setLast(on ? song : null);
  });
  return { blocked, last, set, busy: busy === 'block' };
}
export type Block = ReturnType<typeof useBlock>;

/** "on air" monitor: the current track with transport controls. Used on the dashboard and the queue page. */
export function NowPlaying({ block: shared }: { block?: Block }) {
  const own = useBlock(), block = shared ?? own;
  const { state, progress } = useLive();
  const { control, shortcut, unstick, busy } = useControl();
  const press = useRef(shortcut);
  press.current = shortcut;
  useEffect(() => {
    const on = (e: KeyboardEvent) => { const a = e.defaultPrevented ? null : panelShortcut(e); if (a) void press.current(a); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  const [vol, setVol] = useState<number | null>(null);
  if (!state) return <div className="h-40 animate-pulse rounded-xl border border-line bg-card" />;
  const cur = state.current;
  const pct = cur && progress.duration ? (progress.position / progress.duration) * 100 : 0;
  const volume = vol ?? state.volume;
  return <section className="overflow-hidden rounded-xl border border-line bg-card" aria-label="Tocando agora">
    <div className="flex flex-col gap-4 p-4 sm:flex-row">
      <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-bg sm:w-56">
        {cur ? <img src={`https://i.ytimg.com/vi/${cur.videoId}/mqdefault.jpg`} alt="" className="h-full w-full object-cover" />
          : <div className="grid h-full place-items-center text-4xl text-mute/40">♪</div>}
        {cur && state.playerConnected && !state.paused && <span className="absolute top-2 left-2 flex items-center gap-1.5 rounded bg-live px-1.5 py-0.5 text-[11px] font-bold text-white"><span className="onair-dot h-1.5 w-1.5 rounded-full bg-white" />NO AR</span>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-xs text-mute">{!cur ? 'Nada tocando' : state.paused ? 'Pausado' : !state.playerConnected ? 'Aguardando o widget no OBS' : 'Tocando agora'}</p>
        <h2 className="wide mt-1 line-clamp-2 text-xl font-bold">{cur ? cur.title || 'Carregando título…' : 'A fila está vazia'}</h2>
        <p className="mt-1 text-sm text-mute">
          {cur ? <>{cur.requester ? <>pedido por <b className="text-ink">@{cur.requester.name}</b> · </> : null}{SOURCE_LABEL[cur.source]}
            <a href={`https://youtu.be/${cur.videoId}`} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 hover:text-ink"><Youtube size={14} />abrir</a></>
            : 'Os pedidos do chat aparecem aqui.'}
        </p>
        {cur && state.votes.count > 0 && <p className="mt-1 text-sm text-accent">{state.votes.count}/{state.votes.needed} votos para pular</p>}
        <div className="mt-auto pt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} /></div>
          <div className="mt-1.5 flex justify-between text-xs text-mute"><span>{cur && progress.duration ? mmss(progress.position) : '--:--'}</span><span>{cur && progress.duration ? mmss(progress.duration) : '--:--'}</span></div>
        </div>
      </div>
    </div>
    {block.last && <div role="status" className="flex items-center gap-3 border-t border-line px-4 py-2 text-sm"><Ban size={15} className="shrink-0 text-live" aria-hidden="true" /><span className="min-w-0 flex-1 truncate">Bloqueada: {block.last.title || block.last.videoId}</span><Button size="sm" variant="quiet" disabled={block.busy} onClick={() => block.set(block.last!, false)}>Desfazer</Button></div>}
    <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
      <Button size="icon" variant="quiet" onClick={() => control('back')} disabled={busy === 'back'} aria-label="Voltar música" title="Voltar (P)"><SkipBack size={18} /></Button>
      <Button size="icon" variant="quiet" onClick={() => shortcut('rewind')} disabled={!cur} aria-label="Retroceder 10 segundos" title="Retroceder 10 s (J)"><RotateCcw size={17} /></Button>
      {state.paused || !cur
        ? <Button size="icon" variant="primary" onClick={() => control('resume')} disabled={!cur} aria-label="Continuar" title="Continuar (K)"><Play size={18} /></Button>
        : <Button size="icon" variant="primary" onClick={() => control('pause')} aria-label="Pausar" title="Pausar (K)"><Pause size={18} /></Button>}
      <Button size="icon" variant="quiet" onClick={() => shortcut('forward')} disabled={!cur} aria-label="Avançar 10 segundos" title="Avançar 10 s (L)"><RotateCw size={17} /></Button>
      <Button size="icon" variant="quiet" onClick={() => control('skip')} disabled={!cur || busy === 'skip'} aria-label="Pular música" title="Pular (N)"><SkipForward size={18} /></Button>
      <Button size="sm" variant="danger" onClick={() => cur && block.set({ videoId: cur.videoId, title: cur.title }, true)} disabled={!cur || block.busy} title="Pula agora e não deixa pedir de novo"><Ban size={15} />Bloquear</Button>
      <Button size="sm" onClick={unstick} disabled={!cur || !state.playerConnected} busy={busy === 'unstick'} title="A música aparece mas não anda? Recarrega o player no OBS, do mesmo ponto"><RefreshCw size={15} />Destravar</Button>
      <div className="ml-2 flex min-w-40 flex-1 items-center gap-2 sm:max-w-60">
        <button onClick={() => control('volume', volume ? 0 : 50)} className="text-mute hover:text-ink" aria-label={volume ? 'Silenciar' : 'Ativar som'}>{volume ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
        <input type="range" min={0} max={100} value={volume} aria-label="Volume" className="w-full accent-accent"
          onChange={e => setVol(+e.target.value)} onPointerUp={() => { if (vol !== null) void control('volume', vol).then(() => setVol(null)); }} onKeyUp={() => { if (vol !== null) void control('volume', vol).then(() => setVol(null)); }} />
        <span className="w-8 text-right text-xs text-mute">{volume}</span>
      </div>
      <Button size="sm" variant={state.requestsOpen ? 'ghost' : 'danger'} className="ml-auto" onClick={() => control(state.requestsOpen ? 'close' : 'open')}>
        <Radio size={15} />{state.requestsOpen ? 'Pedidos abertos' : 'Pedidos fechados'}
      </Button>
    </div>
  </section>;
}

export function CopyUrl({ url, label = 'Copiar URL do OBS', variant = 'ghost' }: { url: string; label?: string; variant?: 'ghost' | 'primary' }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  return <Button variant={variant} disabled={!url} onClick={async () => {
    try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 1500); toast('ok', 'URL copiada. Ela é secreta: não mostre na live.'); }
    catch { toast('error', 'O navegador bloqueou a área de transferência. Copie a URL manualmente.'); }
  }}>{done ? <Check size={16} /> : <Copy size={16} />}{label}</Button>;
}

export function useWidget() {
  const [w, setW] = useState<{ draft: WidgetDesign; published: WidgetDesign; publishedAt: string; overlayUrl: string } | null>(null);
  const load = () => api('/api/widget').then(setW);
  useEffect(() => { void load(); }, []);
  return { widget: w, reload: load, setWidget: setW };
}
