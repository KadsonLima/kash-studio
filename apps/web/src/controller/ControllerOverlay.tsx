import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { controllerCanvas, type ControllerConfig, type ControllerMessage } from '@kash/contracts';
import { ControllerView } from './ControllerView.tsx';
import { EMPTY_PAD, watchPad, type PadState } from './pad.ts';

/** OBS browser source: reads the gamepad right here and only gets its look from the server. Reconnects forever. */
export default function ControllerOverlay() {
  const { token = '' } = useParams();
  const [config, setConfig] = useState<ControllerConfig | null>(null);
  const [pad, setPad] = useState<PadState>(EMPTY_PAD);
  const [hidden, setHidden] = useState(false);
  const [revoked, setRevoked] = useState(false);

  useEffect(() => {
    for (const e of [document.documentElement, document.body]) e.style.background = 'transparent';
    document.body.style.overflow = 'hidden';
  }, []);

  useEffect(() => {
    let stop = false, retry = 0, timer: number | undefined, sock: WebSocket;
    const connect = () => {
      sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/controller?token=${encodeURIComponent(token)}`);
      sock.onopen = () => { retry = 0; };
      sock.onmessage = e => {
        const m = JSON.parse(e.data) as ControllerMessage;
        if (m.type === 'config') setConfig(m.config); else { stop = true; setRevoked(true); }
      };
      sock.onclose = e => {
        if (e.code === 4001 && !stop) { stop = true; setRevoked(true); }
        if (!stop) timer = window.setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++));
      };
    };
    connect();
    return () => { stop = true; clearTimeout(timer); sock.close(); };
  }, [token]);

  const { pad: index = -1, deadzone = 0, hideAfterSec = 0 } = config ?? {};
  const ready = !!config;
  useEffect(() => {
    if (!ready) return;
    let timer: number | undefined;
    const wake = () => { setHidden(false); clearTimeout(timer); if (hideAfterSec) timer = window.setTimeout(() => setHidden(true), hideAfterSec * 1000); };
    wake();
    const unwatch = watchPad({ pad: index, deadzone }, p => { setPad(p ?? EMPTY_PAD); if (p) wake(); });
    return () => { clearTimeout(timer); unwatch(); };
  }, [ready, index, deadzone, hideAfterSec]);

  if (revoked) return <p style={{ margin: 0, padding: 16, font: "600 18px 'Inter', sans-serif", color: '#fff', background: '#1b1b22' }}>Este link não vale mais. Copie o novo no Kash Studio.</p>;
  if (!config) return null;
  const { width, height } = controllerCanvas(config);
  return <div style={{ width: '100vw', maxWidth: `calc(100vh * ${width / height})`, opacity: hidden ? 0 : 1, transition: 'opacity .5s' }}><ControllerView config={config} pad={pad} /></div>;
}
