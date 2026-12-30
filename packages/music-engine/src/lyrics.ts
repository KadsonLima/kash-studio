// "Artista ft. X - Música (Official Video) | Canal" → "Artista Música"
export const cleanTitle = (t: string) =>
  t.split('|')[0].replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s(ft|feat)\.?\s[^-]*/gi, ' ').replace(/\s[-–—]\s/, ' ').replace(/\s+/g, ' ').trim();

// a line may carry several times ("[00:10.00][01:20.00] refrão") and word times ("<00:10.50>")
export const parseLrc = (txt: string): [number, string][] =>
  txt.split('\n').flatMap(l => {
    const m = l.trim().match(/^((?:\[\d+:\d+(?:[.:]\d+)?\]\s*)+)(.*)/);
    if (!m) return [];
    const text = m[2].replace(/<\d+:\d+(?:\.\d+)?>/g, '').replace(/\s+/g, ' ').trim();
    return [...m[1].matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)].map(t => [Number(t[1]) * 60 + Number(`${t[2]}.${t[3] ?? 0}`), text] as [number, string]);
  }).sort((a, b) => a[0] - b[0]);

export interface LrcResult { artistName?: string; trackName: string; duration: number; syncedLyrics: string | null }

const words = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const FILLER = new Set(['the', 'and', 'de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'of', 'in', 'to', 'ft', 'feat', 'official', 'oficial', 'video', 'music', 'audio', 'clipe', 'lyrics', 'lyric', 'letra', 'hd', '4k',
  'remastered', 'remaster', 'version', 'versao', 'topic', 'vevo', 'mc', 'dj']);
// another recording of the same song: its times do not fit unless the video is that recording too
const OTHER_TAKE = new Set(['live', 'vivo', 'acoustic', 'acustico', 'acustica', 'remix', 'cover', 'karaoke', 'instrumental', 'slowed', 'sped', 'nightcore', 'reverb', 'demo', 'extended', 'paused']);

/** same artist and song as the video, judged by its title and channel */
function matches(r: LrcResult, title: string, channel: string) {
  const inTitle = new Set(words(title)), known = new Set([...inTitle, ...words(channel)]), channelJoined = words(channel).join('');
  const track = words(r.trackName), artist = words(r.artistName ?? '').filter(w => !FILLER.has(w));
  if ([...track, ...artist].some(w => OTHER_TAKE.has(w) && !inTitle.has(w))) return false;
  const main = track.filter(w => !FILLER.has(w)), song = main.length ? main : track;
  if (!song.length || song.filter(w => inTitle.has(w)).length < song.length * 0.6) return false;
  if (!artist.length) return true;
  // the artist must add something beyond the song's own name ("Evidências" by anyone at all)
  return artist.some(w => known.has(w) && (!main.includes(w) || main.length > 1)) || (channelJoined.length > 0 && channelJoined.includes(artist.join('')));
}

interface Timed { duration: number; lines: [number, string][]; at: Map<string, number> }
/** both put the same lines at the same moments */
function sameTiming(a: Timed, b: Timed) {
  const diffs = [...a.at].filter(([t]) => b.at.has(t)).map(([t, s]) => Math.abs(s - b.at.get(t)!)).sort((x, y) => x - y);
  return diffs.length >= 3 && diffs[diffs.length >> 1] <= 1.2;
}

// Anyone can add an entry, and many put the album's lyrics under the music video's length (or the other way
// round). So the entries vote: a timing counts for the length most of its copies have. A clip whose only timing
// is a copy of the album's gets nothing: no lyrics beats lyrics out of time.
export function pickLyrics(results: LrcResult[], duration: number, title: string, channel = ''): [number, string][] | null {
  const all: Timed[] = [];
  for (const r of results) {
    if (!r.syncedLyrics || !matches(r, title, channel)) continue;
    const lines = parseLrc(r.syncedLyrics), sung = lines.filter(([, t]) => t);
    if (sung.length < 4 || sung.at(-1)![0] > duration + 2) continue;
    const at = new Map<string, number>();
    for (const [s, t] of sung) { const k = words(t).join(' '); if (k && !at.has(k)) at.set(k, s); }
    all.push({ duration: r.duration, lines, at });
  }
  const off = (t: Timed) => Math.abs(t.duration - duration);
  const far = all.filter(t => off(t) > 8);
  for (const within of [3, 5]) {
    const near = all.filter(t => off(t) <= within);
    const votes = near.map(t => ({ t, votes: near.filter(o => o === t || sameTiming(o, t)).length - far.filter(o => sameTiming(o, t)).length }));
    const best = votes.filter(v => v.votes > 0).sort((a, b) => b.votes - a.votes || off(a.t) - off(b.t))[0];
    if (best) return best.t.lines;
  }
  return null;
}
