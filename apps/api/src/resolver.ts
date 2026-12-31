import { SearchFailed, SearchUnavailable, cleanTitle, pickLyrics, type Resolver, type VideoInfo, type LrcResult } from '@kash/music-engine';

// Every host here is fixed; user text only ever goes into encoded query values (no SSRF surface).
const YT = 'https://www.googleapis.com/youtube/v3';
const ID = /^[\w-]{11}$/;

export const apiUsage = { youtubeUnits: 0, oembed: 0, spotify: 0, lyrics: 0, failures: 0 };

async function getJson(url: string): Promise<{ status: number; data: any }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'KashStudio/0.1' } });
    return { status: r.status, data: r.ok ? await r.json() : null };
  } catch {
    apiUsage.failures++;
    return { status: 0, data: null };
  } finally { clearTimeout(t); }
}

// ISO-8601 duration (PT1H2M3S) → seconds
export const isoSeconds = (d: string) => {
  const m = d.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? (+(m[1] ?? 0)) * 86400 + (+(m[2] ?? 0)) * 3600 + (+(m[3] ?? 0)) * 60 + (+(m[4] ?? 0)) : undefined;
};

// a name search costs 100 of the 10,000 daily units, so repeated requests reuse the answer
const SEARCH_TTL_MS = 7 * 864e5, EMPTY_TTL_MS = 3600e3, SEARCH_CACHE = 1000;

// similar songs come from the mix YouTube makes for each video. It also puts the same few songs in everybody's mix:
// whatever is in two or more of the mixes of these unrelated songs is one of those
const MIX_REFERENCES = ['kJQP7kiw5Fk', '9bZkp7q19f0', 'JGwWNGJdvx8', '60ItHLz5WEA'];
const MIX_TTL_MS = 864e5, MIX_CACHE = 300;

