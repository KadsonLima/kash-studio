import { expect, it } from 'vitest';
import { DJ_TALK_MOMENTS } from '@kash/contracts';
import natural from './falas-naturais.json';
import { parseTalk, parseTalkLoose } from '../src/lib/voiceTalk.ts';
import { beforeWake, parseVoice } from '../src/lib/voiceCommands.ts';

const SAID: Record<string, string[]> = {
  talkHello: ['oi', 'Bom dia', 'boa noite', 'e aí', 'salve mano'],
  talkHow: ['tudo bem?', 'Tudo bem com você?', 'como você tá', 'como é que você tá hoje', 'oi tudo bem', 'beleza'],
  talkGood: ['tô bem', 'eu tô ótimo'], talkBad: ['tô triste', 'não tô bem', 'tô muito estressado'],
  talkThanks: ['valeu', 'muito obrigado', 'obrigada'], talkPraise: ['você é brabo', 'você é muito bom', 'mandou bem', 'boa'], talkLove: ['te amo', 'casa comigo', 'eu gosto de você'],
  talkInsult: ['você é burro', 'seu chato', 'você não serve pra nada', 'vai se ferrar'], talkQuiet: ['cala a boca', 'para de falar', 'fica quieto', 'você fala demais'],
  talkJoke: ['conta uma piada', 'me conta outra piada aí', 'sabe uma piada', 'solta uma piada'], talkBadJoke: ['que piada ruim', 'sem graça'],
  talkWho: ['quem é você', 'qual seu nome', 'qual é o seu nome'], talkAge: ['quantos anos você tem'], talkDoing: ['o que você tá fazendo', 'tá me ouvindo?', 'você tá aí'],
  talkSong: ['que música é essa', 'qual o nome dessa música', 'quem canta essa música', 'o que tá tocando'], talkLikes: ['você gosta dessa música', 'gostou', 'o que você acha dessa música'],
  talkChat: ['manda um salve pro chat', 'fala com o chat', 'dá oi pra galera'], talkSing: ['canta uma música', 'canta aí'],
  talkLost: ['perdi', 'morri de novo', 'perdemos'], talkWon: ['ganhei', 'vencemos'], talkFood: ['tô com fome'], talkSleep: ['tô com sono', 'vou dormir'],
  talkSorry: ['desculpa', 'foi mal'], talkBye: ['tchau', 'até amanhã', 'vou embora'], talkSingle: ['você namora', 'você é solteira'], talkHuman: ['você é um robô', 'você é uma IA'],
};
it('understands small talk said in many ways', () => {
  for (const [moment, list] of Object.entries(SAID)) for (const s of list) expect([s, parseTalk(s)]).toEqual([s, moment]);
  expect([...Object.keys(SAID), 'talkYes', 'talkNo'].sort()).toEqual([...DJ_TALK_MOMENTS].sort());
});
it('orders, songs and talk with other people are left alone', () => {
  for (const s of ['pula', 'pausa', 'volume 40', 'toca Bom Dia', 'toca Te Amo do Zezé', 'bota piada do Ary Toledo', 'canta pra mim essa do Djavan no youtube', 'bloqueia', 'continua', 'sim', 'não', 'hoje eu perdi o ônibus de manhã', 'valeu pelo sub Nando', '']) expect([s, parseTalk(s)]).toEqual([s, null]);
  expect(parseVoice('toca Bom Dia')).toEqual({ type: 'request', text: 'Bom Dia' });
});
it('short answers count only after a question', () => {
  for (const [s, m] of [['sim', 'talkYes'], ['não', 'talkNo'], ['tudo bem', 'talkGood'], ['mais ou menos', 'talkBad'], ['tô bem e você', null], ['quem é você', 'talkWho']] as const) if (m) expect([s, parseTalk(s, true)]).toEqual([s, m]);
});
it('hears what came before the name', () => {
  expect(beforeWake('valeu, DJ!', 'DJ')).toBe('valeu,'); expect(beforeWake('bom dia Jarvis', 'Jarbas')).toBe('bom dia'); expect(beforeWake('DJ', 'DJ')).toBe(''); expect(beforeWake('o DJ chegou', 'DJ')).toBe('');
});

it('natural sentences said to him by name: the same order as hear() uses', () => {
  const got = (s: string) => { const small = parseTalk(s); if (small) return small; const c = parseVoice(s); return c ? `CMD ${c.type === 'shortcut' ? c.action : c.type}` : parseTalkLoose(s) ?? 'NADA'; };
  for (const [want, list] of Object.entries(natural)) for (const s of list) expect([s, got(s)]).toEqual([s, want]);
});
