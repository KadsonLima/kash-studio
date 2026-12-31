import { expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_KEYBOARD, KEYBOARD_LAYOUTS, KeyboardConfigSchema, PHOTO_LOOKS, keyboardMargin } from '@kash/contracts';
import { KeyboardView } from '../src/keyboard/KeyboardView.tsx';
import { NO_ASSET } from '../src/lib/pieces.ts';
import { assignFiles, crop, faceOf, keyWidth, vividColor, withoutKey, withoutPhotos } from '../src/keyboard/keyPictures.ts';

const f = (...names: string[]) => names.map(name => ({ name }));
const got = (m: Map<string, { name: string }>) => Object.fromEntries([...m].map(([k, v]) => [k, v.name]));
const wasd = KEYBOARD_LAYOUTS.wasd.keys.map(k => k[0]);

it('fills the key without distortion and never shows outside the picture', () => {
  for (const img of [{ width: 1920, height: 1080 }, { width: 300, height: 900 }, { width: 10, height: 10 }]) for (const w of [1, 1.5, 5]) for (const zoom of [1, 2.5]) for (const at of [0, 0.5, 1]) {
    const face = faceOf(w), [x, y, sw, sh] = crop(img, face, { zoom, x: at, y: at });
    expect(sw / sh).toBeCloseTo(face[0] / face[1], 5);
    expect(Math.min(x, y)).toBeGreaterThanOrEqual(-1e-6);
    expect(x + sw).toBeLessThanOrEqual(img.width + 1e-6); expect(y + sh).toBeLessThanOrEqual(img.height + 1e-6);
  }
});

it('one picture goes to the key that was clicked, whatever its name', () => { expect(got(assignFiles(f('d.png'), wasd, new Set(['W']), 'W'))).toEqual({ W: 'd.png' }); });
it('several pictures go by name first, then to the free keys', () => {
  expect(got(assignFiles(f('ahri.jpg', 'S.png', 'zed.jpg'), wasd, new Set()))).toEqual({ S: 'S.png', W: 'ahri.jpg', A: 'zed.jpg' });
  expect(got(assignFiles(f('1a.jpg', '2b.jpg', '3c.jpg'), wasd, new Set(['A'])))).toEqual({ W: '1a.jpg', S: '2b.jpg', D: '3c.jpg' });
  expect(got(assignFiles(f('x.jpg', 'y.jpg'), wasd, new Set(['S']), 'S'))).toEqual({ S: 'x.jpg', D: 'y.jpg' });  // dropped on a key: starts there
  expect(assignFiles(f('x.jpg', 'y.jpg'), wasd, new Set(wasd)).size).toBe(0);
});

it('finds the light colour of a picture', () => {
  expect(vividColor([20, 20, 20, 255, 120, 0, 0, 255, 200, 200, 200, 255])).toBe('#FF0000');
  expect(vividColor([90, 90, 90, 255, 255, 0, 0, 0])).toBeNull();  // grey, or invisible
});

const photo = (...ids: string[]) => ({ look: PHOTO_LOOKS.glow.look, keys: Object.fromEntries(ids.map(id => [id, { color: '#FF0000' }])) });
const config = (parts: object, photos: object | null) => KeyboardConfigSchema.parse({ ...DEFAULT_KEYBOARD, skin: 'upload', art: { asset: NO_ASSET, sheet: [9, 9], parts }, photos });
const at = [0, 0, 1, 1];
it('takes one key out, and the art with the last one', () => {
  const c = config({ W: at, 'W-on': at, S: at }, photo('W', 'S')), one = withoutKey(c, 'W');
  expect(Object.keys(one.art!.parts)).toEqual(['S']); expect(Object.keys(one.photos!.keys)).toEqual(['S']);
  expect(withoutKey({ ...c, ...one }, 'S')).toEqual({ skin: 'drawn', art: null, photos: null });
  expect(withoutPhotos(c, ['W']).art!.parts).toHaveProperty('W');  // art from an image editor took its place
});
it('lights only the pressed picture, with its own colour, and gives the light room', () => {
  const c = config({ W: at, S: at }, photo('W', 'S')), html = renderToStaticMarkup(createElement(KeyboardView, { config: c, down: new Set(['W']) }));
  expect([...html.matchAll(/data-photo="true" style="[^"]*brightness\(([\d.]+)\)/g)].map(m => m[1])).toEqual(['1.2', '0.4']);
  expect(html.match(/drop-shadow\(0 0 11px #FF0000\)/g)).toHaveLength(2);
  expect(keyboardMargin(c)).toBe(40);
  expect(keyboardMargin({ ...c, photos: { ...c.photos!, look: { ...c.photos!.look, glow: 0 } } })).toBe(0);
  expect(keyboardMargin({ ...c, skin: 'drawn' })).toBe(0);
});
it('accepts the ready looks, and refuses anything that is not a colour or a number in range', () => {
  const ok = (look: object, keys: object = {}) => KeyboardConfigSchema.safeParse({ ...DEFAULT_KEYBOARD, photos: { look: { ...PHOTO_LOOKS.glow.look, ...look }, keys } }).success;
  for (const p of Object.values(PHOTO_LOOKS)) expect(ok(p.look)).toBe(true);
  expect([ok({ back: 'url(x)' }), ok({ glow: 2 }), ok({ css: 'x' }), ok({}, { P: { color: '#FF0000' } }), ok({}, { W: { color: 'red;x' } })]).toEqual(Array(5).fill(false));
});
it('knows the space bar changes size between layouts', () => { expect([keyWidth('action', 'SPACE'), keyWidth('full', 'SPACE'), keyWidth('wasd', 'SPACE'), keyWidth('wasd', 'W')]).toEqual([4, 5, 5, 1]); });

it('letters: old settings still work, each key keeps its own place, and nothing out of range gets in', () => {
  const { letterFont: _f, letterCut: _c, ...old } = PHOTO_LOOKS.glow.look, read = (look: object, letter?: object) => KeyboardConfigSchema.safeParse({ ...DEFAULT_KEYBOARD, photos: { look, keys: { W: { color: '#FF0000', ...(letter && { letter }) } } } });
  expect(read(old).data?.photos?.look).toEqual(PHOTO_LOOKS.glow.look);
  const at = { x: 0.2, y: 0.7, size: 0.5, angle: -12 };
  expect(read(old, at).data?.photos?.keys.W?.letter).toEqual(at);
  for (const bad of [{ x: 1.2 }, { size: 9 }, { angle: 200 }, { css: 'x' }]) expect(read(old, { ...at, ...bad }).success).toBe(false);
  expect(read({ ...old, letterFont: 'Comic Sans' }).success).toBe(false);
});

it('draws a moved letter where it was put, and in slices when cut', () => {
  const draw = (letter: object | undefined, cut: number) => renderToStaticMarkup(createElement(KeyboardView, { down: new Set<string>(), config: { ...DEFAULT_KEYBOARD, skin: 'upload', art: { asset: '00000000-0000-4000-8000-000000000000', sheet: [240, 240], parts: { W: [0, 0, 240, 240] } }, photos: { look: { ...PHOTO_LOOKS.neon.look, letterCut: cut }, keys: { W: { color: '#FF0000', ...(letter && { letter }) } } } } as never }));
  expect(draw(undefined, 0)).toContain('translate(150 50) rotate(0)');
  const moved = draw({ x: 0.25, y: 0.75, size: 0.5, angle: -12 }, 0);
  expect(moved).toContain('translate(129 71) rotate(-12)');
  expect(moved.match(/>W</g)).toHaveLength(1);
  expect(draw(undefined, 1).match(/>W</g)).toHaveLength(6);
});
