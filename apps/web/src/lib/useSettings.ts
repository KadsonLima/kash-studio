import { useEffect, useState } from 'react';
import type { MusicSettings } from '@kash/contracts';
import { api } from './api.ts';
import { useAction } from '../shell/ui.tsx';
import { settingsPatch } from './settingsPatch.ts';

/** local draft of the channel settings with explicit save (the server validates and rejects conflicts) */
export function useSettings() {
  const [saved, setSaved] = useState<MusicSettings | null>(null);
  const [draft, setDraft] = useState<MusicSettings | null>(null);
  const { run, busy } = useAction();
  useEffect(() => { void api<MusicSettings>('/api/music/settings').then(s => { setSaved(s); setDraft(structuredClone(s)); }); }, []);
  const update = (fn: (s: MusicSettings) => void) => setDraft(d => { if (!d) return d; const n = structuredClone(d); fn(n); return n; });
  const save = () => draft && saved && run('save', async () => { const s = await api<MusicSettings>('/api/music/settings', { method: 'PATCH', body: settingsPatch(saved, draft) }); setSaved(s); setDraft(structuredClone(s)); }, 'Configurações salvas');
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(saved);
  return { draft, update, save, dirty, saving: busy === 'save', reset: () => saved && setDraft(structuredClone(saved)) };
}
