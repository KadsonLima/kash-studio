import { expect, it } from 'vitest';
import { linkName, linksIn } from '../src/lib/pictureLink.ts';

it('finds one or several links in what was pasted', () => {
  expect(linksIn(' https://a.com/x.png ')).toEqual(['https://a.com/x.png']);
  expect(linksIn('https://a.com/x.png\nhttp://b.com/y.jpg?u=https://c.com\r\ntexto javascript:alert(1)')).toEqual(['https://a.com/x.png', 'https://b.com/y.jpg?u=https://c.com']);
});
it('names the picture after the address, so W.png goes to the W key', () => {
  expect([linkName('https://a.com/b/W.png?w=3'), linkName('https://a.com/ahri%20on.png'), linkName('https://a.com/'), linkName('https://a.com/%E0%A4%A')]).toEqual(['W.png', 'ahri on.png', 'imagem', 'imagem']);
});
