// the legacy console.assert self-tests, kept verbatim as real tests
import { it, expect } from 'vitest';
import { youtubeVideoId, youtubePlaylistId, spotifyTrackId, cleanTitle, parseLrc, pickLyrics } from '../src/index.ts';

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

it('picks lyrics by the median duration', () => {
  const r = (d: number, l = 'x') => ({ trackName: 'Many Men (Wish Death)', duration: d, syncedLyrics: l });
  expect(pickLyrics([r(256), r(297), r(257), r(256), r(298)], 297)).toBeNull();
  expect(pickLyrics([r(256, 'album'), r(297), r(257, 'album')], 258)).toBe('album');
});
