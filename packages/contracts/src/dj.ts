import { z } from 'zod';

/** What the DJ can say, by moment. Each name is a recording of every voice (<name>.webm); more than one = variety. */
export const DJ_LINES = {
  request: ['pedido-1', 'pedido-2', 'pedido-3', 'pedido-4', 'pedido-5'],
  requestNow: ['tocando-ja', 'tocando-ja-2', 'tocando-ja-3'],
  requestRefused: ['pedido-negado', 'pedido-negado-2', 'pedido-negado-3'],
  skip: ['pular-1', 'pular-2', 'pular-3', 'pular-4', 'pular-5'],
  back: ['voltar', 'voltar-2', 'voltar-3'],
  pause: ['pausar', 'pausar-2', 'pausar-3'],
  resume: ['continuar', 'continuar-2', 'continuar-3'],
  volumeUp: ['volume-mais', 'volume-mais-2', 'volume-mais-3'],
  volumeDown: ['volume-menos', 'volume-menos-2', 'volume-menos-3'],
  block: ['bloquear', 'bloquear-2', 'bloquear-3'],
  called: ['chamou', 'chamou-2', 'chamou-3', 'chamou-4'],
  notUnderstood: ['nao-entendi', 'nao-entendi-2', 'nao-entendi-3', 'nao-entendi-4'],
  failed: ['erro', 'erro-2', 'erro-3'],
  // one command right after the other
  manyRequests: ['pedidos-seguidos-1', 'pedidos-seguidos-2'],
  manySkips: ['pular-seguidos-1', 'pular-seguidos-2'],
  manyVolume: ['volume-seguidos'],
  many: ['seguidos-1', 'seguidos-2', 'seguidos-3', 'seguidos-4'],
  // small talk
  talkHello: ['oi-1', 'oi-2', 'oi-3'],
  talkHow: ['tudo-bem-1', 'tudo-bem-2', 'tudo-bem-3'],
  talkGood: ['to-bem-1', 'to-bem-2', 'to-bem-3'],
  talkBad: ['to-mal-1', 'to-mal-2', 'to-mal-3'],
  talkThanks: ['valeu-1', 'valeu-2', 'valeu-3'],
  talkPraise: ['elogio-1', 'elogio-2', 'elogio-3'],
  talkLove: ['te-amo-1', 'te-amo-2', 'te-amo-3'],
  talkInsult: ['xingou-1', 'xingou-2', 'xingou-3', 'xingou-4'],
  talkQuiet: ['quieto-1', 'quieto-2', 'quieto-3'],
  talkJoke: ['piada-1', 'piada-2', 'piada-3', 'piada-4'],
  talkBadJoke: ['sem-graca-1', 'sem-graca-2'],
  talkWho: ['quem-e-1', 'quem-e-2', 'quem-e-3'],
  talkAge: ['idade-1', 'idade-2'],
  talkDoing: ['fazendo-1', 'fazendo-2', 'fazendo-3'],
  talkSong: ['que-musica-1', 'que-musica-2'],
  talkLikes: ['gostou-1', 'gostou-2', 'gostou-3'],
  talkChat: ['salve-1', 'salve-2', 'salve-3'],
  talkSing: ['canta-1', 'canta-2', 'canta-3'],
  talkLost: ['perdi-1', 'perdi-2', 'perdi-3'],
  talkWon: ['ganhei-1', 'ganhei-2', 'ganhei-3'],
  talkFood: ['fome-1', 'fome-2'],
  talkSleep: ['sono-1', 'sono-2'],
  talkSorry: ['desculpa-1', 'desculpa-2'],
  talkBye: ['tchau-1', 'tchau-2', 'tchau-3'],
  talkSingle: ['namora-1', 'namora-2', 'namora-3'],
  talkHuman: ['robo-1', 'robo-2'],
  talkYes: ['sim-1', 'sim-2'],
  talkNo: ['nao-1', 'nao-2'],
  manyTalk: ['papo-1', 'papo-2'],
} as const satisfies Record<string, readonly string[]>;
export type DjMoment = keyof typeof DJ_LINES;

