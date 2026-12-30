import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CONTROLLER_SKINS, CONTROLLER_SKIN_IDS, DEFAULT_CONTROLLER } from '@kash/contracts';
import { SkinView } from '../src/controller/SkinView.tsx';
import { EMPTY_PAD } from '../src/controller/pad.ts';

it.each(CONTROLLER_SKIN_IDS)('%s: every piece exists, fits the picture and reacts', skin => {
  const draw = (buttons: number[]) => renderToStaticMarkup(createElement(SkinView, { skin, config: DEFAULT_CONTROLLER, pad: { ...EMPTY_PAD, buttons } }));
  const all = draw(Array(18).fill(1)), idle = draw(EMPTY_PAD.buttons);
  const files = [...all.matchAll(/href="([^"]*)"/g)].map(m => m[1]);
  expect(files.length).toBe(all.split("<image").length - 1);  // a missing file would leave an <image> without href
  for (const f of files) expect(f.startsWith("data:image/") || existsSync(new URL(`..${f.split('?')[0].replace(/^\/apps\/web/, '')}`, import.meta.url)), f.slice(0, 80)).toBe(true);
  const { width, height } = CONTROLLER_SKINS[skin];
  const [left, top] = all.match(/viewBox="([\d.]+) ([\d.]+)/)!.slice(1).map(Number);
  if (skin.startsWith("dualsense")) expect(left < 205 && top < 37 && left + width > 989 && top + height > 661, "the frame cuts the controller").toBe(true);  // opaque area of base-*.png
  for (const [, x, y, w, h] of all.matchAll(/<svg x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) { expect(+x).toBeGreaterThanOrEqual(left); expect(+y).toBeGreaterThanOrEqual(top); expect(+x + +w).toBeLessThanOrEqual(left + width); expect(+y + +h).toBeLessThanOrEqual(top + height); }
  for (let i = 0; i < 16; i++) expect(draw(EMPTY_PAD.buttons.map((_, n) => (n === i ? 1 : 0))), `button ${i}`).not.toBe(idle);
});
