import { expect, it } from 'vitest';
import { splitTitle, tidyTitle } from '../src/widget/title.ts';

it('cleans what uploaders add and keeps what names the song', () => {
  expect(tidyTitle('Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)')).toBe('Rick Astley - Never Gonna Give You Up');
  expect(tidyTitle('Alok - Hear Me Now [Clipe Oficial]')).toBe('Alok - Hear Me Now');
  expect(tidyTitle('Música (Remix) (Ao Vivo)')).toBe('Música (Remix) (Ao Vivo)');
  expect(tidyTitle('(Official Video)')).toBe('(Official Video)');
});

it('splits artist and song only when both are there', () => {
  expect(splitTitle('Queen - Bohemian Rhapsody (Official Video)')).toEqual({ artist: 'Queen', song: 'Bohemian Rhapsody' });
  expect(splitTitle('Evidências')).toEqual({ artist: '', song: 'Evidências' });
  expect(splitTitle('Jay-Z')).toEqual({ artist: '', song: 'Jay-Z' });
});
