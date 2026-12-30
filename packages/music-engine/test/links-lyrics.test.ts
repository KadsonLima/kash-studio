// the legacy console.assert self-tests, kept verbatim as real tests
import { describe, it, expect } from 'vitest';
import { youtubeVideoId, youtubePlaylistId, spotifyTrackId, cleanTitle, parseLrc, pickLyrics, type LrcResult } from '../src/index.ts';

it('parses YouTube links', () => {
  expect(youtubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  expect(youtubeVideoId('youtu.be/dQw4w9WgXcQ?t=10')).toBe('dQw4w9WgXcQ');
  expect(youtubeVideoId('https://music.youtube.com/watch?list=x&v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  expect(youtubeVideoId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  expect(youtubeVideoId('https://exemplo.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  expect(youtubeVideoId('https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG')).toBeNull();
  expect(youtubePlaylistId('https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG')).toBe('PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG');
  expect(youtubePlaylistId('https://exemplo.com/?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG')).toBeNull();
});

it('parses Spotify links', () => {
  expect(spotifyTrackId('https://open.spotify.com/intl-pt/track/2Fxmhks0bxGSBdJ92vM42m?si=abc')).toBe('2Fxmhks0bxGSBdJ92vM42m');
  expect(spotifyTrackId('spotify:track:2Fxmhks0bxGSBdJ92vM42m')).toBe('2Fxmhks0bxGSBdJ92vM42m');
  expect(spotifyTrackId('https://open.spotify.com/album/2Fxmhks0bxGSBdJ92vM42m')).toBeNull();
});

it('cleans titles and parses LRC', () => {
  expect(cleanTitle('Anitta ft. Cardi B - Envolver (Official Video) | Warner')).toBe('Anitta Envolver');
  expect(cleanTitle('Queen - Bohemian Rhapsody [Remastered]')).toBe('Queen Bohemian Rhapsody');
  expect(parseLrc('[00:12.50] Oi\n[01:02.00]\nlixo')).toEqual([[12.5, 'Oi'], [62, '']]);
});

it('reads repeated times, word times and other decimal marks', () => {
  expect(parseLrc('[00:50.00][00:10:25] <00:10.30>Refrão <00:11.00>bom\n[ar:x]')).toEqual([[10.25, 'Refrão bom'], [50, 'Refrão bom']]);
});

describe('pickLyrics', () => {
  const lrc = (start: number, lines = ['um dia', 'dois dias', 'tres dias', 'quatro dias', 'cinco dias']) => lines.map((l, i) => `[00:${String(start + i * 4).padStart(2, '0')}.00] ${l}`).join('\n');
  const r = (duration: number, start: number, over: Partial<LrcResult> = {}) => ({ artistName: 'Banda Boa', trackName: 'Minha Canção', duration, syncedLyrics: lrc(start), ...over });
  const pick = (list: LrcResult[], d: number, title = 'Banda Boa - Minha Canção (Clipe Oficial)', ch = 'BandaBoaVEVO') => pickLyrics(list, d, title, ch)?.[0][0] ?? null;

  it('works for any title, not only lyric videos', () => expect(pick([r(200, 10)], 201)).toBe(10));
  it('uses the timing of the clip, not the one of the album', () => expect(pick([r(200, 10), r(200, 10), r(200, 10), r(230, 25), r(230, 10)], 230)).toBe(25));
  it('shows nothing when the clip length only has copies of the album timing', () => expect(pick([r(200, 10), r(201, 10), r(200, 10), r(270, 10)], 270)).toBeNull());
  it('ignores other artists, other songs and other takes', () => {
    expect(pick([r(200, 10, { artistName: 'Outra Pessoa' })], 200)).toBeNull();
    expect(pick([r(200, 10, { trackName: 'Diferente Demais' })], 200)).toBeNull();
    expect(pick([r(200, 10, { trackName: 'Minha Canção (Ao Vivo)' })], 200)).toBeNull();
  });
  it('finds the artist in the channel name', () => {
    expect(pick([r(200, 10)], 200, 'Minha Canção', 'BandaBoaVEVO')).toBe(10);
    expect(pick([r(200, 10)], 200, 'Minha Canção', 'Canal de Clipes')).toBeNull();
  });
  it('drops lyrics that go on after the video ends', () => expect(pick([r(20, 10)], 20)).toBeNull());
});
