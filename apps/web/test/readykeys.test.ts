import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYBOARD, KEYBOARD_LAYOUTS, KeyboardConfigSchema } from '@kash/contracts';
import { READY_ART, READY_KEYS } from '../src/keyboard/readyKeys.ts';

describe('ready-made keys', () => {
  it('is art the server accepts', () => { expect(KeyboardConfigSchema.safeParse({ ...DEFAULT_KEYBOARD, skin: 'upload', art: READY_ART }).success).toBe(true); });
  it('stays inside the sheet, without overlaps, both states for every key of "Ação"', () => {
    const all = Object.values(READY_ART.parts) as number[][], [W, H] = READY_ART.sheet;
    for (const [x, y, w, h] of all) { expect(x + w).toBeLessThanOrEqual(W); expect(y + h).toBeLessThanOrEqual(H); }
    all.forEach(([x, y, w], i) => all.slice(i + 1).forEach(([X, Y, w2]) => expect(y !== Y || x + w <= X || X + w2 <= x).toBe(true)));
    for (const [id] of KEYBOARD_LAYOUTS.action.keys) { expect(READY_ART.parts).toHaveProperty(id); expect(READY_ART.parts).toHaveProperty(`${id}-on`); }
  });
  it('has its pictures', () => { for (const k of READY_KEYS) expect(existsSync(new URL(`../public/teclas/${k.id}.webp`, import.meta.url))).toBe(true); });
});
