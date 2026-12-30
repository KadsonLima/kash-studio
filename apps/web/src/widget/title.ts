const NOISE = new Set(['official', 'oficial', 'video', 'vídeo', 'videoclipe', 'clipe', 'clip', 'audio', 'áudio', 'lyric', 'lyrics', 'letra', 'legendado', 'visualizer', 'remaster', 'remastered', '4k', 'hd', 'hq', 'mv']);

/** drops what YouTube uploaders add, like "(Official Video) [4K]", and keeps what names the song, like "(Remix)" */
export function tidyTitle(title: string): string {
  const out = title.replace(/\s*[([]([^()[\]]*)[)\]]/g, (all, inside: string) => (inside.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => NOISE.has(w)) ? '' : all)).trim();
  return out || title;
}

/** "Artist - Song" → both parts; no artist when the title does not say it */
export function splitTitle(title: string): { artist: string; song: string } {
  const t = tidyTitle(title), at = t.indexOf(' - ');
  const artist = at > 0 ? t.slice(0, at).trim() : '', song = at > 0 ? t.slice(at + 3).trim() : '';
  return artist && song ? { artist, song } : { artist: '', song: t };
}
