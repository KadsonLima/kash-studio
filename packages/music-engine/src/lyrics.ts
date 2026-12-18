// Ported from the legacy widget (limparTitulo, lerLrc, escolherLetra).

// "Artista ft. X - Música (Official Video) | Canal" → "Artista Música"
export const cleanTitle = (t: string) =>
  t.split('|')[0].replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s(ft|feat)\.?\s[^-]*/gi, ' ').replace(/\s-\s/, ' ').replace(/\s+/g, ' ').trim();

export const parseLrc = (txt: string): [number, string][] =>
  txt.split('\n').map(l => l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)/)).filter(Boolean)
    .map(m => [Number(m![1]) * 60 + Number(m![2]), m![3]] as [number, string]);

// only lyric videos: music videos and live shows usually drift off the album timing
export const wantsLyrics = (title: string) => /lyric|letra/i.test(title);

export interface LrcResult { trackName: string; duration: number; syncedLyrics: string | null }

// One entry's duration can lie (album lyrics registered with the music-video length), so trust the
// median duration of the entries with the same name.
// shortcut: a video whose intro/outro differs from the album gets no lyrics, so lines never drift
export function pickLyrics(results: LrcResult[], duration: number): string | null {
  const synced = results.filter(x => x.syncedLyrics);
  if (!synced.length) return null;
  const name = (x: LrcResult) => x.trackName.toLowerCase().replace(/\(.*?\)/g, '').trim();
  const same = synced.filter(x => name(x) === name(synced[0]));
  const real = same.map(x => x.duration).sort((a, b) => a - b)[same.length >> 1];
  if (Math.abs(real - duration) > 8) return null;
  return same.find(x => Math.abs(x.duration - real) < 3)!.syncedLyrics;
}
