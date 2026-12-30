import { z } from 'zod';

export const PALETTE_KEYS = ['accent', 'accent2', 'text', 'dim', 'bg', 'surface'] as const;
export type PaletteKey = (typeof PALETTE_KEYS)[number];
const hex = z.string().regex(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/, 'cor hexadecimal');
// a colour is a hex value or a reference to the design palette ("$accent"), so one palette edit recolours the widget
export const ColorSchema = z.union([hex, z.enum(PALETTE_KEYS.map(k => `$${k}`) as [`$${PaletteKey}`, ...`$${PaletteKey}`[]]), z.literal('transparent')]);
export type Color = z.infer<typeof ColorSchema>;

// fonts are bundled from @fontsource in apps/web, never loaded from user-supplied URLs
export const FONTS = ['Inter', 'Barlow Semi Condensed', 'Bebas Neue', 'Orbitron', 'Press Start 2P'] as const;

export const COMPONENT_TYPES = [
  'panel', 'video', 'cover', 'status', 'title', 'artist', 'requester', 'progress', 'time', 'votes',
  'queueCount', 'upNext', 'ranking', 'lyrics', 'commands', 'notifications', 'image', 'text',
  'avatar', 'requesterStats',
] as const;
export type ComponentType = (typeof COMPONENT_TYPES)[number];

/** ready-made shapes of the widget (themes.ts builds them) */
export const PRESENTATION_IDS = ['full', 'wide', 'vertical', 'spotlight', 'cinema', 'queue', 'footer', 'compact', 'minimal'] as const;
export type Presentation = (typeof PRESENTATION_IDS)[number];

export const ANIMATIONS = ['none', 'fade', 'slide-up', 'slide-left', 'zoom'] as const;

export const FillSchema = z.object({
  kind: z.enum(['none', 'solid', 'linear']),
  colors: z.array(ColorSchema).min(1).max(4),
  angle: z.number().min(0).max(360),
  stripes: z.boolean(),  // diagonal speed lines from the Dragão/Reborn themes
});

export const BoxSchema = z.object({
  fill: FillSchema,
  borderColor: ColorSchema,
  borderWidth: z.number().min(0).max(20),
  radius: z.number().min(0).max(200),
  skew: z.number().min(-30).max(30),
  padding: z.number().min(0).max(100),
  shadow: z.boolean(),
  glow: z.boolean(),
});

export const TextSchema = z.object({
  font: z.enum(FONTS),
  size: z.number().min(6).max(200),
  weight: z.number().int().min(100).max(900),
  color: ColorSchema,
  highlight: ColorSchema,  // names, command keywords, medals
  italic: z.boolean(),
  uppercase: z.boolean(),
  align: z.enum(['left', 'center', 'right']),
  letterSpacing: z.number().min(-5).max(30),
  maxLines: z.number().int().min(1).max(10),
  shadow: z.boolean(),
  outline: z.boolean(),
});

export const ComponentSchema = z.object({
  id: z.string().regex(/^[\w-]{1,40}$/),
  type: z.enum(COMPONENT_TYPES),
  name: z.string().trim().min(1).max(60),
  x: z.number().min(-4000).max(8000),
  y: z.number().min(-4000).max(8000),
  w: z.number().min(1).max(8000),
  h: z.number().min(1).max(8000),
  rotation: z.number().min(-360).max(360),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
  locked: z.boolean(),
  showWhen: z.enum(['always', 'playing', 'idle']),
  enter: z.enum(ANIMATIONS),
  box: BoxSchema,
  text: TextSchema,
  props: z.object({
    assetId: z.string().uuid().nullable().optional(),  // image
    content: z.string().max(500).optional(),             // text
    count: z.number().int().min(1).max(10).optional(),   // upNext, ranking
    timeMode: z.enum(['both', 'elapsed', 'total']).optional(),
    barColor: ColorSchema.optional(),                    // progress fill
    shimmer: z.boolean().optional(),                     // progress light sweep
    showNext: z.boolean().optional(),                    // lyrics: next line
  }).strict(),
}).superRefine((c, ctx) => {
  // YouTube Required Minimum Functionality: the embedded player viewport must be at least 200x200
  if (c.type === 'video' && (c.w < 200 || c.h < 200)) ctx.addIssue({ code: 'custom', path: ['w'], message: 'o player do YouTube precisa de no mínimo 200×200' });
  if (c.type === 'video' && (!c.visible || c.opacity < 1 || c.showWhen !== 'always')) ctx.addIssue({ code: 'custom', path: ['visible'], message: 'o player do YouTube não pode ficar oculto' });
});
export type WidgetComponent = z.infer<typeof ComponentSchema>;

export const DesignSchema = z.object({
  version: z.literal(1),
  themeId: z.string().max(40),
  presentation: z.enum([...PRESENTATION_IDS, 'custom']),
  canvas: z.object({ width: z.number().int().min(200).max(3840), height: z.number().int().min(200).max(2160) }),
  palette: z.object({ accent: hex, accent2: hex, text: hex, dim: hex, bg: hex, surface: hex }),
  states: z.object({
    hideWhenIdle: z.boolean(),
    idleTitle: z.string().max(120),
    idleSubtitle: z.string().max(120),
  }),
  components: z.array(ComponentSchema).max(80),
}).superRefine((d, ctx) => {
  const videos = d.components.filter(c => c.type === 'video').length;
  if (videos !== 1) ctx.addIssue({ code: 'custom', path: ['components'], message: 'o widget precisa de exatamente um player de vídeo' });
  const ids = new Set<string>();
  for (const c of d.components) {
    if (ids.has(c.id)) ctx.addIssue({ code: 'custom', path: ['components'], message: `id repetido: ${c.id}` });
    ids.add(c.id);
  }
});
export type WidgetDesign = z.infer<typeof DesignSchema>;

export function resolveColor(c: Color | undefined, palette: WidgetDesign['palette']): string {
  if (!c) return 'transparent';
  return c.startsWith('$') ? palette[c.slice(1) as PaletteKey] : c;
}
