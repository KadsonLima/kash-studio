import { DJ_LINES, type DjMoment } from '@kash/contracts';
import texts from './falas.json';

/** when the DJ says each line, for who records it */
export const WHEN: Record<DjMoment, string> = {
  request: 'Quando pedem uma música', requestNow: 'Quando a música toca na hora', requestRefused: 'Quando não dá para tocar', skip: 'Quando você pula', back: 'Quando você volta a música',
  pause: 'Quando você pausa', resume: 'Quando você continua', volumeUp: 'Quando você aumenta', volumeDown: 'Quando você abaixa', block: 'Quando você bloqueia a música', called: 'Quando você diz só "DJ"',
  notUnderstood: 'Quando ele não entende', failed: 'Quando dá erro', manyRequests: 'Vários pedidos seguidos', manySkips: 'Vários pulos seguidos', manyVolume: 'Mexendo muito no volume', many: 'Muitos comandos seguidos',
  talkHello: '"DJ, e aí?"', talkHow: '"DJ, tudo bem?"', talkGood: 'Quando você diz que está bem', talkBad: 'Quando você diz que está mal', talkThanks: '"Valeu, DJ"', talkPraise: '"DJ, você é brabo"', talkLove: '"DJ, te amo"',
  talkInsult: '"DJ, você é burro"', talkQuiet: '"DJ, fica quieto"', talkJoke: '"DJ, conta uma piada"', talkBadJoke: '"DJ, que piada ruim"', talkWho: '"DJ, quem é você?"', talkAge: '"DJ, quantos anos você tem?"',
  talkDoing: '"DJ, o que você tá fazendo?"', talkSong: '"DJ, que música é essa?"', talkLikes: '"DJ, gostou dessa?"', talkChat: '"DJ, manda um salve pro chat"', talkSing: '"DJ, canta aí"', talkLost: '"DJ, perdi"', talkWon: '"DJ, ganhei"',
  talkFood: '"DJ, tô com fome"', talkSleep: '"DJ, tô com sono"', talkSorry: '"DJ, foi mal"', talkBye: '"Tchau, DJ"', talkSingle: '"DJ, você namora?"', talkHuman: '"DJ, você é um robô?"', talkYes: 'Quando você responde "sim"', talkNo: 'Quando você responde "não"', manyTalk: 'Quando você conversa demais',
};
export const textOf = (line: string) => (texts as Record<string, { jamaica: string }>)[line]?.jamaica ?? line;
const moments = Object.keys(DJ_LINES) as DjMoment[], talk = (m: DjMoment) => m.startsWith('talk') || m === 'manyTalk';
export const PARTS = [{ title: 'Comandos', moments: moments.filter(m => !talk(m)) }, { title: 'Conversa', moments: moments.filter(talk) }];
export const ALL_LINES = Object.values(DJ_LINES).flat() as string[];
