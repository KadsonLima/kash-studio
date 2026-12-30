// Ported from legacy/musica-overlay-dragao.html (idDoLink, spotifyDoLink, listaDoLink) — same regexes, same tests.

// youtu.be, watch?v=, shorts, embed, live, music.youtube.com and m.youtube.com
export function youtubeVideoId(txt: string): string | null {
  const m = txt.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*?&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/i);
  return m ? m[1] : null;
}

export function youtubePlaylistId(txt: string): string | null {
  if (!/youtu/i.test(txt)) return null;
  const m = txt.match(/[?&]list=([\w-]{10,})/);
  return m ? m[1] : null;
}

export function spotifyTrackId(txt: string): string | null {
  return (txt.match(/(?:open\.spotify\.com\/(?:intl-[\w-]+\/)?track\/|spotify:track:)(\w{22})/i) || [])[1] || null;
}

export const isSpotifyCollection = (txt: string) => /spotify\.com\/(?:intl-[\w-]+\/)?(?:playlist|album)\//i.test(txt);

// anything that looks like a link but isn't one we understand is rejected instead of searched.
// Only addresses count: "youtube rewind" is a song name
export const looksLikeLink = (txt: string) => /https?:\/\/|youtu\.be|youtube\.com|spotify\.(?:com|link)|spotify:\w+:/i.test(txt);

// a bare id pasted as the fallback playlist (PL..., OL..., etc.)
export const bareListId = (txt: string) => (/^[\w-]{10,64}$/.test(txt.trim()) ? txt.trim() : null);
