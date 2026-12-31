import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { keyboardCanvas, type KeyboardConfig } from '@kash/contracts';
import { REVOKED_STYLE, useOverlayConfig } from '../lib/useOverlayConfig.ts';
import { KeyboardView } from './KeyboardView.tsx';
import { watchObsKeys } from './keys.ts';

/** OBS browser source: the look comes from the server, the keys come from the script inside OBS */
export default function KeyboardOverlay() {
  const { token = '' } = useParams();
  const { config, revoked } = useOverlayConfig<KeyboardConfig>('keyboard', token);
  const [down, setDown] = useState<ReadonlySet<string>>(new Set());
  const [hidden, setHidden] = useState(false);
  useEffect(() => watchObsKeys(setDown), []);

  const hideAfterSec = config?.hideAfterSec ?? 0;
  useEffect(() => {
    setHidden(false);
    if (!hideAfterSec || down.size) return;
    const timer = window.setTimeout(() => setHidden(true), hideAfterSec * 1000);
    return () => clearTimeout(timer);
  }, [down, hideAfterSec]);

  if (revoked) return <p style={REVOKED_STYLE}>Este link não vale mais. Copie o novo no Jamaica Studio.</p>;
  if (!config) return null;
  const { width, height } = keyboardCanvas(config);
  return <div style={{ width: '100vw', maxWidth: `calc(100vh * ${width / height})`, opacity: hidden ? 0 : 1, transition: 'opacity .5s' }}><KeyboardView config={config} down={down} /></div>;
}
