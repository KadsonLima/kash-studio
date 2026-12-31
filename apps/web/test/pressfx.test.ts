import { expect, it } from 'vitest';
import { ControllerConfigSchema, DEFAULT_CONTROLLER, DEFAULT_KEYBOARD, KeyboardConfigSchema, NO_FX, keyboardCanvas } from '@kash/contracts';
import { EMPTY_PAD, pressedIn } from '../src/controller/pad.ts';
import { chance, fresh } from '../src/pressfx/PressFx.tsx';

it('fires once per press, not while held', () => {
  expect(fresh(new Set(), new Set(['W']))).toEqual(['W']);
  expect(fresh(new Set(['W']), new Set(['W', 'A']))).toEqual(['A']);
  expect(fresh(new Set(['W', 'A']), new Set(['A']))).toEqual([]);
});

it('bumpers and triggers never fire; the other buttons do', () => {
  const all = { ...EMPTY_PAD, buttons: EMPTY_PAD.buttons.map(() => 1) }, down = pressedIn(new Set(), all);
  expect([...down].map(Number)).toEqual([0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  expect(pressedIn(down, all)).toBe(down);  // nothing new: no redraw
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
