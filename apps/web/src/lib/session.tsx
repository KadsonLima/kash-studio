import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChatReply, ChatStatus, PublicState, ServerMessage } from '@kash/contracts';
import { api, ApiError } from './api.ts';

export interface Me { id: string; login: string; displayName: string; avatarUrl: string | null; role: 'user' | 'recorder' | 'admin'; plan: string }
const SessionCtx = createContext<{ me: Me | null; loading: boolean; refresh: () => Promise<void> }>({ me: null, loading: true, refresh: async () => {} });
export const useSession = () => useContext(SessionCtx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = async () => {
    try { setMe(await api<Me>('/api/me')); }
    catch (e) { if (!(e instanceof ApiError && e.status === 401)) console.error(e); setMe(null); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  // what an admin changes (the role, the plan) shows up in a page that was already open: when the person comes back to it, and every minute
  const known = !!me;
  useEffect(() => {
    if (!known) return;
    // no answer, or a login that ended, changes nothing here: the next thing the person does will say so
    const look = () => { if (!document.hidden) void api<Me>('/api/me').then(n => setMe(was => (was && JSON.stringify(was) !== JSON.stringify(n) ? n : was))).catch(() => {}); };
    const t = setInterval(look, 60_000);
    window.addEventListener('focus', look); document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); window.removeEventListener('focus', look); document.removeEventListener('visibilitychange', look); };
  }, [known]);
  return <SessionCtx.Provider value={{ me, loading, refresh }}>{children}</SessionCtx.Provider>;
}

/** live channel state for the dashboard (one socket, reconnects; progress interpolated between reports) */
export interface Live { state: PublicState | null; connected: boolean; chat: ChatStatus; progress: { position: number; duration: number }; replies: ChatReply[]; setState: (s: PublicState) => void }
const LiveCtx = createContext<Live>({ state: null, connected: false, chat: 'disconnected', progress: { position: 0, duration: 0 }, replies: [], setState: () => {} });
export const useLive = () => useContext(LiveCtx);

export function LiveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PublicState | null>(null);
  const [connected, setConnected] = useState(false);
  const [chat, setChat] = useState<ChatStatus>('disconnected');
  const [replies, setReplies] = useState<ChatReply[]>([]);
  const last = useRef({ playId: -1, position: 0, duration: 0, at: 0 });
  const [, force] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let stop = false, retry = 0, ws: WebSocket, timer: number;
    const connect = () => {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/dashboard`);
      ws.onopen = () => { retry = 0; setConnected(true); };
      ws.onmessage = e => {
        const m = JSON.parse(e.data) as ServerMessage;
        if (m.type === 'hello' || m.type === 'state') {
          if (m.state.playId !== last.current.playId) last.current = { playId: m.state.playId, position: 0, duration: m.state.current?.durationSec ?? 0, at: Date.now() };
          setState(m.state);
        } else if (m.type === 'progress') last.current = { playId: m.playId, position: m.position, duration: m.duration, at: Date.now() };
        else if (m.type === 'chat') setChat(m.status);
        else if (m.type === 'reply') setReplies(r => [...r.slice(-19), m.reply]);
      };
      ws.onclose = () => { setConnected(false); if (!stop) timer = window.setTimeout(connect, Math.min(20_000, 1000 * 2 ** retry++)); };
    };
    connect();
    const tick = window.setInterval(() => force(x => x + 1), 500);
    return () => { stop = true; clearTimeout(timer); clearInterval(tick); ws?.close(); };
  }, []);

  const l = last.current, s = stateRef.current;
  const running = s?.current && !s.paused && s.playerConnected && l.playId === s.playId && l.at;
  const position = Math.min(l.duration || Infinity, l.position + (running ? (Date.now() - l.at) / 1000 : 0));
  return <LiveCtx.Provider value={{ state, connected, chat, progress: { position: s?.current ? position : 0, duration: s?.current ? l.duration : 0 }, replies, setState }}>{children}</LiveCtx.Provider>;
}
