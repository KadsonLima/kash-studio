import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DJ_BUILT_IN, DJ_LINES, DJ_VOICES } from '@kash/contracts';
import { cleanLine } from '../src/recorder/sound.ts';
import { djLine } from '../src/overlay/dj.ts';

it('a line that was not recorded gives way to another of the same moment, or to silence', () => {
  const have = new Map([['jamaica', new Map([['pedido-2', '/b'], ['pular-1', '/c']])]]);
  expect(djLine('pedido-2', 'jamaica', have)).toBe('/b');
  expect(djLine('pedido-5', 'jamaica', have)).toBe('/b');
  expect(djLine('chamou', 'jamaica', have)).toBeNull();
  expect(djLine('pedido-2', 'ana', have)).toBeNull();  // never somebody else's voice
});

it('every recording belongs to a voice and a line', () => {
  const dir = new URL('../src/assets/dj/', import.meta.url), lines = Object.values(DJ_LINES).flat() as string[];
  for (const v of readdirSync(dir)) { expect(Object.keys(DJ_VOICES)).toContain(v); for (const f of readdirSync(new URL(`${v}/`, dir))) expect(lines).toContain(f.replace('.webm', '')); }
  for (const [v, have] of Object.entries(DJ_BUILT_IN)) expect([...have].sort()).toEqual(readdirSync(dir).includes(v) ? readdirSync(new URL(`${v}/`, dir)).map(f => f.replace('.webm', '')).sort() : []);
});

it('a recorded line loses the silence around it and gets the common level; silence alone is refused', () => {
  const x = new Float32Array(48_000 * 3);
  for (let i = 48_000; i < 96_000; i++) x[i] = Math.sin(i / 20) * 0.03;
  const y = cleanLine(x)!;
  expect(y.length / 48_000).toBeGreaterThan(1); expect(y.length / 48_000).toBeLessThan(1.4);
  expect(Math.max(...y.slice(20_000, 30_000))).toBeCloseTo(0.13 * Math.SQRT2, 1);
  expect(cleanLine(new Float32Array(48_000))).toBeNull();
});

it('every line has its text, in every voice', () => {
  const texts = JSON.parse(readFileSync(new URL('../src/recorder/falas.json', import.meta.url), 'utf8')) as Record<string, Record<string, string>>;
  expect(Object.keys(texts).sort()).toEqual((Object.values(DJ_LINES).flat() as string[]).sort());
  for (const t of Object.values(texts)) expect(Object.keys(t).sort()).toEqual(Object.keys(DJ_VOICES).sort());
});
