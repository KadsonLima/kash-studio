import { DJ_LINES, type DjVoice } from '@kash/contracts';

// one recording per line (see DJ_LINES), in a folder per voice
const files = import.meta.glob<string>('../assets/dj/*/*.webm', { eager: true, query: '?url', import: 'default' });
export type Recordings = ReadonlyMap<string, string>;
const byVoice = new Map<string, Map<string, string>>();
for (const [path, url] of Object.entries(files)) {
  const [voice, file] = path.split('/').slice(-2);
  byVoice.set(voice, (byVoice.get(voice) ?? new Map()).set(file.replace('.webm', ''), url));
}

/** the recording of this line, or another one for the same moment when it was not recorded; null = stay silent */
export function djLine(line: string, voice: DjVoice, all: ReadonlyMap<string, Recordings> = byVoice): string | null {
  const have = all.get(voice), same = Object.values(DJ_LINES).find(l => (l as readonly string[]).includes(line)) ?? [];
  return have?.get(line) ?? same.map(l => have?.get(l)).find(Boolean) ?? null;
}