export function createResolver(apiKey: string): Resolver {
  const found = new Map<string, { videoId: string | null; until: number }>();
  const key = encodeURIComponent(apiKey);
  const mixes = new Map<string, { ids: string[]; until: number }>();
  const cached = async (id: string, load: () => Promise<string[]>) => {
    const hit = mixes.get(id);
    if (hit && hit.until > Date.now()) return hit.ids;
    const ids = await load();
    mixes.delete(id);
    if (ids.length) mixes.set(id, { ids, until: Date.now() + MIX_TTL_MS });
    if (mixes.size > MIX_CACHE) mixes.delete(mixes.keys().next().value!);
    return ids;
  };
  const channels = new Map<string, string>();  // who published each video: often the only place the artist is named
  const remember = (id: string, name: unknown) => {
    if (typeof name !== 'string') return;
    channels.set(id, name.slice(0, 100));
    if (channels.size > 2000) channels.delete(channels.keys().next().value!);
  };
  return {
    async search(q) {
      if (!apiKey) throw new SearchUnavailable();
      const name = q.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200), hit = found.get(name);
      if (hit && hit.until > Date.now()) return hit.videoId ? { videoId: hit.videoId } : null;
      apiUsage.youtubeUnits += 100;
      const { status, data } = await getJson(`${YT}/search?part=id&type=video&videoEmbeddable=true&maxResults=1&q=${encodeURIComponent(q.slice(0, 200))}&key=${key}`);
      const id = data?.items?.[0]?.id?.videoId;
      if (!data) { if (status) apiUsage.failures++; throw new SearchFailed(`youtube search ${status}`); }  // status 0 is already counted
      const videoId = typeof id === 'string' && ID.test(id) ? id : null;
      found.delete(name);
      found.set(name, { videoId, until: Date.now() + (videoId ? SEARCH_TTL_MS : EMPTY_TTL_MS) });
      if (found.size > SEARCH_CACHE) found.delete(found.keys().next().value!);
      return videoId ? { videoId } : null;
    },

    async videos(ids) {
      const out = new Map<string, VideoInfo | null>();
      const valid = ids.filter(id => ID.test(id));
      if (apiKey) {
        for (let i = 0; i < valid.length; i += 50) {
          const chunk = valid.slice(i, i + 50);
          apiUsage.youtubeUnits += 1;
          const { data } = await getJson(`${YT}/videos?part=snippet,contentDetails,status&id=${chunk.join(',')}&key=${key}`);
          if (!data) continue;  // API down: leave unknown, the player decides
          for (const id of chunk) out.set(id, null);  // ids not returned are deleted/private
          for (const v of data.items ?? []) {
            const ok = v.status?.embeddable !== false && v.status?.privacyStatus !== 'private';
            const durationSec = isoSeconds(v.contentDetails?.duration ?? '');
            // live and scheduled streams have no length (P0D)
            const live = ['live', 'upcoming'].includes(v.snippet?.liveBroadcastContent) || durationSec === 0;
            remember(v.id, v.snippet?.channelTitle);
            out.set(v.id, ok ? { title: String(v.snippet?.title ?? '').slice(0, 300), durationSec, ...(live && { live }) } : null);
          }
        }
        return out;
      }
      // no key: oEmbed (rule from the Dragão widget: 401/404/410 = cannot play, other failures = unknown)
      await Promise.all(valid.map(async id => {
        apiUsage.oembed++;
        const { status, data } = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`);
        if (data?.title) { remember(id, data.author_name); out.set(id, { title: String(data.title).slice(0, 300) }); }
        else if ([401, 403, 404, 410].includes(status)) out.set(id, null);
      }));
      return out;
    },

    async spotifyTitle(trackId) {
      if (!/^\w{22}$/.test(trackId)) return null;
      apiUsage.spotify++;
      const { data } = await getJson(`https://open.spotify.com/oembed?url=${encodeURIComponent('https://open.spotify.com/track/' + trackId)}`);
      return typeof data?.title === 'string' ? data.title.slice(0, 200) : null;  // oEmbed gives the track name only
    },

    async playlist(listId, max) {
      if (!apiKey) throw new SearchUnavailable();
      if (!/^[\w-]{10,64}$/.test(listId)) return [];
      const ids: string[] = [];
      let page = '';
      while (ids.length < max) {
        apiUsage.youtubeUnits += 1;
        const { data } = await getJson(`${YT}/playlistItems?part=contentDetails&maxResults=50&playlistId=${listId}&key=${key}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
        if (!data) break;
        for (const it of data.items ?? []) if (ID.test(it.contentDetails?.videoId ?? '')) ids.push(it.contentDetails.videoId);
        if (!data.nextPageToken) break;
        page = data.nextPageToken;
      }
      return ids.slice(0, max);
    },

    async related(videoId, title) {
      if (!apiKey) throw new SearchUnavailable();
      if (!ID.test(videoId)) return [];
      const mix = (id: string) => cached(id, () => this.playlist(`RD${id}`, 50));
      const [own, ...others] = await Promise.all([mix(videoId), ...MIX_REFERENCES.map(mix)]);
      let ids = own.filter(id => others.filter(o => o.includes(id)).length < 2);
      // small videos have no mix: other songs with that name or artist
      const q = cleanTitle(title);
      if (!ids.length && q) ids = await cached(`q:${videoId}`, async () => {
        apiUsage.youtubeUnits += 100;
        const { data } = await getJson(`${YT}/search?part=id&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=25&q=${encodeURIComponent(q.slice(0, 200))}&key=${key}`);
        return (data?.items ?? []).map((i: any) => i.id?.videoId).filter((id: unknown) => typeof id === 'string' && ID.test(id));
      });
      ids = [...new Set(ids)].filter(id => id !== videoId);
      const info = await this.videos(ids);
      return ids.filter(id => info.get(id) !== null).map(id => ({ videoId: id, title: '', ...info.get(id) }));
    },

    async lyrics(title, duration, videoId) {
      if (!channels.has(videoId)) await this.videos([videoId]);
      const channel = channels.get(videoId) ?? '', song = cleanTitle(title);
      // "LuisFonsiVEVO", "Djavan - Topic" → the artist's name
      const artist = channel.replace(/VEVO$| - Topic$/i, '').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');
      for (const q of new Set([song, `${artist} ${song}`.trim()])) {
        apiUsage.lyrics++;
        const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
        let { status, data } = await getJson(url);
        if (status === 0 || status >= 500) ({ data } = await getJson(url));  // slow now and then: one more try
        const lines = Array.isArray(data) ? pickLyrics(data as LrcResult[], duration, title, channel) : null;
        if (lines) return lines.slice(0, 400).map(([t, l]) => [t, l.slice(0, 200)] as [number, string]);
      }
      return null;
    },
  };
}
