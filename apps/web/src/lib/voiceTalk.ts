import type { DjTalkMoment } from '@kash/contracts';

// Small talk with the DJ. The whole sentence has to be one of these, so a song, an order or a talk with the chat is never taken for it.
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
const LEAD = '(?:(?:ei|o|oh|opa|ai|entao|cara|mano|meu|agora|mas|nossa|porra|caramba|por favor) )*';
const TAIL = '(?: (?:cara|mano|ai|ae|meu|irmao|parceiro|amigo|amiga|chefe|amor|gata|lindo|linda|hoje|ne|hein|viu|agora|demais|mesmo|ja|pra gente|pra galera|pra mim|por favor|so|um pouco|pro chat|pra caralho|pra caramba))*';
const say = (body: string) => new RegExp(`^${LEAD}(?:${body})${TAIL}$`);
const YOU = '(?:voce|ce|tu)', IS = '(?:e|eh|esta|ta|es)';

const TALK: [DjTalkMoment, RegExp][] = [
  ['talkQuiet', say(`cala(?: a)? boca|cale a boca|fica quiet[oa]|fique quiet[oa]|quiet[oa]|silencio|(?:para|pare) de falar(?: tanto| muito)?|chega de (?:papo|falar)|${YOU} fala (?:demais|muito)`)],
  ['talkBadJoke', say(`(?:que )?(?:piada )?(?:sem graca|ruim essa|horrivel essa)|essa (?:piada )?(?:foi|e) (?:ruim|horrivel|pessima|sem graca|muito ruim)|(?:que )?piada (?:ruim|horrivel|pessima|velha)|nao teve graca`)],
  ['talkJoke', say(`(?:me )?(?:conta|conte|contar|fala|fale|solta|solte|manda|mande|sabe|quero)(?: (?:ai|ae|me|contar|ouvir|pra gente|pra mim))* (?:uma |outra |mais uma )?(?:outra )?piada(?: (?:boa|nova|ruim))?|(?:outra|mais uma) piada|quero ouvir (?:uma|outra) piada(?: sua)?|me faz (?:rir|dar risada)`)],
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

// Said to the DJ by name and nothing above fits: what the sentence is about, whatever the words around it. The first that fits wins, so the order matters.
const ABOUT: [DjTalkMoment, RegExp][] = ([
  ['talkQuiet', `\\bcala (?:a |essa |sua |a sua )?boca|\\bfecha (?:a|essa) (?:boca|matraca)|\\b(?:fica|fique|ficar) (?:\\w+ )?quiet|\\bpara(?:r)? de falar|${YOU} (?:\\w+ )?fala(?:ndo)? (?:muito|demais)|\\bsilencio\\b`],
  ['talkBadJoke', 'piada.*(?:ruim|sem graca|horrivel|pessima|fraca|velha|nao teve graca)|(?:ruim|horrivel|pessima|sem graca).*piada|nao (?:gostei|curti) d(?:a|essa) piada|nao teve graca'],
  ['talkJoke', '\\bpiada|\\b(?:conta|fala|diz)\\b.*engracad|me (?:faz|fazer) rir'],
  ['talkWho', `quem (?:e que |que )?(?:e|eh) (?:que e )?${YOU}\\b|\\b(?:seu|teu) nome|\\b${YOU} se chama|se apresent|\\bfal(?:a|e|ar) (?:\\w+ ){0,3}(?:de|sobre) ${YOU}\\b|que (?:e que )?${YOU} (?:sabe|consegue) fazer`],
  ['talkSong', '\\bnome d(?:a|essa|esta|esse|o) (?:musica|som)|\\b(?:que|qual) (?:e )?(?:a |essa |o )?(?:musica|som) (?:e|eh|que|ta|essa|esse)\\b|\\bquem (?:\\w+ ){0,3}(?:canta|cantando)|\\bde quem (?:e|eh) (?:essa|esse|a|o) (?:musica|som)|(?:musica|som) (?:e|eh) de quem|\\bque (?:ta|esta) tocando'],
  ['talkChat', '\\b(?:manda|mande|da|de|fala|fale|diz|deseja|cumprimenta|conversa)\\b.*\\b(?:chat|galera|pessoal|povo|live|turma)\\b'],
  ['talkLove', `\\bte (?:amo|adoro)|\\b(?:amo|adoro) (?:muito |demais )?${YOU}\\b|\\b(?:casa|casar|namora|namorar|ficar|sair) comigo|\\bbeij(?:o|inho)|apaixonad|\\bgost(?:o|a) (?:muito |demais )?de (?:${YOU}|mim)\\b`],
  ['talkSingle', `(?:\\b${YOU}\\b.*|^(?:mas )?(?:tem|ta|esta) (?:\\w+ )?)\\b(?:namorad[oa]|namorando|namora|solteir[oa]|casad[oa]|marido)\\b`],
  ['talkAge', `\\bquantos an(?:os|inhos)\\b.*\\b${YOU}\\b|\\b${YOU}\\b.*\\bquantos an(?:os|inhos)|\\b(?:sua|tua) idade`],
  ['talkDoing', `\\b${YOU} (?:ta|esta|anda|tava)\\b.*fazendo|\\b(?:ta|esta) fazendo o que|\\b${YOU}\\b(?! nao).*\\bme (?:ouvindo|escutando|ouve|escuta|ouvir|escutar)\\b|\\b(?:ta|esta) me (?:ouvindo|escutando)|\\b${YOU} (?:ta|esta) (?:ai|online|ligad[oa]|acordad[oa])\\b`],
  ['talkLikes', `(?:musica|banda|cantor|cantora) (?:favorita|preferida|favorito|preferido)|(?:\\b${YOU}\\b.*|^(?:mas )?(?:ta |esta )?)\\b(?:gost(?:a|ou|ando)|curt(?:e|iu|indo))(?: (?:d?ess[ae]|disso|isso|da|do|de|a|o|muito|mais|som|musica|ai|aqui|ne|tambem))*$|\\bach(?:a|ou|ando)\\b.*\\b(?:musica|som|dessa|disso)\\b|\\b(?:musica|som) (?:e|eh|ta) (?:muito )?(?:boa|bom|top|braba|brabo)`],
  ['talkPraise', `\\b${YOU}\\b.*\\bgente (?:boa|fina)`],
  ['talkHuman', `\\b${YOU}\\b(?: \\w+){0,2} (?:e|eh|es)\\b.*\\b(?:robo|ia|inteligencia artificial|human[oa]|de verdade|pessoa|gente|maquina|gravacao)\\b`],
  ['talkHow', `\\bcomo (?:que |e que )?(?:foi|ta|esta|vai|anda|vao|tao)\\b.*\\b(?:${YOU}|contigo|dia|coisas|vida)\\b|\\bcomo (?:que |e que )?${YOU} (?:ta|esta|vai|anda|se sente)|\\btudo (?:bem|bom|certo|joia|tranquilo|em paz)\\b|(?:^|\\b${YOU} )(?:ta|esta) (?:tudo )?(?:bem|de boa|tranquil[oa])\\b`],
  ['talkSing', `^(?:\\w+ )?cant(?:a|e|ar)\\b|\\b${YOU}\\b.*\\bcant(?:a|ar)\\b|\\bsolta a voz`],
  ['talkSorry', '\\bdesculp|\\bperdao\\b|\\bme perdoa|\\bfoi mal\\b'],
  ['talkSleep', '\\bsono\\b|\\b(?:vou|preciso|quero) (?:ir )?dormir|\\b(?:to|estou) (?:\\w+ )?cansad'],
  ['talkFood', '\\bfome\\b|\\b(?:vou|preciso|quero) (?:\\w+ )?(?:comer|jantar|almocar|lanchar)\\b'],
  ['talkBye', '\\btchau\\b|\\bate (?:mais|amanha|logo|a proxima|depois)\\b|\\b(?:vou|to|estou) (?:\\w+ )?(?:indo|embora|saindo|vazar|vazando)\\b|\\bvou (?:encerrar|terminar|acabar|desligar|fechar)(?: (?:a live|aqui|tudo|agora))*$'],
  ['talkBad', '\\b(?:to|estou|fiquei) (?:\\w+ ){0,2}(?:mal|triste|chatead|put[oa]\\b|estressad|bolad|irritad|raiva|nervos|desanimad|pra baixo)|\\bnao (?:to|estou) (?:\\w+ ){0,2}(?:bem|legal|feliz|tranquil)|\\bdia (?:foi|ta|esta) (?:\\w+ ){0,2}(?:ruim|pessimo|horrivel|merda|dificil)'],
  ['talkGood', '\\b(?:to|estou|fiquei) (?:\\w+ ){0,2}(?:bem|otim|feliz|tranquil|de boa|na paz|animad|content)|\\bdia (?:foi|ta|esta) (?:\\w+ )?(?:bom|otimo|legal)'],
  ['talkThanks', '\\bo?brigad|\\bvaleu\\b|\\bagradec|\\bagradeco|\\btamo junto'],
  ['talkInsult', `(?:\\b(?:${YOU}|seu|que dj|sua voz)\\b)(?!.*\\bnao (?:e|eh|ta|esta)\\b).*\\b(?:burr[oa]|chat[oa]|idiota|ruim|pessim[oa]|lixo|inutil|lerd[oa]|surd[oa]|maluc[oa]|doid[oa]|fei[oa]|otari[oa]|pregui[cç]os[oa]|horrivel)\\b|\\b${YOU} nao (?:\\w+ )?(?:entende|serve|presta|sabe|escuta|ouve)|\\bvai (?:se|tomar no|a merda)\\b|\\bodeio ${YOU}|\\bnao gosto de ${YOU}`],
  ['talkPraise', `(?:\\b(?:${YOU}|que dj|que voz|sua voz)\\b)(?!.*\\bnao (?:e|eh|ta|esta)\\b).*\\b(?:brab[oa]|bom|boa|melhor|fera|top|incrivel|sensacional|maravilhos[oa]|lind[oa]|gostos[oa]|genio|inteligente|engracad[oa]|legal|demais|foda|bonit[oa]|show|perfeit[oa])\\b|\\bgostei (?:muito )?(?:de ${YOU}|da sua)|\\bmandou (?:\\w+ )?bem|\\bparabens|\\bessa foi (?:muito )?boa`],
  ['talkWon', '\\b(?:ganhei|ganhamos|venci|vencemos|consegui|conseguimos|matei|matamos)\\b|\\bacab(?:ei|amos) de (?:ganhar|vencer|matar)|\\b(?:viu|olha)\\b.*\\b(?:jogada|eu fiz)\\b'],
  ['talkLost', '\\b(?:perdi|perdemos|morri|morremos|errei)\\b|\\bacab(?:ei|amos) de (?:perder|morrer)|\\bme mat(?:ou|aram)|\\bso (?:perco|morro)\\b|\\bque azar'],
  ['talkHello', '^(?:\\w+ )?(?:oi+|ola|opa|salve|alo|bom dia|boa tarde|boa noite|cheguei|voltei)\\b(?: \\w+){0,4}$|^(?:e ai|eai)(?: \\w+){0,3}$|^fala (?:ai|dj|meu|minha|mano|parceiro|comigo)(?: \\w+){0,2}$'],
] as [DjTalkMoment, string][]).map(([m, r]) => [m, new RegExp(r)]);
const LONG = 14;  // words: past this it is a story, not a talk with the DJ
export function parseTalkLoose(text: string): DjTalkMoment | null {
  const t = plain(text);
  return t.split(' ').length > LONG ? null : ABOUT.find(([, r]) => r.test(t))?.[0] ?? null;
}
