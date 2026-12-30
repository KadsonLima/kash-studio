import { useEffect, useState } from 'react';

/** Look of an on-screen widget, live from the server. Reconnects forever; `revoked` once its address was replaced. */
export function useOverlayConfig<C>(widget: 'controller' | 'keyboard', token: string): { config: C | null; revoked: boolean } {
  const [config, setConfig] = useState<C | null>(null);
  const [revoked, setRevoked] = useState(false);

  useEffect(() => {
    for (const e of [document.documentElement, document.body]) e.style.background = 'transparent';
    document.body.style.overflow = 'hidden';
  }, []);

  useEffect(() => {
    let stop = false, retry = 0, timer: number | undefined, sock: WebSocket;
    const connect = () => {
      sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${widget}?token=${encodeURIComponent(token)}`);
      sock.onopen = () => { retry = 0; };
      sock.onmessage = e => {
        const m = JSON.parse(e.data) as { type: 'config'; config: C } | { type: 'revoked' };
        if (m.type === 'config') setConfig(m.config); else { stop = true; setRevoked(true); }
      };
      sock.onclose = e => {
        if (e.code === 4001 && !stop) { stop = true; setRevoked(true); }
        if (!stop) timer = window.setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++));
      };
    };
    connect();
    return () => { stop = true; clearTimeout(timer); sock.close(); };
  }, [widget, token]);
  return { config, revoked };
}

export const REVOKED_STYLE = { margin: 0, padding: 16, font: "600 18px 'Inter', sans-serif", color: '#fff', background: '#1b1b22' };
