import type { PublicState, PublicTrack } from '@kash/contracts';

// fictional data for previews and the landing demo; never sent anywhere
export const SAMPLE_TRACKS: PublicTrack[] = [
  { key: 's1', videoId: 'kJQP7kiw5Fk', title: 'Luis Fonsi - Despacito ft. Daddy Yankee', requester: { login: 'lunafps', name: 'LunaFPS' }, source: 'chat' },
  { key: 's2', videoId: 'fJ9rUzIMcZQ', title: 'Queen - Bohemian Rhapsody (Official Video)', requester: { login: 'tiagocraft', name: 'TiagoCraft' }, source: 'chat' },
  { key: 's3', videoId: 'hTWKbfoikeg', title: 'Nirvana - Smells Like Teen Spirit', requester: { login: 'mel_rush', name: 'mel_rush' }, source: 'chat' },
  { key: 's4', videoId: 'OPf0YbXqDm0', title: 'Mark Ronson - Uptown Funk ft. Bruno Mars', requester: { login: 'duduzera', name: 'Duduzera' }, source: 'playlist' },
];

export function sampleState(mode: 'playing' | 'paused' | 'idle' | 'fallback' = 'playing'): PublicState {
  const cur = mode === 'idle' ? null : mode === 'fallback' ? { ...SAMPLE_TRACKS[3], requester: null, source: 'fallback' as const } : SAMPLE_TRACKS[0];
  return {
    current: cur, playId: 1, paused: mode === 'paused', volume: 50,
    queue: mode === 'idle' ? [] : SAMPLE_TRACKS.slice(1),
    requestsOpen: true, votes: { count: mode === 'playing' ? 1 : 0, needed: 3 },
    ranking: [{ name: 'LunaFPS', count: 12 }, { name: 'TiagoCraft', count: 9 }, { name: 'mel_rush', count: 4 }],
    lyrics: [[0, 'Ay, fonsi, DY'], [4, 'Oh, oh no, oh no'], [60, '']], lyricsStatus: 'found', lyricsOffset: 0,
    commandNames: { request: '!musica', skip: '!pular', remove: '!remover', votesNeeded: 3 },
    playerConnected: true,
    pauseWhenHidden: false,
  };
}
export const SAMPLE_PROGRESS = { position: 74, duration: 229 };
