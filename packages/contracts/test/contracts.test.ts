import { describe, it, expect } from 'vitest';
import { buildPreset, THEME_IDS, THEMES, DesignSchema, asPresentation, asThemeId, MusicSettingsSchema, DEFAULT_MUSIC_SETTINGS, PRESENTATIONS, type Presentation } from '../src/index.ts';

describe('presets', () => {
  for (const t of THEME_IDS) for (const p of Object.keys(PRESENTATIONS) as Presentation[])
    it(`${t}/${p} is a valid design`, () => expect(DesignSchema.safeParse(buildPreset(t, p)).error).toBeUndefined());

  it('rejects a hidden, missing or too small YouTube player', () => {
    const d = buildPreset('classic');
    const video = d.components.find(c => c.type === 'video')!;
    expect(DesignSchema.safeParse({ ...d, components: d.components.map(c => c === video ? { ...c, w: 150 } : c) }).success).toBe(false);
    expect(DesignSchema.safeParse({ ...d, components: d.components.map(c => c === video ? { ...c, visible: false } : c) }).success).toBe(false);
    expect(DesignSchema.safeParse({ ...d, components: d.components.filter(c => c !== video) }).success).toBe(false);
  });

  it('rejects unknown props (no arbitrary html/css)', () => {
    const d = buildPreset('classic');
    d.components[0].props = { html: '<script>' } as never;
    expect(DesignSchema.safeParse(d).success).toBe(false);
  });

  it('rejects colours that are not hex or palette refs', () => {
    const d = buildPreset('classic');
    d.components[0].text.color = 'red;background:url(x)' as never;
    expect(DesignSchema.safeParse(d).success).toBe(false);
  });
});

describe('settings', () => {
  it('defaults are valid', () => expect(MusicSettingsSchema.safeParse(DEFAULT_MUSIC_SETTINGS).error).toBeUndefined());
  it('rejects conflicting command names', () => {
    const s = structuredClone(DEFAULT_MUSIC_SETTINGS);
    s.commands.top.aliases = ['!pular'];
    expect(MusicSettingsSchema.safeParse(s).success).toBe(false);
  });
});

describe('ready-made looks', () => {
  const lum = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

  it.each(THEME_IDS)('%s: every text colour is readable on its backgrounds', id => {
    const t = THEMES[id], backs = [...t.panelColors.map(c => (c === '$bg' ? t.palette.bg : c)), t.palette.surface];
    for (const k of ['text', 'dim', 'accent', 'accent2'] as const) for (const b of backs) expect(contrast(t.palette[k], b), `${k} on ${b}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.palette.bg, t.palette.accent), 'notices').toBeGreaterThanOrEqual(4.5);
  });

  it('every part fits its canvas, and nothing but its background covers the YouTube player', () => {
    for (const p of Object.keys(PRESENTATIONS) as Presentation[]) {
      const d = buildPreset('classic', p), v = d.components.find(c => c.type === 'video')!;
      for (const c of d.components) {
        if (c.type !== 'image') expect(c.x >= 0 && c.y >= 0 && c.x + c.w <= d.canvas.width && c.y + c.h <= d.canvas.height, `${p}: ${c.name}`).toBe(true);
        const over = c.x < v.x + v.w && v.x < c.x + c.w && c.y < v.y + v.h && v.y < c.y + c.h;
        if (over && c !== v && c.type !== 'image') expect(c.type, `${p}: ${c.name}`).toBe('panel');
      }
    }
  });

  it('unknown stored ids fall back', () => {
    expect([asThemeId('toString'), asThemeId('neon'), asPresentation('custom'), asPresentation('wide')]).toEqual(['classic', 'neon', 'full', 'wide']);
  });
});
