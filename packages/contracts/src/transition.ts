import { z } from 'zod';
import { FONTS } from './design.ts';
import { THEMES, type ThemeId } from './themes.ts';

// Scene transitions ("stingers"). The browser draws them and writes a video with transparency that OBS plays;
// the server only keeps the settings.

/** `sides`: the piece travels in a direction. `pieces`: how many parts, when the shape has parts. */
export const TRANSITION_STYLES = {
  stripes: { name: 'Faixas', sides: true, pieces: false },
  blades: { name: 'Lâminas', sides: true, pieces: true },
  curtain: { name: 'Cortina', sides: true, pieces: false },
  gate: { name: 'Portão', sides: true, pieces: true },
  blinds: { name: 'Persianas', sides: true, pieces: true },
  iris: { name: 'Círculo', sides: false, pieces: false },
  clock: { name: 'Relógio', sides: false, pieces: true },
  diamonds: { name: 'Losangos', sides: true, pieces: true },
  hexagons: { name: 'Colmeia', sides: true, pieces: true },
  blocks: { name: 'Pixels', sides: true, pieces: true },
  wave: { name: 'Onda', sides: true, pieces: true },
  zigzag: { name: 'Raio', sides: true, pieces: true },
  splash: { name: 'Respingos', sides: false, pieces: true },
  smoke: { name: 'Fumaça', sides: true, pieces: true },
  glitch: { name: 'Glitch', sides: true, pieces: true },
  fade: { name: 'Suave', sides: false, pieces: false },
} as const;
export type TransitionStyle = keyof typeof TRANSITION_STYLES;
export const TRANSITION_SIDES = ['right', 'left', 'down', 'up'] as const;
export const TRANSITION_PATTERNS = ['none', 'lines', 'dots', 'grid', 'rays'] as const;
export const TRANSITION_PARTICLES = ['none', 'sparks', 'confetti', 'stars', 'leaves', 'bubbles'] as const;
export const TRANSITION_MOVES = ['zoom', 'drop', 'spin', 'slide', 'fade', 'letters'] as const;
export const TRANSITION_SOUNDS = ['none', 'whoosh', 'impact', 'digital', 'rise', 'upload'] as const;
export const TRANSITION_SIZES = { '1080p': [1920, 1080], '720p': [1280, 720], vertical: [1080, 1920] } as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'cor hexadecimal');
/** OBS needs a moment with the screen fully covered to swap the scenes unseen */
export const MIN_HOLD_MS = 150, MIN_MOVE_MS = 200;

export const TransitionSchema = z.object({
  style: z.enum(Object.keys(TRANSITION_STYLES) as [TransitionStyle, ...TransitionStyle[]]),
  side: z.enum(TRANSITION_SIDES),
  pieces: z.number().int().min(1).max(10),
  durationMs: z.number().int().min(600).max(5000),
  holdMs: z.number().int().min(MIN_HOLD_MS).max(3000),      // screen fully covered, centred in the video
  colors: z.object({
    main: hex, main2: hex, gradient: z.boolean(),
    trail: z.array(hex).max(3),                          // coloured layers around the main one, first to arrive first
  }).strict(),
  pattern: z.object({ kind: z.enum(TRANSITION_PATTERNS), color: hex, opacity: z.number().min(0).max(1) }).strict(),
  background: z.object({ asset: z.uuid(), opacity: z.number().min(0.05).max(1) }).strict().nullable(),
  logo: z.object({ asset: z.uuid(), size: z.number().min(0.1).max(0.95), move: z.enum(TRANSITION_MOVES).exclude(['letters']) }).strict().nullable(),
  text: z.object({
    value: z.string().max(40), sub: z.string().max(60), font: z.enum(FONTS), size: z.number().min(0.04).max(0.3),  // share of the picture's height
    color: hex, move: z.enum(TRANSITION_MOVES), outline: z.boolean(),
  }).strict(),
  row: z.boolean(),                                      // logo beside the text instead of above it
  particles: z.object({ kind: z.enum(TRANSITION_PARTICLES), amount: z.number().int().min(1).max(10), color: hex }).strict(),
  flash: z.boolean(),
  sound: z.object({ kind: z.enum(TRANSITION_SOUNDS), volume: z.number().min(0).max(1), asset: z.uuid().nullable() }).strict(),
  video: z.object({ size: z.enum(Object.keys(TRANSITION_SIZES) as [keyof typeof TRANSITION_SIZES, ...(keyof typeof TRANSITION_SIZES)[]]), fps: z.union([z.literal(30), z.literal(60)]) }).strict(),
}).strict()
  .refine(t => t.durationMs - t.holdMs >= 2 * MIN_MOVE_MS, { path: ['holdMs'], message: 'a tela coberta precisa ser mais curta que a transição' })
  .refine(t => t.sound.kind !== 'upload' || !!t.sound.asset, { path: ['sound'], message: 'envie o seu som' });
