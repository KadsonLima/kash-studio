import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SHORTCUTS } from '@kash/contracts';
import { panelShortcut } from '../src/shell/music.tsx';

it('the OBS script offers exactly the actions the server knows', () => {
  const lua = readFileSync(new URL('../public/kash-atalhos.lua', import.meta.url), 'utf8');
  expect([...lua.matchAll(/\{ "(\w+)", "Jamaica: /g)].map(m => m[1])).toEqual([...SHORTCUTS]);
});

it('panel keys work outside text fields and without modifiers', () => {
  const ev = (o: object) => ({ code: 'KeyN', ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, repeat: false, target: { closest: () => null } as any, ...o });
  expect(panelShortcut(ev({}))).toBe('skip');
  expect(panelShortcut(ev({ code: 'KeyJ', repeat: true }))).toBe('rewind');
  for (const o of [{ ctrlKey: true }, { repeat: true }, { code: 'KeyQ' }, { code: 'toString' }, { target: { closest: () => ({}) } }]) expect(panelShortcut(ev(o))).toBeNull();
});
