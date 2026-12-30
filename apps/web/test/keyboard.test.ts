import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_KEYBOARD, KEYBOARD_LAYOUTS, KeyboardConfigSchema, keyboardCanvas, type KeyboardArt } from '@kash/contracts';
import { KeyboardView } from '../src/keyboard/KeyboardView.tsx';
import { keyPartOf } from '../src/keyboard/keyArt.ts';
import { keyId } from '../src/keyboard/keys.ts';

const lua = readFileSync(new URL('../public/kash-teclas.lua', import.meta.url), 'utf8');

it('the OBS script reads every key the widget can show, and nothing else', () => {
  const list = lua.slice(lua.indexOf('local KEYS = {'), lua.indexOf('local NAMES'));
  const inScript = [...list.matchAll(/(?:\["(\w+)"\]|\b([A-Z]\w*)) = 0x/g)].map(m => m[1] ?? m[2]).sort();
  expect(inScript).toEqual([...new Set([...Object.values(KEYBOARD_LAYOUTS).flatMap(l => l.keys.map(k => k[0])), 'MOUSE1', 'MOUSE2'])].sort());
});

it('keys do not overlap or leave the picture', () => {
  for (const l of Object.values(KEYBOARD_LAYOUTS)) l.keys.forEach(([id, x, y, w = 1], i) => {
    expect(x + w <= l.width && y + 1 <= l.height, id).toBe(true);
    for (const [other, x2, y2, w2 = 1] of l.keys.slice(0, i)) expect(y !== y2 || x >= x2 + w2 || x2 >= x + w, `${id} ${other}`).toBe(true);
  });
});

it('lights only the pressed keys', () => {
  const html = renderToStaticMarkup(createElement(KeyboardView, { config: { ...DEFAULT_KEYBOARD, mouse: true }, down: new Set(['W', 'MOUSE1', 'P']) }));
  expect([...html.matchAll(/data-key="(\w+)" data-on/g)].map(m => m[1])).toEqual(['W', 'MOUSE1']);
  expect(keyboardCanvas(DEFAULT_KEYBOARD)).toEqual({ width: 300, height: 200 });
});

it('translates browser key codes', () => {
  expect(['KeyW', 'Digit3', 'ShiftRight', 'Space', 'ArrowUp', 'Digit9', 'F5', 'constructor'].map(keyId)).toEqual(['W', '3', 'SHIFT', 'SPACE', 'UP', null, null, null]);
});

it('recognises key pictures by file name', () => {
  expect(['tecla.png', 'Tecla Apertada.png', 'W.png', 'espaço-apertado (2).png', '3.png', 'seta-cima.png', 'Shift_apertado.png'].map(keyPartOf)).toEqual(['KEY', 'KEY-on', 'W', 'SPACE-on', '3', 'UP', 'SHIFT-on']);
  expect(['foto.png', 'p.png', 'key.png', 'constructor.png', '9.png', ''].map(keyPartOf)).toEqual(Array(6).fill(null));
});

it('uses the picture of the key, then the shared one, then our drawing', () => {
  const draw = (parts: KeyboardArt['parts'], down: string[] = [], layout: 'wasd' | 'action' = 'wasd') => renderToStaticMarkup(createElement(KeyboardView, { config: { ...DEFAULT_KEYBOARD, layout, skin: 'upload', art: { asset: '7b0c1c0e-8f2b-4b7e-9d53-0a1f6c1f2a11', sheet: [2048, 600], parts } }, down: new Set(down) }));
  const both = draw({ KEY: [0, 0, 240, 240], W: [300, 0, 240, 240] });
  expect(both.match(/viewBox="0 0 240 240"/g)).toHaveLength(3);
  expect(both.match(/viewBox="300 0 240 240"/g)).toHaveLength(1);
  expect([...both.matchAll(/<text[^>]*>(\w)</g)].map(m => m[1])).toEqual(['A', 'S', 'D']);  // W brings its own letter
  expect(draw({ W: [300, 0, 240, 240] }).match(/<rect/g)).toHaveLength(3);
  expect(draw({ KEY: [0, 0, 240, 240] }, ['A'])).toMatch(/brightness[^>]*translate\(50 150\) scale\(.94\) translate\(-50 -150\)/);  // shrinks around its own centre
  const on = draw({ KEY: [0, 0, 240, 240], 'KEY-on': [600, 0, 240, 240] }, ['A']);
  expect(on.match(/viewBox="600 0 240 240"/g)).toHaveLength(1);
  expect(on).not.toContain('brightness');
  expect(draw({ KEY: [0, 0, 240, 240] }, [], 'action')).toContain('width="321"');  // the space bar's stretched middle
});

it('accepts only complete key art, and looks saved before it existed', () => {
  const { skin: _, art: __, ...older } = DEFAULT_KEYBOARD, ok = (p: object) => KeyboardConfigSchema.safeParse({ ...DEFAULT_KEYBOARD, ...p }).success;
  expect(KeyboardConfigSchema.parse(older)).toEqual(DEFAULT_KEYBOARD);
  const art = { asset: '7b0c1c0e-8f2b-4b7e-9d53-0a1f6c1f2a11', sheet: [2048, 600], parts: { KEY: [0, 0, 9, 9] } };
  expect(ok({ skin: 'upload', art })).toBe(true);
  for (const bad of [null, { ...art, parts: {} }, { ...art, parts: { P: [0, 0, 9, 9] } }, { ...art, asset: 'x' }]) expect(ok({ skin: 'upload', art: bad })).toBe(false);
});
