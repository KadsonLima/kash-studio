import { describe, it, expect } from 'vitest';
import { buildPreset, THEME_IDS, DesignSchema, MusicSettingsSchema, DEFAULT_MUSIC_SETTINGS, PRESENTATIONS, type Presentation } from '../src/index.ts';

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
