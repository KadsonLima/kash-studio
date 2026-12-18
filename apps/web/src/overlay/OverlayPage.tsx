import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { Notice, PlayerMessage, PublicState, ServerMessage, WidgetDesign } from '@kash/contracts';
import { WidgetCanvas, type Progress } from '../widget/Renderer.tsx';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void; obsstudio?: unknown } }

let ytReady: Promise<any> | null = null;
function loadYouTube(): Promise<any> {
  ytReady ??= new Promise(res => {
    if (window.YT?.Player) return res(window.YT);
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.append(s);
  });
  return ytReady;
}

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
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<any>(null);
  const loaded = useRef({ playId: -1, started: false });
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
      const sock = new WebSocket(`${proto}://${location.host}/ws/overlay?token=${encodeURIComponent(token)}`);
      ws.current = sock;
      sock.onopen = () => { retry = 0; setStatus('ok'); };
      sock.onmessage = e => {
        const m = JSON.parse(e.data) as ServerMessage;
        if (m.type === 'hello') { setDesign(m.design); setState(m.state); setRole(m.role === 'dashboard' ? null : m.role); }
        else if (m.type === 'state') setState(m.state);
        else if (m.type === 'design') setDesign(m.design);
        else if (m.type === 'role') setRole(m.role);
        else if (m.type === 'progress') setProgress({ position: m.position, duration: m.duration });
        else if (m.type === 'seek' && m.playId === loaded.current.playId) player.current?.seekTo?.(m.position, true);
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

  // the player lives only in the leader overlay
  useEffect(() => {
    if (role !== 'player' || !host.current || player.current) return;
    let cancelled = false;
    void loadYouTube().then(YT => {
      if (cancelled || !host.current) return;
      const el = document.createElement('div');
      host.current.append(el);
      player.current = new YT.Player(el, {
        width: '100%', height: '100%',
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, rel: 0, playsinline: 1 },
        events: {
          onReady: () => sync(),
          onStateChange: (e: any) => {
            const p = player.current, id = loaded.current.playId;
            if (e.data === YT.PlayerState.ENDED) return send({ type: 'ended', playId: id });
            if (e.data === YT.PlayerState.PLAYING && !loaded.current.started) {
              loaded.current.started = true;
              send({ type: 'started', playId: id, duration: p.getDuration() || 0, title: p.getVideoData?.().title ?? '' });
            }
            if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.PLAYING) {
              const paused = e.data === YT.PlayerState.PAUSED;
              if (stateRef.current && paused !== stateRef.current.paused) send({ type: 'paused', playId: id, paused });
            }
          },
          onError: (e: any) => send({ type: 'error', playId: loaded.current.playId, code: Number(e.data) || 0 }),
        },
      });
    });
    return () => { cancelled = true; };
  }, [role]);

  // apply server state to the player: load on new playId, pause/resume, volume
  const sync = () => {
    const p = player.current, s = stateRef.current;
    if (!p?.loadVideoById || !s) return;
    if (!s.current) { if (loaded.current.playId !== s.playId) { p.stopVideo(); loaded.current = { playId: s.playId, started: false }; } return; }
    if (loaded.current.playId !== s.playId) {
      loaded.current = { playId: s.playId, started: false };
      p.loadVideoById(s.current.videoId);
    }
    p.setVolume(s.volume);
    if (s.volume) p.unMute();
    const ps = p.getPlayerState?.();
    if (s.paused && ps === 1) p.pauseVideo();
    if (!s.paused && ps === 2) p.playVideo();
  };
  useEffect(sync, [state]);

  // leader reports progress (also drives its own bar locally, 4x/s like the legacy widget)
  useEffect(() => {
    if (role !== 'player') return;
    let n = 0;
    const t = window.setInterval(() => {
      const p = player.current;
      if (!p?.getDuration || !stateRef.current?.current) return;
      const d = p.getDuration(), pos = p.getCurrentTime();
      if (!d) return;
      setProgress({ position: pos, duration: d });
      if (++n % 4 === 0) send({ type: 'progress', playId: loaded.current.playId, position: pos, duration: d });
    }, 250);
    return () => clearInterval(t);
  }, [role]);

  // OBS: optionally pause while the source is hidden (replaces the legacy mute shortcut, no OBS password needed)
  useEffect(() => {
    const onVis = (e: Event) => {
      const visible = (e as CustomEvent<{ visible: boolean }>).detail?.visible;
      if (role === 'player' && visible === false && stateRef.current?.pauseWhenHidden) player.current?.pauseVideo?.();
    };
    window.addEventListener('obsSourceVisibleChanged', onVis);
    return () => window.removeEventListener('obsSourceVisibleChanged', onVis);
  }, [role]);

  if (status === 'revoked') return <Msg>Este link do widget foi trocado. Copie a nova URL no painel do Kash Studio.</Msg>;
  if (!design || !state) return status === 'connecting' ? <Msg>Conectando ao Kash Studio…</Msg> : null;

  const playerHost = role === 'player'
    ? <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <div ref={host} style={{ position: 'absolute', inset: 0 }} />
        {!state.current && <Idle accent={design.palette.accent} />}
      </div>
    : undefined;
  return <WidgetCanvas ctx={{ design, state, progress, notices, assetBase: '/media/' }} playerHost={playerHost} />;
}

const Idle = ({ accent }: { accent: string }) => <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 56, color: accent, background: 'rgba(0,0,0,.6)' }}>♪</div>;
const Msg = ({ children }: { children: string }) => <div style={{ font: '600 15px system-ui', color: '#fff', background: 'rgba(0,0,0,.7)', padding: '8px 14px', borderRadius: 8, display: 'inline-block', margin: 12 }}>{children}</div>;