export type Transition = z.infer<typeof TransitionSchema>;

export const MAX_TRANSITIONS = 20;
export const TransitionListSchema = z.array(z.object({ id: z.string().regex(/^[\w-]{1,40}$/), name: z.string().trim().min(1).max(40), config: TransitionSchema }).strict()).max(MAX_TRANSITIONS)
  .refine(l => new Set(l.map(t => t.id)).size === l.length, 'transição repetida');
export type SavedTransition = z.infer<typeof TransitionListSchema>[number];

/** when OBS must swap the scenes: the middle of the covered time */
export const cutMs = (t: Pick<Transition, 'durationMs'>) => Math.round(t.durationMs / 2);

export function transitionColors(theme: ThemeId): Pick<Transition, 'colors'> & { ink: string; detail: string } {
  const p = THEMES[theme].palette;
  return { colors: { main: p.bg, main2: p.surface, gradient: true, trail: [p.accent, p.accent2] }, ink: p.text, detail: p.accent };
}

const BASE: Transition = {
  style: 'stripes', side: 'right', pieces: 5, durationMs: 1400, holdMs: 400,
  colors: { main: '#17121F', main2: '#2C2140', gradient: true, trail: ['#9146FF', '#BF94FF'] },
  pattern: { kind: 'none', color: '#FFFFFF', opacity: 0.12 },
  background: null, logo: null, row: false,
  text: { value: '', sub: '', font: 'Bebas Neue', size: 0.16, color: '#FFFFFF', move: 'zoom', outline: false },
  particles: { kind: 'none', amount: 5, color: '#FFFFFF' }, flash: false,
  sound: { kind: 'whoosh', volume: 0.6, asset: null },
  video: { size: '1080p', fps: 60 },
};
type Part = { [K in keyof Transition]?: Transition[K] extends object ? Partial<Transition[K]> : Transition[K] };
const make = (p: Part): Transition => {
  const out = structuredClone(BASE) as Record<string, unknown>;
  for (const [k, v] of Object.entries(p)) out[k] = v && typeof v === 'object' ? { ...(out[k] as object), ...v } : v;
  return out as Transition;
};
/** ready-made looks: everything in them can be changed */
export const TRANSITION_PRESETS: { id: string; name: string; config: Transition }[] = [
  { id: 'roxo', name: 'Faixas roxas', config: make({}) },
  { id: 'jamaica', name: 'Jamaica', config: make({ style: 'blades', pieces: 4, durationMs: 1700, holdMs: 600, colors: { main: '#0B120C', main2: '#16301B', trail: ['#E03A3E', '#FFC72C', '#1FA34A'] }, pattern: { kind: 'rays', color: '#FFC72C', opacity: 0.1 }, particles: { kind: 'leaves', amount: 5, color: '#1FA34A' }, text: { color: '#FFC72C', move: 'drop' } }) },
  { id: 'corrida', name: 'Corrida', config: make({ style: 'zigzag', pieces: 6, durationMs: 1000, holdMs: 200, colors: { main: '#0B0708', main2: '#3C0913', trail: ['#FFFFFF', '#F0485C'] }, pattern: { kind: 'lines', color: '#F0485C', opacity: 0.18 }, particles: { kind: 'sparks', amount: 7, color: '#FFB199' }, text: { font: 'Barlow Semi Condensed', move: 'slide' }, sound: { kind: 'whoosh', volume: 0.75 } }) },
  { id: 'oceano', name: 'Oceano', config: make({ style: 'wave', side: 'up', pieces: 3, durationMs: 1800, holdMs: 500, colors: { main: '#0A1838', main2: '#133377', trail: ['#FFFFFF', '#6EC1FF', '#2C7BE0'] }, particles: { kind: 'bubbles', amount: 5, color: '#B9E2FF' }, text: { font: 'Barlow Semi Condensed', move: 'fade' } }) },
  { id: 'portao', name: 'Portão', config: make({ style: 'gate', side: 'down', pieces: 5, durationMs: 1700, holdMs: 700, colors: { main: '#1E2229', main2: '#0E1014', trail: ['#FFB000'] }, pattern: { kind: 'grid', color: '#FFFFFF', opacity: 0.06 }, flash: true, text: { font: 'Orbitron', size: 0.11 }, sound: { kind: 'impact', volume: 0.8 } }) },
  { id: 'glitch', name: 'Glitch', config: make({ style: 'glitch', pieces: 6, durationMs: 1000, holdMs: 300, colors: { main: '#0D0821', main2: '#1B0F3F', trail: ['#22E6FF', '#FF2E88'] }, pattern: { kind: 'lines', color: '#22E6FF', opacity: 0.08 }, text: { font: 'Orbitron', size: 0.12, move: 'letters', color: '#22E6FF' }, sound: { kind: 'digital', volume: 0.6 } }) },
  { id: 'arcade', name: 'Fliperama', config: make({ style: 'blocks', pieces: 5, durationMs: 1300, holdMs: 350, colors: { main: '#0A120A', main2: '#0A120A', gradient: false, trail: ['#FFE14D', '#7CFF6B'] }, pattern: { kind: 'grid', color: '#7CFF6B', opacity: 0.1 }, text: { font: 'Press Start 2P', size: 0.08, move: 'letters', color: '#7CFF6B' }, sound: { kind: 'digital', volume: 0.6 } }) },
  { id: 'fumaca', name: 'Fumaça', config: make({ style: 'smoke', side: 'up', pieces: 5, durationMs: 2200, holdMs: 500, colors: { main: '#D9DDE2', main2: '#8E97A3', trail: [] }, text: { color: '#15181D', move: 'fade' }, sound: { kind: 'rise', volume: 0.5 } }) },
  { id: 'ouro', name: 'Ouro', config: make({ style: 'diamonds', pieces: 5, durationMs: 1500, holdMs: 450, colors: { main: '#0A0F19', main2: '#1C273D', trail: ['#E0B75E'] }, pattern: { kind: 'dots', color: '#E0B75E', opacity: 0.12 }, particles: { kind: 'stars', amount: 5, color: '#F3DCA4' }, text: { color: '#F0D28C', move: 'spin' }, sound: { kind: 'rise', volume: 0.5 } }) },
  { id: 'colmeia', name: 'Colmeia', config: make({ style: 'hexagons', pieces: 5, durationMs: 1500, holdMs: 350, colors: { main: '#231547', main2: '#0D0821', trail: ['#22E6FF', '#FF7AD9'] }, text: { font: 'Orbitron', size: 0.12 } }) },
  { id: 'festa', name: 'Festa', config: make({ style: 'splash', pieces: 6, durationMs: 1700, holdMs: 500, colors: { main: '#FF4D8D', main2: '#FF8A3D', trail: ['#FFE14D', '#35D0BA', '#5B6CFF'] }, particles: { kind: 'confetti', amount: 8, color: '#FFFFFF' }, text: { move: 'drop' }, sound: { kind: 'impact', volume: 0.6 } }) },
  { id: 'cinema', name: 'Cinema', config: make({ style: 'curtain', durationMs: 1800, holdMs: 500, colors: { main: '#6B0F1A', main2: '#2B0509', trail: ['#D9A441'] }, pattern: { kind: 'lines', color: '#000000', opacity: 0.15 }, text: { color: '#F6E3B4', move: 'fade' } }) },
  { id: 'alvo', name: 'Alvo', config: make({ style: 'iris', durationMs: 1200, holdMs: 300, colors: { main: '#FF8A47', main2: '#E0562B', trail: ['#FFF7EC', '#1A1410'] }, text: { color: '#1A1410' } }) },
  { id: 'relogio', name: 'Relógio', config: make({ style: 'clock', pieces: 1, durationMs: 1500, holdMs: 300, colors: { main: '#113B3A', main2: '#071E1E', trail: ['#3DDC97', '#D7FFE9'] } }) },
  { id: 'persianas', name: 'Persianas', config: make({ style: 'blinds', pieces: 6, durationMs: 1200, holdMs: 250, colors: { main: '#F5F5F5', main2: '#C9CDD6', trail: ['#1B1B22'] }, text: { color: '#1B1B22', move: 'slide' } }) },
  { id: 'clarao', name: 'Clarão', config: make({ style: 'fade', durationMs: 800, holdMs: 200, colors: { main: '#FFFFFF', main2: '#FFFFFF', gradient: false, trail: [] }, text: { color: '#1B1B22', move: 'fade' }, sound: { kind: 'rise', volume: 0.4 } }) },
];
export const DEFAULT_TRANSITION: Transition = TRANSITION_PRESETS[0].config;
