import type { DjTalkMoment } from '@kash/contracts';

// Small talk with the DJ. The whole sentence has to be one of these, so a song, an order or a talk with the chat is never taken for it.
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
const LEAD = '(?:(?:ei|o|oh|opa|ai|entao|cara|mano|meu|agora|mas|nossa|porra|caramba|por favor) )*';
const TAIL = '(?: (?:cara|mano|ai|ae|meu|irmao|parceiro|amigo|amiga|chefe|amor|gata|lindo|linda|hoje|ne|hein|viu|agora|demais|mesmo|ja|pra gente|pra galera|pra mim|por favor|so|pro chat|pra caralho|pra caramba))*';
const say = (body: string) => new RegExp(`^${LEAD}(?:${body})${TAIL}$`);
const YOU = '(?:voce|ce|tu)', IS = '(?:e|eh|esta|ta|es)';

const TALK: [DjTalkMoment, RegExp][] = [
  ['talkQuiet', say(`cala(?: a)? boca|cale a boca|fica quiet[oa]|fique quiet[oa]|quiet[oa]|silencio|para de falar|pare de falar|chega de (?:papo|falar)|${YOU} fala (?:demais|muito)`)],
  ['talkBadJoke', say(`(?:que )?(?:piada )?(?:sem graca|ruim essa|horrivel essa)|essa (?:piada )?(?:foi|e) (?:ruim|horrivel|pessima|sem graca|muito ruim)|(?:que )?piada (?:ruim|horrivel|pessima|velha)|nao teve graca`)],
  ['talkJoke', say(`(?:me )?(?:conta|conte|contar|fala|fale|solta|solte|manda|mande|sabe|quero)(?: (?:ai|ae|me|contar|ouvir|pra gente|pra mim))* (?:uma |outra |mais uma )?(?:outra )?piada(?: (?:boa|nova|ruim))?|(?:outra|mais uma) piada|me faz (?:rir|dar risada)`)],
  ['talkHow', say(`(?:e ai |oi |ola |fala )?(?:tudo (?:bem|bom|certo|em paz|joia|tranquilo)|beleza|como (?:e que )?(?:${YOU} )?(?:vai|ta|esta|anda)(?: ${YOU})?|como (?:e que )?vao as coisas|${YOU} ta bem|ta (?:tudo )?bem)(?: (?:com )?(?:voce|contigo|ai))?`)],
  ['talkHello', say('oi+|ola|e ai|eai|iae|salve|fala|fala (?:comigo|tu)|bom dia|boa tarde|boa noite|cheguei|voltei|hey|alo')],
  ['talkBye', say('tchau(?: tchau)?|ate (?:mais|amanha|logo|a proxima)|falou|to (?:indo|saindo|vazando)(?: embora| nessa)?|vou (?:embora|nessa|desligar|sair|encerrar(?: a live)?)|fui')],
  ['talkThanks', say('(?:muito )?obrigad[oa]|valeu|brigad[oa]|vlw|tamo junto|agradecid[oa]|gratidao')],
  ['talkLove', say(`(?:eu )?(?:te amo|amo ${YOU}|te adoro|gosto (?:muito )?de ${YOU}|to apaixonad[oa](?: por ${YOU})?)|(?:quer )?(?:casa|casar|namorar) comigo|(?:me )?(?:da|manda) um beijo`)],
  ['talkSingle', say(`${YOU} (?:namora|tem (?:namorad[oa]|marido|mulher)|${IS} (?:solteir[oa]|casad[oa])|${IS} namorando)`)],
  ['talkPraise', say(`(?:${YOU} )?(?:(?:e|eh|ta|foi) )?(?:muito |o |a |um |uma )?(?:brab[oa]|bom|boa|melhor(?: dj)?|fera|top|incrivel|sensacional|maravilhos[oa]|lind[oa]|gostos[oa]|genio|inteligente|engracad[oa]|legal)|${YOU} (?:manda|mandou) (?:muito )?bem|mandou (?:muito )?bem|arrasou|boa escolha|que voz (?:linda|bonita|gostosa)|parabens`)],
  ['talkInsult', say(`(?:(?:${YOU}|seu|sua) )?(?:(?:e|eh|ta) )?(?:muito |um |uma )?(?:burr[oa]|chat[oa]|idiota|ruim|pessim[oa]|lixo|inutil|lerd[oa]|doid[oa]|maluc[oa]|fei[oa]|otari[oa]|animal|pregui[cç]os[oa])|${YOU} nao (?:serve|presta|sabe)(?: (?:pra|para) nada| nada)?|vai (?:se (?:ferrar|lascar|foder)|tomar no cu|a merda)|(?:te )?odeio ${YOU}|te odeio`)],
  ['talkHuman', say(`${YOU} ${IS} (?:um |uma )?(?:robo|ia|humano|humana|real|de verdade|uma pessoa|inteligencia artificial|gravacao|maquina|uma voz de verdade)`)],
  ['talkWho', say(`quem (?:e|eh) ${YOU}|qual (?:e )?(?:o )?seu nome|como ${YOU} (?:se )?chama|se apresenta|quem (?:ta|esta) falando|o que ${YOU} (?:faz|sabe fazer)`)],
  ['talkAge', say(`(?:quantos|qual) (?:anos|e a sua idade|a sua idade|sua idade)(?: (?:${YOU} )?tem(?: ${YOU})?)?|${YOU} tem quantos anos`)],
  ['talkDoing', say(`(?:o )?que (?:e que |que )?${YOU} (?:ta|esta) fazendo|(?:ta|esta) fazendo o que|${YOU} ta fazendo o que|${YOU} ta (?:ai|acordad[oa]|me ouvindo|me escutando)|ta (?:ai|acordad[oa]|me ouvindo|me escutando)`)],
  ['talkSong', say('(?:que|qual) (?:(?:e )?(?:o )?nome (?:da |dessa |desta |desse |do )|(?:e )?(?:a |essa |esse |esta )?)?(?:musica|som)(?: (?:e essa|e esta|essa|ta tocando|que ta tocando|tocando))?|quem (?:canta|ta cantando)(?: (?:essa|isso|essa musica))?|(?:o )?que (?:ta|esta) tocando')],
  ['talkLikes', say(`${YOU} (?:gosta|gostou|curte|curtiu)(?: (?:disso|dessa|dessa musica|da musica|desse som|essa|essa musica))?|(?:gostou|curtiu|o que (?:${YOU} )?(?:acha|achou|ta achando))(?: (?:disso|dessa|dessa musica|da musica|desse som|essa))?|(?:essa|a) musica (?:e|ta) boa`)],
  ['talkChat', say('(?:manda|mande|da|de|fala|fale)(?: um)? (?:salve|oi|ola|alo|boa noite|bom dia|boa tarde|beijo|abraco)?(?: ?(?:pro|pra|para o|para a|com o|com a|ao) (?:chat|galera|pessoal|povo|live|turma))')],
  ['talkSing', say(`(?:canta|cante|cantar|canta (?:uma|alguma coisa)|canta uma musica|${YOU} (?:sabe cantar|canta)|solta a voz)`)],
  ['talkWon', say('(?:eu |a gente |nos )?(?:ganhei|ganhamos|venci|vencemos|consegui|conseguimos)|vitoria|(?:eu )?(?:sou|fui) (?:brabo|foda|o melhor)|viu (?:essa|isso)(?: jogada)?|olha essa jogada')],
  ['talkLost', say('(?:eu |a gente |nos )?(?:perdi|perdemos|morri|morremos|me mataram|me matou|errei|cai|bati o carro|bati)(?: de novo)?|(?:eu )?(?:sou|to) (?:muito )?(?:ruim|horrivel)(?: nisso| nesse jogo)?|que azar')],
  ['talkFood', say('(?:eu )?(?:to|estou)(?: com| morrendo de) (?:muita )?fome|(?:eu )?vou (?:comer|jantar|almocar|lanchar)|que fome|bateu (?:uma |a )?fome')],
  ['talkSleep', say('(?:eu )?(?:to|estou)(?: com| morrendo de| cheio de) (?:muito )?sono|(?:eu )?vou dormir|que sono|(?:eu )?(?:to|estou) (?:muito )?cansad[oa]')],
  ['talkSorry', say('(?:me )?(?:desculpa|desculpe|perdoa|perdao)|foi mal|mal ai')],
  ['talkBad', say('(?:eu )?(?:to|estou|nao to|nao estou) (?:muito |meio )?(?:mal|triste|pra baixo|chatead[oa]|put[oa]|estressad[oa]|(?:muito )?bem nao|bolad[oa]|legal nao)|nao (?:to|estou) (?:muito )?(?:bem|legal)|(?:meu )?dia (?:foi|ta) (?:ruim|pessimo|horrivel)')],
  ['talkGood', say('(?:eu )?(?:to|estou) (?:muito |super )?(?:bem|otim[oa]|feliz|tranquil[oa]|de boa|na paz|animad[oa])|(?:eu )?(?:to|estou) tambem')],
];
// only after the DJ asked something: on its own, "sim" can be for anybody
const ANSWER: [DjTalkMoment, RegExp][] = [
  ['talkGood', say('(?:tudo |muito |mais ou menos )?(?:bem|otim[oa]|certo|tranquilo|beleza|joia|bom|de boa|na paz|suave)(?: (?:tambem|gracas a deus|e voce|e ai))*|tudo (?:tambem|sim)')],
  ['talkBad', say('(?:muito |meio )?(?:mal|ruim|pessim[oa]|triste|cansad[oa])|nada bem|mais ou menos|nao muito(?: bem)?')],
  ['talkYes', say('sim|claro|com certeza|quero|to sim|bora|pode ser|talvez|uhum|aham|isso')],
  ['talkNo', say('nao|claro que nao|nunca|jamais|nao quero|to nao|de jeito nenhum|nem um pouco|nada')],
];
export function parseTalk(text: string, answering = false): DjTalkMoment | null {
  const t = plain(text);
  return (answering ? [...ANSWER, ...TALK] : TALK).find(([, r]) => r.test(t))?.[0] ?? null;
}
