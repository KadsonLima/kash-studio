import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { SHORTCUTS, type Shortcut } from '@kash/contracts';
import type { DjVoice, Notice, PlayerMessage, PublicState, ServerMessage, WidgetDesign } from '@kash/contracts';
import { djLine } from './dj.ts';
import { WidgetCanvas, type Progress } from '../widget/Renderer.tsx';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void; obsstudio?: unknown } }

let ytReady: Promise<any> | null = null;
function loadYouTube(): Promise<any> {
  ytReady ??= new Promise(res => {
    if (window.YT?.Player) return res(window.YT);
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    // OBS often opens before the network is ready: one failed download must not leave the widget silent forever
    let wait = 1000;
    const add = () => {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { s.remove(); setTimeout(add, wait); wait = Math.min(30_000, wait * 2); };
      document.head.append(s);
    };
    add();
  });
  return ytReady;
}

// tells the server that a reconnecting socket is this same page, so it gets its place back at once
const PAGE_ID = Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 10)).join('').padEnd(12, '0');
// a video that should be playing but does not move: load it again (once) before the server gives up on it
const RELOAD_MS = 45_000;
// YouTube pauses for a moment when it changes songs or jumps to another point: only a pause that lasts counts
const SETTLE_MS = 1200;
/** how much of the music stays while the DJ talks */
const DUCK = 0.2;

/**
 * OBS browser source. Shows the published design; the first connected overlay of a channel hosts the
 * YouTube player and reports started/progress/ended/error with the playId it is playing. The server decides
 * everything else. Reconnects forever with backoff.
 */