/** the ones the voice window asks for. A song asked by voice is answered by the engine, which knows if it was accepted */
export const DJ_VOICE_MOMENTS = ['skip', 'back', 'pause', 'resume', 'volumeUp', 'volumeDown', 'block', 'called', 'notUnderstood', 'failed'] as const satisfies readonly DjMoment[];
export type DjVoiceMoment = (typeof DJ_VOICE_MOMENTS)[number];

/** what the streamer can chat about */
export const DJ_TALK_MOMENTS = ['talkHello', 'talkHow', 'talkGood', 'talkBad', 'talkThanks', 'talkPraise', 'talkLove', 'talkInsult', 'talkQuiet', 'talkJoke', 'talkBadJoke', 'talkWho', 'talkAge', 'talkDoing', 'talkSong', 'talkLikes', 'talkChat', 'talkSing', 'talkLost', 'talkWon', 'talkFood', 'talkSleep', 'talkSorry', 'talkBye', 'talkSingle', 'talkHuman', 'talkYes', 'talkNo'] as const satisfies readonly DjMoment[];
export type DjTalkMoment = (typeof DJ_TALK_MOMENTS)[number];
/** lines that ask something back: the voice window waits for the answer without the wake word */
export const DJ_ASKS: ReadonlySet<string> = new Set(['oi-1', 'oi-3', 'tudo-bem-1', 'tudo-bem-2', 'namora-2', 'namora-3']);

/** who speaks. The recordings are in apps/web/src/assets/dj, one folder per voice; the panel offers only the voices that can speak */
export const DJ_VOICES = { jamaica: { name: 'Jamaica', description: 'Zoeiro e sem paciência.' }, ana: { name: 'Ana Alice', description: 'Charmosa e provocante. Voz feita com IA.' },
  raquel: { name: 'Raquel', description: 'Calma e gentil. Voz feita com IA.' }, fernando: { name: 'Fernando', description: 'Tranquilo e gente boa. Voz feita com IA.' } } as const;
