import { existsSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DJ_LINES } from '@kash/contracts';
import { djLine } from '../src/overlay/dj.ts';

it('a line that was not recorded gives way to another of the same moment, or to silence', () => {
  const have = new Map([['pedido-2', '/b'], ['pular-1', '/c']]);
  expect(djLine('pedido-2', have)).toBe('/b');
  expect(djLine('pedido-5', have)).toBe('/b');
  expect(djLine('chamou', have)).toBeNull();
});

it('every recording belongs to a line', () => {
  const dir = new URL('../src/assets/dj/', import.meta.url), lines = Object.values(DJ_LINES).flat() as string[];
  for (const f of existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.webm')) : []) expect(lines).toContain(f.replace('.webm', ''));
});
