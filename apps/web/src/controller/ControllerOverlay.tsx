import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { controllerCanvas, type ControllerConfig } from '@kash/contracts';
import { REVOKED_STYLE, useOverlayConfig } from '../lib/useOverlayConfig.ts';
import { ControllerView } from './ControllerView.tsx';
import { EMPTY_PAD, watchPad, type PadState } from './pad.ts';

/** OBS browser source: reads the gamepad right here and only gets its look from the server. Reconnects forever. */
export default function ControllerOverlay() {
  const { token = '' } = useParams();
  const { config, revoked } = useOverlayConfig<ControllerConfig>('controller', token);
  const [pad, setPad] = useState<PadState>(EMPTY_PAD);
  const [hidden, setHidden] = useState(false);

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

  if (revoked) return <p style={REVOKED_STYLE}>Este link não vale mais. Copie o novo no Jamaica Studio.</p>;
  if (!config) return null;
  const { width, height } = controllerCanvas(config);
  return <div style={{ width: '100vw', maxWidth: `calc(100vh * ${width / height})`, opacity: hidden ? 0 : 1, transition: 'opacity .5s' }}><ControllerView config={config} pad={pad} /></div>;
}