export type DjVoice = keyof typeof DJ_VOICES;
/** the recordings that are there (a test compares them with the files) */
export const DJ_BUILT_IN: Record<DjVoice, readonly string[]> = {
  jamaica: ['bloquear', 'chamou', 'continuar', 'erro', 'nao-entendi', 'pausar', 'pedido-1', 'pedido-2', 'pedido-3', 'pedido-4', 'pedido-5', 'pedido-negado', 'pedidos-seguidos-1', 'pedidos-seguidos-2', 'pular-1', 'pular-2', 'pular-3', 'pular-seguidos-1', 'pular-seguidos-2', 'seguidos-1', 'seguidos-2', 'seguidos-3', 'seguidos-4', 'tocando-ja', 'voltar', 'volume-mais', 'volume-menos', 'volume-seguidos'],
  ana: ['bloquear', 'bloquear-2', 'bloquear-3', 'canta-1', 'canta-2', 'canta-3', 'chamou', 'chamou-2', 'chamou-3', 'chamou-4', 'continuar', 'continuar-2', 'continuar-3', 'desculpa-1', 'desculpa-2', 'elogio-1', 'elogio-2', 'elogio-3', 'erro', 'erro-2', 'erro-3', 'fazendo-1', 'fazendo-2', 'fazendo-3', 'fome-1', 'fome-2', 'ganhei-1', 'ganhei-2', 'ganhei-3', 'gostou-1', 'gostou-2', 'gostou-3', 'idade-1', 'idade-2', 'namora-1', 'namora-2', 'namora-3', 'nao-1', 'nao-2', 'nao-entendi', 'nao-entendi-2', 'nao-entendi-3', 'nao-entendi-4', 'oi-1', 'oi-2', 'oi-3', 'papo-1', 'papo-2', 'pausar', 'pausar-2', 'pausar-3', 'pedido-1', 'pedido-2', 'pedido-3', 'pedido-4', 'pedido-5', 'pedido-negado', 'pedido-negado-2', 'pedido-negado-3', 'pedidos-seguidos-1', 'pedidos-seguidos-2', 'perdi-1', 'perdi-2', 'perdi-3', 'piada-1', 'piada-2', 'piada-3', 'piada-4', 'pular-1', 'pular-2', 'pular-3', 'pular-4', 'pular-5', 'pular-seguidos-1', 'pular-seguidos-2', 'que-musica-1', 'que-musica-2', 'quem-e-1', 'quem-e-2', 'quem-e-3', 'quieto-1', 'quieto-2', 'quieto-3', 'robo-1', 'robo-2', 'salve-1', 'salve-2', 'salve-3', 'seguidos-1', 'seguidos-2', 'seguidos-3', 'seguidos-4', 'sem-graca-1', 'sem-graca-2', 'sim-1', 'sim-2', 'sono-1', 'sono-2', 'tchau-1', 'tchau-2', 'tchau-3', 'te-amo-1', 'te-amo-2', 'te-amo-3', 'to-bem-1', 'to-bem-2', 'to-bem-3', 'to-mal-1', 'to-mal-2', 'to-mal-3', 'tocando-ja', 'tocando-ja-2', 'tocando-ja-3', 'tudo-bem-1', 'tudo-bem-2', 'tudo-bem-3', 'valeu-1', 'valeu-2', 'valeu-3', 'voltar', 'voltar-2', 'voltar-3', 'volume-mais', 'volume-mais-2', 'volume-mais-3', 'volume-menos', 'volume-menos-2', 'volume-menos-3', 'volume-seguidos', 'xingou-1', 'xingou-2', 'xingou-3', 'xingou-4'],
  raquel: ['bloquear-2', 'bloquear-3', 'bloquear', 'canta-1', 'canta-2', 'canta-3', 'chamou-2', 'chamou-3', 'chamou-4', 'chamou', 'continuar-2', 'continuar-3', 'continuar', 'desculpa-1', 'desculpa-2', 'elogio-1', 'elogio-2', 'elogio-3', 'erro-2', 'erro-3', 'erro', 'fazendo-1', 'fazendo-2', 'fazendo-3', 'fome-1', 'fome-2', 'ganhei-1', 'ganhei-2', 'ganhei-3', 'gostou-1', 'gostou-2', 'gostou-3', 'idade-1', 'idade-2', 'namora-1', 'namora-2', 'namora-3', 'nao-1', 'nao-2', 'nao-entendi-2', 'nao-entendi-3', 'nao-entendi-4', 'nao-entendi', 'oi-1', 'oi-2', 'oi-3', 'papo-1', 'papo-2', 'pausar-2', 'pausar-3', 'pausar', 'pedido-1', 'pedido-2', 'pedido-3', 'pedido-4', 'pedido-5', 'pedido-negado-2', 'pedido-negado-3', 'pedido-negado', 'pedidos-seguidos-1', 'pedidos-seguidos-2', 'perdi-1', 'perdi-2', 'perdi-3', 'piada-1', 'piada-2', 'piada-3', 'piada-4', 'pular-1', 'pular-2', 'pular-3', 'pular-4', 'pular-5', 'pular-seguidos-1', 'pular-seguidos-2', 'que-musica-1', 'que-musica-2', 'quem-e-1', 'quem-e-2', 'quem-e-3', 'quieto-1', 'quieto-2', 'quieto-3', 'robo-1', 'robo-2', 'salve-1', 'salve-2', 'salve-3', 'seguidos-1', 'seguidos-2', 'seguidos-3', 'seguidos-4', 'sem-graca-1', 'sem-graca-2', 'sim-1', 'sim-2', 'sono-1', 'sono-2', 'tchau-1', 'tchau-2', 'tchau-3', 'te-amo-1', 'te-amo-2', 'te-amo-3', 'to-bem-1', 'to-bem-2', 'to-bem-3', 'to-mal-1', 'to-mal-2', 'to-mal-3', 'tocando-ja-2', 'tocando-ja-3', 'tocando-ja', 'tudo-bem-1', 'tudo-bem-2', 'tudo-bem-3', 'valeu-1', 'valeu-2', 'valeu-3', 'voltar-2', 'voltar-3', 'voltar', 'volume-mais-2', 'volume-mais-3', 'volume-mais', 'volume-menos-2', 'volume-menos-3', 'volume-menos', 'volume-seguidos', 'xingou-1', 'xingou-2', 'xingou-3', 'xingou-4'],
  fernando: ['bloquear-2', 'bloquear-3', 'bloquear', 'canta-1', 'canta-2', 'canta-3', 'chamou-2', 'chamou-3', 'chamou-4', 'chamou', 'continuar-2', 'continuar-3', 'continuar', 'desculpa-1', 'desculpa-2', 'elogio-1', 'elogio-2', 'elogio-3', 'erro-2', 'erro-3', 'erro', 'fazendo-1', 'fazendo-2', 'fazendo-3', 'fome-1', 'fome-2', 'ganhei-1', 'ganhei-2', 'ganhei-3', 'gostou-1', 'gostou-2', 'gostou-3', 'idade-1', 'idade-2', 'namora-1', 'namora-2', 'namora-3', 'nao-1', 'nao-2', 'nao-entendi-2', 'nao-entendi-3', 'nao-entendi-4', 'nao-entendi', 'oi-1', 'oi-2', 'oi-3', 'papo-1', 'papo-2', 'pausar-2', 'pausar-3', 'pausar', 'pedido-1', 'pedido-2', 'pedido-3', 'pedido-4', 'pedido-5', 'pedido-negado-2', 'pedido-negado-3', 'pedido-negado', 'pedidos-seguidos-1', 'pedidos-seguidos-2', 'perdi-1', 'perdi-2', 'perdi-3', 'piada-1', 'piada-2', 'piada-3', 'piada-4', 'pular-1', 'pular-2', 'pular-3', 'pular-4', 'pular-5', 'pular-seguidos-1', 'pular-seguidos-2', 'que-musica-1', 'que-musica-2', 'quem-e-1', 'quem-e-2', 'quem-e-3', 'quieto-1', 'quieto-2', 'quieto-3', 'robo-1', 'robo-2', 'salve-1', 'salve-2', 'salve-3', 'seguidos-1', 'seguidos-2', 'seguidos-3', 'seguidos-4', 'sem-graca-1', 'sem-graca-2', 'sim-1', 'sim-2', 'sono-1', 'sono-2', 'tchau-1', 'tchau-2', 'tchau-3', 'te-amo-1', 'te-amo-2', 'te-amo-3', 'to-bem-1', 'to-bem-2', 'to-bem-3', 'to-mal-1', 'to-mal-2', 'to-mal-3', 'tocando-ja-2', 'tocando-ja-3', 'tocando-ja', 'tudo-bem-1', 'tudo-bem-2', 'tudo-bem-3', 'valeu-1', 'valeu-2', 'valeu-3', 'voltar-2', 'voltar-3', 'voltar', 'volume-mais-2', 'volume-mais-3', 'volume-mais', 'volume-menos-2', 'volume-menos-3', 'volume-menos', 'volume-seguidos', 'xingou-1', 'xingou-2', 'xingou-3', 'xingou-4'],
};
/** a voice the streamer can choose: one of these, or one recorded on the site (its id is then a uuid) */
export interface DjVoiceOption { id: string; name: string; description: string; lines: number }

/** who in the chat can talk to him, when the streamer lets the chat talk */
export const DJ_CHAT_WHO = { everyone: 'Todo mundo', subscribers: 'Inscritos, VIPs e moderadores', moderators: 'Só moderadores' } as const;
/** The DJ answers the streamer's voice. The chat is off unless asked for: songs it adds or skips (chatMusic), and talk with "!dj ..." (chat), both far apart: with a busy chat he would never stop talking */
export const DjSettingsSchema = z.object({ enabled: z.boolean(), volume: z.number().int().min(0).max(100), voice: z.string().regex(/^[a-z0-9-]{1,40}$/).default('jamaica'),
  chatMusic: z.boolean().default(false), chat: z.boolean().default(false), chatWho: z.enum(['everyone', 'subscribers', 'moderators']).default('everyone'), chatEverySec: z.number().int().min(30).max(600).default(60) }).strict();
export type DjSettings = z.infer<typeof DjSettingsSchema>;
export const DEFAULT_DJ: DjSettings = { enabled: false, volume: 80, voice: 'jamaica', chatMusic: false, chat: false, chatWho: 'everyone', chatEverySec: 60 };