export default function OverlayPage() {
  const { token = '' } = useParams();
  const [design, setDesign] = useState<WidgetDesign | null>(null);
  const [state, setState] = useState<PublicState | null>(null);
  const [role, setRole] = useState<'player' | 'mirror' | null>(null);
  const [progress, setProgress] = useState<Progress>({ position: 0, duration: 0 });
  const [notices, setNotices] = useState<Notice[]>([]);
  const [status, setStatus] = useState<'connecting' | 'ok' | 'revoked'>('connecting');
  const ws = useRef<WebSocket | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const player = useRef<any>(null);
  const loaded = useRef({ playId: -1, started: false });
  const resume = useRef({ playId: -1, position: 0 });  // where to start if the current track has to be loaded again
  const pausedByHiding = useRef(false);
  const dj = useRef<HTMLAudioElement | null>(null);  // the line being said, if any
  const stateRef = useRef<PublicState | null>(null);
  stateRef.current = state;

  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.overflow = 'hidden';
  }, []);

  // connection with automatic reconnect
  useEffect(() => {
    let stop = false, retry = 0, timer: number | undefined;
    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const sock = new WebSocket(`${proto}://${location.host}/ws/overlay?token=${encodeURIComponent(token)}&client=${PAGE_ID}`);
      ws.current = sock;
      sock.onopen = () => { retry = 0; setStatus('ok'); };
      sock.onmessage = e => {
        const m = JSON.parse(e.data) as ServerMessage;
        if (m.type === 'hello') { if (m.position) resume.current = { playId: m.state.playId, position: m.position }; setDesign(m.design); setState(m.state); setRole(m.role === 'dashboard' ? null : m.role); }
        else if (m.type === 'state') setState(m.state);
        else if (m.type === 'design') setDesign(m.design);
        else if (m.type === 'role') { if (m.position && stateRef.current) resume.current = { playId: stateRef.current.playId, position: m.position }; setRole(m.role); }
        else if (m.type === 'progress') setProgress({ position: m.position, duration: m.duration });
        else if (m.type === 'seek' && m.playId === loaded.current.playId) player.current?.seekTo?.(m.position, true);
        else if (m.type === 'dj') speak(m.url ?? djLine(m.line, m.voice), m.volume);
        else if (m.type === 'notice') { setNotices(n => [...n.slice(-2), m.notice]); setTimeout(() => setNotices(n => n.filter(x => x.id !== m.notice.id)), 5200); }
        else if (m.type === 'revoked') { stop = true; setStatus('revoked'); }
      };
      sock.onclose = e => {
        if (e.code === 4001) { stop = true; setStatus('revoked'); }
        if (stop) return;
        setStatus('connecting');
        timer = window.setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++));
      };
    };
    connect();
    const ping = window.setInterval(() => send({ type: 'ping' }), 25_000);
    return () => { stop = true; clearTimeout(timer); clearInterval(ping); ws.current?.close(); };
  }, [token]);

  const send = (m: PlayerMessage) => { if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(m)); };

  // the music goes down while the DJ talks, and always comes back: at the end, on error, or if the line is cut by another
  const level = () => { const s = stateRef.current; if (s) player.current?.setVolume?.(dj.current && !dj.current.paused ? Math.round(s.volume * DUCK) : s.volume); };
  const speak = (url: string | null, volume: number) => {
    dj.current?.pause();
    if (!url) { dj.current = null; return level(); }
    const a = dj.current = new Audio(url);
    a.volume = volume / 100;
    const done = () => { if (dj.current === a) { dj.current = null; level(); } };
    a.onplaying = level; a.onended = done; a.onerror = done;
    a.play().catch(done);
  };
  useEffect(() => () => { dj.current?.pause(); dj.current = null; }, []);

  // the player lives only in the leader overlay, and exactly as long as its place on the page: when either goes away
  // (another overlay takes over, the layout changes) it is destroyed, so coming back builds a working one
  useEffect(() => {
    if (role !== 'player' || !host) return;
    let cancelled = false, settle: number | undefined;
    void loadYouTube().then(YT => {
      if (cancelled) return;
      const el = document.createElement('div');
      host.append(el);
      loaded.current = { playId: -1, started: false };
      player.current = new YT.Player(el, {
        width: '100%', height: '100%',
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, rel: 0, playsinline: 1 },
        events: {
          onReady: () => { if (!cancelled) sync(); },
          onStateChange: (e: any) => {
            if (cancelled) return;
            const p = player.current, id = loaded.current.playId;
            clearTimeout(settle);
            if (e.data === YT.PlayerState.ENDED) return send({ type: 'ended', playId: id });
            if (e.data === YT.PlayerState.PLAYING && !loaded.current.started) {
              loaded.current.started = true;
              if (stateRef.current?.paused) p.pauseVideo();  // paused before it got to start: obey, don't report "playing"
              send({ type: 'started', playId: id, duration: p.getDuration() || 0, title: p.getVideoData?.().title ?? '' });
              if (stateRef.current?.paused) return;
            }
            if (e.data === YT.PlayerState.PLAYING && stateRef.current?.paused) send({ type: 'paused', playId: id, paused: false });
            if (e.data === YT.PlayerState.PAUSED) settle = window.setTimeout(() => {
              const s = stateRef.current;
              if (cancelled || !s?.current || s.paused || s.playId !== id || loaded.current.playId !== id || p.getPlayerState?.() !== YT.PlayerState.PAUSED) return;
              if (loaded.current.started) send({ type: 'paused', playId: id, paused: true }); else p.playVideo();
            }, SETTLE_MS);
          },
          onError: (e: any) => !cancelled && send({ type: 'error', playId: loaded.current.playId, code: Number(e.data) || 0 }),
        },
      });
    });
    return () => { cancelled = true; clearTimeout(settle); player.current?.destroy?.(); player.current = null; host.replaceChildren(); };
  }, [role, host]);

  // apply server state to the player: load on new playId, pause/resume, volume
  const sync = () => {
    const p = player.current, s = stateRef.current;
    if (!p?.loadVideoById || !s) return;
    if (!s.current) { if (loaded.current.playId !== s.playId) { p.stopVideo(); loaded.current = { playId: s.playId, started: false }; } return; }
    if (loaded.current.playId !== s.playId) {
      loaded.current = { playId: s.playId, started: false };
      const video = { videoId: s.current.videoId, startSeconds: resume.current.playId === s.playId ? Math.floor(resume.current.position) : 0 };
      if (s.paused) p.cueVideoById(video); else p.loadVideoById(video);  // load starts playing by itself
    } else if (loaded.current.started && p.getPlayerState?.() === 0) {
      send({ type: 'ended', playId: s.playId });  // it ended while we were offline and the server never heard of it
    }
    level();
    if (s.volume) p.unMute();
    const ps = p.getPlayerState?.();
    if (s.paused && ps === 1) p.pauseVideo();
    if (!s.paused) pausedByHiding.current = false;
    if (!s.paused && (ps === 2 || ps === 5)) p.playVideo();  // 2 paused, 5 cued
  };
  useEffect(sync, [state]);

  // leader reports progress (also drives its own bar locally, 4x/s like the legacy widget)
  useEffect(() => {
    if (role !== 'player') return;
    let sentAt = 0, still = { playId: -1, position: -1, at: 0, reloaded: false };
    const t = window.setInterval(() => {
      const p = player.current, s = stateRef.current, now = Date.now();
      if (!p?.getDuration || !s?.current) return;
      const d = p.getDuration(), pos = p.getCurrentTime() || 0, playId = loaded.current.playId;
      if (still.playId !== playId) still = { playId, position: pos, at: now, reloaded: false };
      else if (s.paused || pos !== still.position) still = { ...still, position: pos, at: now };
      else if (now - still.at > RELOAD_MS && !still.reloaded && p.loadVideoById) {
        still = { ...still, at: now, reloaded: true };
        p.loadVideoById({ videoId: s.current.videoId, startSeconds: Math.floor(pos) });
      }
      if (!d) return;
      setProgress({ position: pos, duration: d });
      if (loaded.current.started) resume.current = { playId, position: pos };
      // by the clock, not by counting ticks: a hidden source runs timers slower
      if (now - sentAt >= 950) { sentAt = now; send({ type: 'progress', playId, position: pos, duration: d }); }
    }, 250);
    return () => clearInterval(t);
  }, [role]);

  // OBS: optionally pause while the source is hidden (replaces the legacy mute shortcut, no OBS password needed)
  useEffect(() => {
    const onVis = (e: Event) => {
      const visible = (e as CustomEvent<{ visible: boolean }>).detail?.visible;
      if (role !== 'player' || !stateRef.current?.pauseWhenHidden) return;
      if (visible === false && stateRef.current.current && !stateRef.current.paused) { pausedByHiding.current = true; player.current?.pauseVideo?.(); }
      // only undo our own pause: if the streamer paused it, it stays paused
      if (visible === true && pausedByHiding.current) { pausedByHiding.current = false; player.current?.playVideo?.(); }
    };
    window.addEventListener('obsSourceVisibleChanged', onVis);
    return () => window.removeEventListener('obsSourceVisibleChanged', onVis);
  }, [role]);

  // OBS shortcuts (kash-atalhos.lua). The server drops the copies when more than one widget is open
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ id?: unknown; action?: unknown } | null>).detail;
      if (typeof d?.id === 'string' && SHORTCUTS.includes(d.action as Shortcut)) send({ type: 'shortcut', id: d.id, action: d.action as Shortcut });
    };
    window.addEventListener('kashMusic', on);
    return () => window.removeEventListener('kashMusic', on);
  }, []);

  if (status === 'revoked') return <Msg>Este link do widget foi trocado. Copie a nova URL no painel do Jamaica Studio.</Msg>;
  if (!design || !state) return status === 'connecting' ? <Msg>Conectando ao Jamaica Studio…</Msg> : null;

  const playerHost = role === 'player'
    ? <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <div ref={setHost} style={{ position: 'absolute', inset: 0 }} />
        {!state.current && <Idle accent={design.palette.accent} />}
      </div>
    : undefined;
  return <WidgetCanvas ctx={{ design, state, progress, notices, assetBase: '/media/' }} playerHost={playerHost} />;
}

const Idle = ({ accent }: { accent: string }) => <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 56, color: accent, background: 'rgba(0,0,0,.6)' }}>♪</div>;
const Msg = ({ children }: { children: string }) => <div style={{ font: '600 15px system-ui', color: '#fff', background: 'rgba(0,0,0,.7)', padding: '8px 14px', borderRadius: 8, display: 'inline-block', margin: 12 }}>{children}</div>;
