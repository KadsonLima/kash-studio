import { expect, it } from 'vitest';
import { ControllerConfigSchema, DEFAULT_CONTROLLER, DEFAULT_KEYBOARD, KeyboardConfigSchema, NO_FX, keyboardCanvas } from '@kash/contracts';
import { EMPTY_PAD, pressedIn } from '../src/controller/pad.ts';
import { chance, fresh } from '../src/pressfx/PressFx.tsx';

it('fires once per press, not while held', () => {
  expect(fresh(new Set(), new Set(['W']))).toEqual(['W']);
  expect(fresh(new Set(['W']), new Set(['W', 'A']))).toEqual(['A']);
  expect(fresh(new Set(['W', 'A']), new Set(['A']))).toEqual([]);
});

it('a trigger resting half way fires once', () => {
  const pad = (v: number) => ({ ...EMPTY_PAD, buttons: EMPTY_PAD.buttons.map((_, i) => (i === 7 ? v : i === 0 ? 1 : 0)) });
  let down: ReadonlySet<string> = new Set(), shots = 0;
  for (const v of [0.05, 0.29, 0.31, 0.28, 0.33, 0.2, 0.9, 0.05, 0]) { const now = pressedIn(down, pad(v)); shots += fresh(down, now).filter(i => i === '7').length; down = now; }
  expect(shots).toBe(1);
  expect([...down]).toEqual(['0']);
  expect(pressedIn(down, pad(0))).toBe(down);  // nothing new: no redraw
});

it('older settings keep their look and size; an effect adds room around the keys', () => {
  const { fx: _, ...keys } = DEFAULT_KEYBOARD, { fx: __, ...pad } = DEFAULT_CONTROLLER;
  expect(KeyboardConfigSchema.parse(keys).fx).toEqual(NO_FX);
  expect(ControllerConfigSchema.parse(pad).fx).toEqual(NO_FX);
  expect(keyboardCanvas(DEFAULT_KEYBOARD)).toEqual({ width: 300, height: 200 });
  expect(keyboardCanvas({ ...DEFAULT_KEYBOARD, fx: { ...NO_FX, effect: 'wave' } })).toEqual({ width: 380, height: 280 });
  expect(KeyboardConfigSchema.safeParse({ ...keys, fx: { ...NO_FX, color: 'url(x)' } }).success).toBe(false);
  expect(KeyboardConfigSchema.safeParse({ ...keys, fx: { ...NO_FX, effect: 'bomba' } }).success).toBe(false);
});

it('the same burst always looks the same', () => {
  for (let i = 0; i < 50; i++) { const v = chance(7, i); expect(v).toBe(chance(7, i)); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
});
