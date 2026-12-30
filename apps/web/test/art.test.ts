import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ControllerConfigSchema, DEFAULT_CONTROLLER, controllerCanvas, type ControllerArt } from '@kash/contracts';
import { opaqueBox, partOf, templateOf } from '../src/controller/art.ts';
import { pack, zip } from '../src/lib/pieces.ts';
import { ArtView } from '../src/controller/ArtView.tsx';
import { EMPTY_PAD } from '../src/controller/pad.ts';

it('recognises pieces by file name, also with PlayStation names and renamed copies', () => {
  expect(['base.png', 'A.png', 'Triângulo_Apertado (1).png', 'l2-apertado.PNG', 'Cima apertado.png', 'cruz.png', 'x.png'].map(partOf)).toEqual(['base', 'a', 'y-apertado', 'lt-apertado', 'cima-apertado', 'a', 'x']);
  expect(['base-apertado.png', 'foto.png', 'constructor.png', ''].map(partOf)).toEqual([null, null, null, null]);
});

it('finds which controller a body came from by its shape, at any size', () => {
  expect(templateOf(1500, 1260, 'xbox-white')).toBe('xbox-white');
  expect(templateOf(1500, 1260, 'ds4-red')).toBe('xbox-black');
  expect(templateOf(806, 599, 'xbox-black')).toBe('ds4-black');
  expect(templateOf(1632, 1312, 'dualsense-white')).toBe('dualsense-white');
  expect(templateOf(1000, 1000, 'xbox-black')).toBeNull();
});

it('finds the visible area', () => {
  const d = new Uint8ClampedArray(5 * 4 * 4); for (const [x, y] of [[1, 2], [3, 1]]) d[(y * 5 + x) * 4 + 3] = 1;
  expect(opaqueBox(d, 5, 4)).toEqual([1, 1, 3, 2]);
  expect(opaqueBox(new Uint8ClampedArray(80), 5, 4)).toBeNull();
});

it('packs without overlap', () => {
  const s = Array.from({ length: 37 }, (_, i): [number, number] => [20 + (i * 37) % 180, 20 + (i * 53) % 140]), { at, height } = pack(s, 512);
  s.forEach(([w, h], i) => { expect(at[i][0] + w).toBeLessThanOrEqual(512); expect(at[i][1] + h).toBeLessThanOrEqual(height);
    for (let j = 0; j < i; j++) expect(at[i][0] >= at[j][0] + s[j][0] || at[j][0] >= at[i][0] + w || at[i][1] >= at[j][1] + s[j][1] || at[j][1] >= at[i][1] + h).toBe(true); });
});

it('writes a ZIP other programs accept', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kash-')), f = join(dir, 'a.zip');
  try {
    writeFileSync(f, zip([{ name: 'a.txt', data: new TextEncoder().encode('123456789') }, { name: 'vazio.txt', data: new Uint8Array() }]));
    expect(execFileSync('python3', ['-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(z.testzip(), z.namelist(), z.read("a.txt"))', f]).toString().trim()).toBe("None ['a.txt', 'vazio.txt'] b'123456789'");
  } finally { rmSync(dir, { recursive: true }); }
});

const art: ControllerArt = { asset: '7b0c1c0e-8f2b-4b7e-9d53-0a1f6c1f2a11', sheet: [2048, 700], width: 1600, height: 1000, parts: { base: [0, 0, 1600, 600, 0, 200], a: [1700, 0, 50, 50, 900, 400], 'a-apertado': [1700, 60, 50, 50, 900, 400], 'rt-apertado': [1800, 0, 80, 100, 1200, 0], ls: [1900, 0, 90, 90, 300, 300] } };
it('swaps pieces, fills triggers from the bottom and moves sticks', () => {
  const draw = (b: Record<number, number>, axes = [0, 0, 0, 0]) => renderToStaticMarkup(createElement(ArtView, { art, opacity: 1, pad: { buttons: EMPTY_PAD.buttons.map((_, i) => b[i] ?? 0), axes } }));
  expect(draw({})).toContain('viewBox="1700 0 50 50"');
  expect(draw({})).not.toContain('viewBox="1800');
  expect(draw({ 0: 1 })).toContain('viewBox="1700 60 50 50"');
  expect(draw({ 7: 0.25 })).toContain('y="75" width="80" height="25" viewBox="1800 75 80 25"');
  expect(draw({ 10: 1 }, [1, -1, 0, 0])).toContain('translate(50 -50)');
});

it('accepts only complete art and keeps its shape in OBS', () => {
  const ok = (p: object) => ControllerConfigSchema.safeParse({ ...DEFAULT_CONTROLLER, ...p }).success;
  expect(ok({ skin: 'upload', art })).toBe(true);
  expect(ok({ skin: 'custom', art })).toBe(true);
  for (const bad of [{ art: null }, { art: { ...art, parts: { a: art.parts.a } } }, { art: { ...art, parts: { ...art.parts, foto: [0, 0, 1, 1, 0, 0] } } }, { art: { ...art, asset: 'http://x' } }, { art: { ...art, parts: { base: [0, 0, 1e9, 1, 0, 0] } } }]) expect(ok({ skin: 'upload', ...bad }), JSON.stringify(bad)).toBe(false);
  expect(controllerCanvas({ skin: 'upload', art })).toEqual({ width: 800, height: 500 });
});
