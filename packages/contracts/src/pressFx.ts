import { z } from 'zod';

/** what happens around a key or a controller button at the moment it is pressed */
export const PRESS_EFFECTS = {
  none: { name: 'Nenhum', description: 'Só a tecla acende.' },
  wave: { name: 'Onda', description: 'Anéis que se abrem em volta.' },
  sparks: { name: 'Faíscas', description: 'Pontinhos voando para fora.' },
  flash: { name: 'Clarão', description: 'Uma luz que estoura e some.' },
  notes: { name: 'Notas musicais', description: 'Notas que sobem flutuando.' },
} as const;
export type PressEffect = keyof typeof PRESS_EFFECTS;
export const PressFxSchema = z.object({
  effect: z.enum(Object.keys(PRESS_EFFECTS) as [PressEffect, ...PressEffect[]]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'cor hexadecimal'),
  mix: z.boolean(),                       // a different colour each time, instead of `color`
  size: z.number().min(0.5).max(1.5),
}).strict();
export type PressFx = z.infer<typeof PressFxSchema>;
export const NO_FX: PressFx = { effect: 'none', color: '#FED100', mix: false, size: 1 };
