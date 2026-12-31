import type { CSSProperties, ReactNode } from 'react';
import { resolveColor, type Notice, type PublicState, type WidgetComponent, type WidgetDesign } from '@kash/contracts';
import { mmss } from '../lib/api.ts';
import { currentLine } from './lyrics.ts';
import { splitTitle, tidyTitle } from './title.ts';

// One renderer for the editor canvas, the theme gallery, the landing demo and the OBS overlay.
// Everything comes from validated structured data; nothing user-supplied is ever injected as HTML or CSS text.

export interface Progress { position: number; duration: number }
export interface RenderCtx { design: WidgetDesign; state: PublicState; progress: Progress; notices: Notice[]; assetBase: string; editor?: boolean }

const FONT_STACK: Record<string, string> = {
  'Inter': "'Inter', 'Segoe UI', system-ui, sans-serif",
  'Barlow Semi Condensed': "'Barlow Semi Condensed', 'Segoe UI', system-ui, sans-serif",
  'Bebas Neue': "'Bebas Neue', Impact, sans-serif",
  'Orbitron': "'Orbitron', system-ui, sans-serif",
  'Press Start 2P': "'Press Start 2P', monospace",
};

function rgba(hex: string, a: number) {
  if (!hex.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

/** parts with nothing to show right now: their background must not stay behind as an empty strip */
const isEmpty = (c: WidgetComponent, s: PublicState) => (c.type === 'lyrics' && !s.lyrics?.length) || (c.type === 'ranking' && !s.ranking.length);

export function isShown(c: WidgetComponent, state: PublicState) {
  if (!c.visible) return false;
  return c.showWhen === 'always' || (c.showWhen === 'playing' ? !!state.current : !state.current);
}

function background(c: WidgetComponent, p: WidgetDesign['palette']): string {
  const f = c.box.fill;
  const col = f.colors.map(x => resolveColor(x, p));
  const base = f.kind === 'none' ? 'transparent' : f.kind === 'solid' ? col[0]
    : `linear-gradient(${f.angle}deg, ${col.length > 1 ? col.join(', ') : `${col[0]}, ${col[0]}`})`;
  if (!f.stripes) return base;
  const stripe = `repeating-linear-gradient(115deg, ${rgba(p.accent, 0.12)} 0 2px, transparent 2px 22px)`;
  return f.kind === 'none' ? stripe : `${stripe}, ${base}`;
}

export function textStyle(c: WidgetComponent, p: WidgetDesign['palette']): CSSProperties {
  const t = c.text;
  return {
    fontFamily: FONT_STACK[t.font], fontSize: t.size, fontWeight: t.weight, color: resolveColor(t.color, p),
    fontStyle: t.italic ? 'italic' : 'normal', textTransform: t.uppercase ? 'uppercase' : 'none', textAlign: t.align,
    letterSpacing: t.letterSpacing ? `${t.letterSpacing / 10}em` : undefined, lineHeight: 1.2,
    textShadow: t.shadow ? '0 2px 6px rgba(0,0,0,.75)' : undefined,
    WebkitTextStroke: t.outline ? '1px rgba(0,0,0,.85)' : undefined, paintOrder: t.outline ? 'stroke fill' : undefined,
  };
}

/** parallelogram clip for the video when the theme is skewed (legacy Dragão clip-path) */
export function skewClip(c: WidgetComponent) {
  if (!c.box.skew) return undefined;
  const off = Math.round(Math.abs(Math.tan((c.box.skew * Math.PI) / 180)) * c.h);
  return c.box.skew < 0 ? `polygon(${off}px 0, 100% 0, calc(100% - ${off}px) 100%, 0 100%)` : `polygon(0 0, calc(100% - ${off}px) 0, 100% 100%, ${off}px 100%)`;
}

export function frameStyle(c: WidgetComponent, z: number): CSSProperties {
  return { position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h, zIndex: z, opacity: c.opacity, transform: c.rotation ? `rotate(${c.rotation}deg)` : undefined };
}

const H = ({ c, p, children }: { c: WidgetComponent; p: WidgetDesign['palette']; children: ReactNode }) =>
  <b style={{ color: resolveColor(c.text.highlight, p), fontWeight: Math.min(900, c.text.weight + 100) }}>{children}</b>;

function Content({ c, ctx }: { c: WidgetComponent; ctx: RenderCtx }) {
  const { design: d, state: s, progress } = ctx, p = d.palette, cur = s.current;
  const clamp = (n: number): CSSProperties => ({ WebkitLineClamp: n, lineClamp: n });
  const accent = resolveColor(c.text.highlight, p);
  switch (c.type) {
    case 'panel': return null;
    case 'video':
    case 'cover': {
      if (cur) return <img src={`https://i.ytimg.com/vi/${cur.videoId}/hqdefault.jpg`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />;
      return <div style={{ display: 'grid', placeItems: 'center', height: '100%', fontSize: Math.min(c.w, c.h) * 0.28, color: resolveColor('$accent', p) }}>♪</div>;
    }
    case 'status': {
      const label = !cur ? (s.requestsOpen ? 'FILA DE MÚSICAS' : 'PEDIDOS FECHADOS') : s.paused ? 'PAUSADO' : 'TOCANDO AGORA';
      const mark = !cur ? '' : s.paused ? '❚❚ ' : c.text.italic ? '»» ' : '● ';
      return <div className="kw-clamp" style={clamp(1)}><span className={cur && !s.paused ? 'kw-pulse' : ''}>{mark}</span>{label}</div>;
    }
    case 'title':
      return <div key={cur?.key} className={`kw-clamp kw-enter-${c.enter}`} style={clamp(c.text.maxLines)}>{cur ? (d.components.some(x => x.type === 'artist' && x.visible) ? splitTitle(cur.title).song : tidyTitle(cur.title)) || 'Carregando…' : d.states.idleTitle}</div>;
    case 'artist': {
      return <div className="kw-clamp" style={clamp(c.text.maxLines)}>{cur ? splitTitle(cur.title).artist : ''}</div>;
    }
    case 'avatar':
      return <div style={{ display: 'grid', placeItems: 'center', height: '100%', fontSize: Math.min(c.w, c.h) * 0.45, lineHeight: 1 }}>{cur?.requester ? [...cur.requester.name][0].toUpperCase() : '♪'}</div>;
    case 'requesterStats': {
      const at = cur?.requester ? s.ranking.findIndex(r => r.name === cur.requester!.name) : -1;
      return at < 0 ? null : <div className="kw-clamp" style={clamp(1)}>{s.ranking[at].count} {s.ranking[at].count === 1 ? 'pedido' : 'pedidos'} · {at + 1}º no ranking</div>;
    }
    case 'requester':
      return <div key={cur?.key} className={`kw-clamp kw-enter-${c.enter}`} style={clamp(c.text.maxLines)}>
        {!cur ? d.states.idleSubtitle
          : cur.source === 'fallback' ? `playlist do canal · peça a sua com ${s.commandNames.request}`
          : cur.source === 'related' ? `parecida com a última · peça a sua com ${s.commandNames.request}`
          : cur.requester ? <>pedido por <H c={c} p={p}>@{cur.requester.name}</H></> : ''}
      </div>;
    case 'progress': {
      const pct = cur && progress.duration ? Math.min(100, (progress.position / progress.duration) * 100) : 0;
      const bar = resolveColor(c.props.barColor ?? '$accent', p);
      return <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        <div style={{ position: 'relative', height: '100%', width: `${pct}%`, background: c.box.glow ? `linear-gradient(90deg, ${resolveColor('$accent2', p)}, ${bar})` : bar,
          boxShadow: c.box.glow ? `0 0 10px ${rgba(bar, 0.8)}` : undefined, transition: 'width .25s linear', overflow: 'hidden' }}>
          {c.props.shimmer && pct > 0 && <div className="kw-shimmer" />}
        </div>
      </div>;
    }
    case 'time': {
      if (!cur || !progress.duration) return null;
      const m = c.props.timeMode ?? 'both';
      return <div>{m === 'total' ? mmss(progress.duration) : m === 'elapsed' ? mmss(progress.position) : `${mmss(progress.position)} / ${mmss(progress.duration)}`}</div>;
    }
    case 'votes':
      return cur && s.votes.count ? <div>{s.commandNames.skip} {s.votes.count}/{s.votes.needed}</div> : null;
    case 'queueCount':
      return <div>{s.queue.length ? `${s.queue.length} na fila` : 'fila vazia'}</div>;
    case 'upNext':
      return <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {s.queue.slice(0, c.props.count ?? 3).map((t, i) => (
          <div key={t.key} className="kw-clamp" style={clamp(1)}><H c={c} p={p}>{i + 1}.</H> {tidyTitle(t.title) || t.videoId}{t.requester && <span style={{ opacity: .7 }}> · @{t.requester.name}</span>}</div>
        ))}
        {!s.queue.length && <div style={{ opacity: .6 }}>Nada na fila</div>}
      </div>;
    case 'ranking': {
      const top = s.ranking.slice(0, c.props.count ?? 3);
      if (!top.length && !ctx.editor) return null;
      return <div style={{ display: 'flex', alignItems: 'center', gap: 18, height: '100%', whiteSpace: 'nowrap', justifyContent: c.text.align === 'center' ? 'center' : 'flex-start' }}>
        <span style={{ fontSize: '0.75em', fontWeight: 700, letterSpacing: '.2em', color: resolveColor('$accent2', p) }}>TOP DJs</span>
        {(top.length ? top : [{ name: 'ranking vazio', count: 0 }]).map((r, i) => (
          <span key={r.name} style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{['👑', '🥈', '🥉'][i] ?? `${i + 1}.`} <H c={c} p={p}>{r.name}</H> <span style={{ opacity: .6 }}>{r.count}</span></span>
        ))}
      </div>;
    }
    case 'lyrics': {
      const lines = s.lyrics;
      if (!lines?.length) return ctx.editor ? <div style={{ opacity: .5 }}>♪ letra sincronizada ♪</div> : null;
      const i = currentLine(lines, progress.position, s.lyricsOffset);
      return <div>
        <div className="kw-clamp" style={clamp(1)}>{lines[i]?.[1] || '♪'}</div>
        {c.props.showNext && <div className="kw-clamp" style={{ ...clamp(1), fontSize: '0.68em', opacity: .6, fontWeight: 500 }}>{lines[i + 1]?.[1] ?? ''}</div>}
      </div>;
    }
    case 'commands': {
      const n = s.commandNames;
      const sep = <span style={{ margin: '0 10px', opacity: .5 }}>{c.text.italic ? '//' : '·'}</span>;
      return <div className="kw-clamp" style={{ ...clamp(1), height: '100%', display: 'flex', alignItems: 'center', justifyContent: c.text.align === 'center' ? 'center' : 'flex-start' }}>
        <span><H c={c} p={p}>{n.request}</H> nome ou link</span>{sep}<span><H c={c} p={p}>{n.skip}</H> {n.votesNeeded} votos</span>{sep}<span><H c={c} p={p}>{n.remove}</H> seu pedido</span>
      </div>;
    }
    case 'notifications':
      return <div style={{ display: 'flex', flexDirection: 'column', alignItems: c.text.align === 'center' ? 'center' : c.text.align === 'right' ? 'flex-end' : 'flex-start', gap: 4 }}>
        {(ctx.notices.length || !ctx.editor ? ctx.notices.slice(-3) : [{ id: 0, kind: 'success' as const, text: '🎵 @fulano adicionou: exemplo de notificação' }]).map(n => (
          <div key={n.id} className={ctx.editor ? '' : 'kw-toast'} style={{
            padding: '8px 14px', borderRadius: c.text.italic ? 0 : 10, width: 'fit-content', maxWidth: '100%',
            clipPath: c.text.italic ? 'polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)' : undefined,
            background: n.kind === 'error' ? resolveColor('$surface', p) : accent,
            color: n.kind === 'error' ? resolveColor('$text', p) : resolveColor(c.text.color, p),
            boxShadow: n.kind === 'error' ? `inset 3px 0 ${resolveColor('$accent2', p)}` : undefined,
          }}>{n.text}</div>
        ))}
      </div>;
    case 'image':
      return c.props.assetId
        ? <img src={`${ctx.assetBase}${c.props.assetId}`} alt="" draggable={false} onError={e => (e.currentTarget.style.display = 'none')} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', pointerEvents: 'none' }} />
        : ctx.editor ? <div style={{ height: '100%', display: 'grid', placeItems: 'center', border: '1px dashed rgba(255,255,255,.3)', fontSize: 11, color: 'rgba(255,255,255,.55)', fontFamily: 'system-ui' }}>imagem</div> : null;
    case 'text':
      return <div className="kw-clamp" style={{ ...clamp(c.text.maxLines), whiteSpace: 'pre-wrap' }}>{c.props.content}</div>;
  }
}

/** the visual of one component, without position (the editor wraps it in its own drag frame) */
export function ComponentBody({ c, ctx }: { c: WidgetComponent; ctx: RenderCtx }) {
  const p = ctx.design.palette, b = c.box;
  const isMedia = c.type === 'video' || c.type === 'cover';
  return <>
    <div style={{
      position: 'absolute', inset: 0, background: background(c, p), borderRadius: b.radius,
      border: b.borderWidth ? `${b.borderWidth}px solid ${resolveColor(b.borderColor, p)}` : undefined,
      transform: b.skew && !isMedia ? `skewX(${b.skew}deg)` : undefined, clipPath: isMedia ? skewClip(c) : undefined,
      boxShadow: [b.shadow && '0 6px 18px rgba(0,0,0,.45)', b.glow && c.type !== 'progress' && `0 0 18px ${rgba(resolveColor('$accent', p), 0.45)}`].filter(Boolean).join(', ') || undefined,
    }} />
    <div style={{ position: 'absolute', inset: 0, padding: b.padding, overflow: c.type === 'notifications' ? 'visible' : 'hidden', borderRadius: isMedia ? b.radius : undefined, clipPath: isMedia ? skewClip(c) : undefined, display: 'flex', flexDirection: 'column', justifyContent: ['panel', 'notifications', 'upNext'].includes(c.type) ? 'flex-start' : 'center', ...textStyle(c, p) }}>
      <Content c={c} ctx={ctx} />
    </div>
  </>;
}

/**
 * The whole widget. `playerHost` (overlay only) is rendered as a fixed sibling positioned over the video
 * component, never re-parented, so restyling or reordering layers never reloads the YouTube iframe.
 */
export function WidgetCanvas({ ctx, playerHost, scale = 1 }: { ctx: RenderCtx; playerHost?: ReactNode; scale?: number }) {
  const { design: d, state } = ctx;
  const videoIndex = d.components.findIndex(c => c.type === 'video');
  const video = d.components[videoIndex];
  const hidden = d.states.hideWhenIdle && !state.current && !ctx.editor;
  return (
    <div className="kw-canvas" style={{ position: 'relative', width: d.canvas.width, height: d.canvas.height, transform: scale !== 1 ? `scale(${scale})` : undefined, transformOrigin: '0 0', opacity: hidden ? 0 : 1 }}>
      {d.components.map((c, i) => isShown(c, state) && (ctx.editor || !isEmpty(c, state)) && (c.type !== 'video' || !playerHost) && (
        <div key={c.id} style={frameStyle(c, i + 1)} className={c.enter !== 'none' && c.type !== 'title' && c.type !== 'requester' ? `kw-enter-${c.enter}` : ''}>
          <ComponentBody c={c} ctx={ctx} />
        </div>
      ))}
      {playerHost && video && (
        <div style={{ ...frameStyle(video, videoIndex + 1), borderRadius: video.box.radius, overflow: 'hidden', clipPath: skewClip(video),
          background: resolveColor(video.box.fill.colors[0], d.palette) }}>
          {playerHost}
        </div>
      )}
    </div>
  );
}
