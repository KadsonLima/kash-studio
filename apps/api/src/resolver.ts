import { SearchUnavailable, cleanTitle, parseLrc, pickLyrics, type Resolver, type VideoInfo, type LrcResult } from '@kash/music-engine';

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

export function createResolver(apiKey: string): Resolver {
  const key = encodeURIComponent(apiKey);
  return {
    async search(q) {
      if (!apiKey) throw new SearchUnavailable();
      apiUsage.youtubeUnits += 100;
      const { data } = await getJson(`${YT}/search?part=id&type=video&videoEmbeddable=true&maxResults=1&q=${encodeURIComponent(q.slice(0, 200))}&key=${key}`);
      const id = data?.items?.[0]?.id?.videoId;
      return typeof id === 'string' && ID.test(id) ? { videoId: id } : null;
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
            out.set(v.id, ok ? { title: String(v.snippet?.title ?? '').slice(0, 300), durationSec: isoSeconds(v.contentDetails?.duration ?? '') } : null);
          }
        }
        return out;
      }
      // no key: oEmbed (rule from the Dragão widget: 401/404/410 = cannot play, other failures = unknown)
      await Promise.all(valid.map(async id => {
        apiUsage.oembed++;
        const { status, data } = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`);
        if (data?.title) out.set(id, { title: String(data.title).slice(0, 300) });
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

    async lyrics(title, duration) {
      apiUsage.lyrics++;
      const { data } = await getJson(`https://lrclib.net/api/search?q=${encodeURIComponent(cleanTitle(title))}`);
      if (!Array.isArray(data)) return null;
      const lrc = pickLyrics(data as LrcResult[], duration);
      return lrc ? parseLrc(lrc).slice(0, 400).map(([t, l]) => [t, l.slice(0, 200)] as [number, string]) : null;
    },
  };
}
