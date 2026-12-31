import { z } from 'zod';

/** What the DJ can say, by moment. Each name is a recording in apps/web/src/assets/dj (<name>.webm); more than one = variety. */
export const DJ_LINES = {
  request: ['pedido-1', 'pedido-2', 'pedido-3', 'pedido-4', 'pedido-5'],
  requestNow: ['tocando-ja'],
  requestRefused: ['pedido-negado'],
  skip: ['pular-1', 'pular-2', 'pular-3'],
  back: ['voltar'],
  pause: ['pausar'],
  resume: ['continuar'],
  volumeUp: ['volume-mais'],
  volumeDown: ['volume-menos'],
  block: ['bloquear'],
  called: ['chamou'],
  notUnderstood: ['nao-entendi'],
  failed: ['erro'],
  // one command right after the other
  manyRequests: ['pedidos-seguidos-1', 'pedidos-seguidos-2'],
  manySkips: ['pular-seguidos-1', 'pular-seguidos-2'],
  manyVolume: ['volume-seguidos'],
  many: ['seguidos-1', 'seguidos-2', 'seguidos-3', 'seguidos-4'],
} as const satisfies Record<string, readonly string[]>;
export type DjMoment = keyof typeof DJ_LINES;

/** the ones the voice window asks for. A song asked by voice is answered by the engine, which knows if it was accepted */
export const DJ_VOICE_MOMENTS = ['skip', 'back', 'pause', 'resume', 'volumeUp', 'volumeDown', 'block', 'called', 'notUnderstood', 'failed'] as const satisfies readonly DjMoment[];
export type DjVoiceMoment = (typeof DJ_VOICE_MOMENTS)[number];

/** the DJ answers only the streamer's voice: with a busy chat he would never stop talking */
export const DjSettingsSchema = z.object({ enabled: z.boolean(), volume: z.number().int().min(0).max(100) }).strict();
export type DjSettings = z.infer<typeof DjSettingsSchema>;
export const DEFAULT_DJ: DjSettings = { enabled: false, volume: 80 };
