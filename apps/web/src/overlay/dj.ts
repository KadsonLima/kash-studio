import { DJ_LINES } from '@kash/contracts';

// one recording per line (see DJ_LINES), as they come out of the recording page
const files = import.meta.glob<string>('../assets/dj/*.webm', { eager: true, query: '?url', import: 'default' });
const urls = new Map(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace('.webm', ''), url]));
export const djRecorded = urls.size > 0;

/** the recording of this line, or another one for the same moment when it was not recorded; null = stay silent */
export function djLine(line: string, have: ReadonlyMap<string, string> = urls): string | null {
  const same = Object.values(DJ_LINES).find(l => (l as readonly string[]).includes(line)) ?? [];
  return have.get(line) ?? same.map(l => have.get(l)).find(Boolean) ?? null;
}
