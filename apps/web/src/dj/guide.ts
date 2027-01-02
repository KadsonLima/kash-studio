import { DJ_BUILT_IN, DJ_LINES, type DjMoment, type DjTalkMoment, type DjVoice, type DjVoiceOption } from '@kash/contracts';
import texts from '../recorder/falas.json';

/** what the page "Voz do DJ" teaches. A test says every sentence to the real parsers, so the page cannot promise what does not work */
export interface Order { does: string; say: string[]; moments: DjMoment[]; note?: string }
export const ORDERS: Order[] = [
  { does: 'Pede uma música', say: ['toca Djavan Oceano', 'bota Evidências', 'quero ouvir Anitta'], moments: ['request', 'requestNow', 'requestRefused'], note: 'Ele muda a resposta se a música entra na fila, toca na hora ou não pode tocar.' },
  { does: 'Pula a música', say: ['pula', 'pular a música', 'próxima', 'passa essa música', 'troca', 'toca outra'], moments: ['skip'] },
  { does: 'Volta para a música anterior', say: ['volta', 'anterior'], moments: ['back'] },
  { does: 'Pausa', say: ['pausa', 'para'], moments: ['pause'] },
  { does: 'Continua de onde parou', say: ['continua', 'play', 'toca'], moments: ['resume'] },
  { does: 'Aumenta o volume', say: ['aumenta', 'sobe o som'], moments: ['volumeUp'] },
  { does: 'Diminui o volume', say: ['abaixa', 'diminui'], moments: ['volumeDown'] },
  { does: 'Coloca o volume no número que você disser', say: ['volume 40'], moments: ['volumeUp', 'volumeDown'], note: 'Se o volume já era esse, ele não fala.' },
  { does: 'Bloqueia a música que está tocando', say: ['bloqueia', 'bane essa'], moments: ['block'] },
  { does: 'Volta 10 segundos', say: ['retrocede', 'volta 10 segundos'], moments: [] },
  { does: 'Avança 10 segundos', say: ['avança', 'adianta'], moments: [] },
];

export const TALKS: { about: string; say: string[]; moment: DjTalkMoment }[] = [
  { about: 'Cumprimentar', say: ['e aí', 'bom dia'], moment: 'talkHello' },
  { about: 'Perguntar como ele está', say: ['tudo bem?', 'como você tá?'], moment: 'talkHow' },
  { about: 'Dizer que está bem', say: ['tô bem', 'tô feliz'], moment: 'talkGood' },
  { about: 'Dizer que está mal', say: ['tô triste', 'tô estressado'], moment: 'talkBad' },
  { about: 'Agradecer', say: ['valeu', 'obrigado'], moment: 'talkThanks' },
  { about: 'Elogiar', say: ['você é brabo', 'mandou bem'], moment: 'talkPraise' },
  { about: 'Se declarar', say: ['te amo', 'casa comigo'], moment: 'talkLove' },
  { about: 'Xingar', say: ['você é burro', 'seu chato'], moment: 'talkInsult' },
  { about: 'Mandar ficar quieto', say: ['fica quieto', 'para de falar'], moment: 'talkQuiet' },
  { about: 'Pedir uma piada', say: ['conta uma piada', 'outra piada'], moment: 'talkJoke' },
  { about: 'Reclamar da piada', say: ['que piada ruim', 'sem graça'], moment: 'talkBadJoke' },
  { about: 'Perguntar quem ele é', say: ['quem é você?', 'qual seu nome?'], moment: 'talkWho' },
  { about: 'Perguntar a idade', say: ['quantos anos você tem?'], moment: 'talkAge' },
  { about: 'Ver se ele está aí', say: ['tá me ouvindo?', 'o que você tá fazendo?'], moment: 'talkDoing' },
  { about: 'Perguntar da música', say: ['que música é essa?', 'quem canta essa música?'], moment: 'talkSong' },
  { about: 'Perguntar se ele gostou', say: ['gostou dessa?', 'você curte essa música?'], moment: 'talkLikes' },
  { about: 'Mandar um salve', say: ['manda um salve pro chat', 'dá oi pra galera'], moment: 'talkChat' },
  { about: 'Pedir para cantar', say: ['canta aí', 'solta a voz'], moment: 'talkSing' },
  { about: 'Contar que ganhou', say: ['ganhei', 'vencemos'], moment: 'talkWon' },
  { about: 'Contar que perdeu', say: ['perdi', 'morri de novo'], moment: 'talkLost' },
  { about: 'Dizer que está com fome', say: ['tô com fome', 'vou jantar'], moment: 'talkFood' },
  { about: 'Dizer que está com sono', say: ['tô com sono', 'vou dormir'], moment: 'talkSleep' },
  { about: 'Pedir desculpa', say: ['foi mal', 'desculpa'], moment: 'talkSorry' },
  { about: 'Perguntar se ele namora', say: ['você namora?', 'você é solteiro?'], moment: 'talkSingle' },
  { about: 'Perguntar se ele é um robô', say: ['você é um robô?', 'você é de verdade?'], moment: 'talkHuman' },
  { about: 'Se despedir', say: ['tchau', 'vou encerrar a live'], moment: 'talkBye' },
];

/** he also speaks without an order: what happened, and the line */
export const ALSO: { when: string; moment: DjMoment }[] = [
  { when: 'Você chama e não diz mais nada. Ele responde e espera 6 segundos pelo comando.', moment: 'called' },
  { when: 'Você chama, mas ele não entende o resto. Aí dá para repetir em até 8 segundos sem chamar de novo.', moment: 'notUnderstood' },
  { when: 'O comando dá erro e não é feito.', moment: 'failed' },
  { when: 'Você pede 3 músicas em menos de 40 segundos.', moment: 'manyRequests' },
  { when: 'Você pula 3 músicas em menos de 40 segundos.', moment: 'manySkips' },
  { when: 'Você mexe no volume 3 vezes em menos de 40 segundos.', moment: 'manyVolume' },
  { when: 'Você dá 5 comandos variados em menos de 40 segundos.', moment: 'many' },
  { when: 'Você puxa papo 7 vezes em um minuto e meio.', moment: 'manyTalk' },
];

/** what this voice can say, when we know it; null = a voice recorded on the site, or completed there */
export const knownLines = (voice: string, option?: DjVoiceOption): ReadonlySet<string> | null => {
  const ready = (DJ_BUILT_IN as Record<string, readonly string[]>)[voice];
  return ready && (!option || option.lines === ready.length) ? new Set(ready) : null;
};
/** an example of what he says at this moment; null = this voice has nothing for it and stays quiet */
export function exampleOf(moment: DjMoment, voice: string, have: ReadonlySet<string> | null): string | null {
  const line = (DJ_LINES[moment] as readonly string[]).find(l => !have || have.has(l));
  const t = line && (texts as Record<string, Partial<Record<DjVoice, string>>>)[line];
  return t ? t[voice as DjVoice] ?? t.jamaica ?? null : null;
}
