import type { VoiceCommand } from './voiceCommands.ts';

// The many ways of asking for the same thing. Each one is the whole sentence (without accents, greetings and "por favor"),
// so a song or a talk with somebody else is not taken for an order.
const NOUN = '(?:musicas?|musiquinha|som|sonzinho|faixa|porra|merda|porcaria|bosta|desgraca|caralho|coisa|troco|bagulho|parada|negocio|essa|esse|isso|isto|dessa|desse|disso|nessa|nisso|tudo|ela|aqui)';
/** "essa música", "dessa porra", "a música toda" */
const IT = `(?:(?:(?:a|o|as|de|da|do|em|na|no|com|essa|esse|dessa|desse|nessa|nesse|esta|minha|toda|mais) )*${NOUN}(?: (?:toda|inteira|ai|aqui|logo))*)`;
const SOUND = '(?:(?:(?:a|o|as|de|da|do|essa|esse|dessa|desse|no|na) )*(?:volume|som|musica|altura|audio|isso|essa|esse|tudo|porra))';
const BIT = '(?:so |mais |bem |so mais )*(?:um pouco|um pouquinho|pouquinho|um tiquinho|um tico|uns segundos|uns segundinhos|alguns segundos|\\d+ (?:segundos?|segundinhos?|seg|s))';
const PUT = '(?:deixa|deixe|deixar|coloca|coloque|colocar|bota|bote|botar|poe|ponha|por|mete)';
const SKIP = '(?:pula|pule|pular|pulasse|passa|passe|passar|passasse|troca|troque|trocar|trocasse|muda|mude|mudar|mudasse|tira|tire|tirar|tirasse|skip|skipa|skipar|esquipa|esquipar)';
const UP = '(?:aumenta|aumente|aumentar|aumentasse|sobe|suba|subir|levanta|levante|levantar|ergue)', DOWN = '(?:abaixa|abaixe|abaixar|abaixasse|baixa|baixe|baixar|diminui|diminua|diminuir|diminuisse|reduz|reduza|reduzir)';
const MORE = '(?:mais|um pouco|um pouquinho|pouquinho|so|bem|bastante|muito)';
const IS = '(?:ta|esta|tao|ficou|fica)', HOW = '(?:muito|bem|meio|tao|super|mais|um pouco)';
const LOW = '(?:baix(?:o|a|inho|inha))', LOUD = '(?:alt(?:o|a|ao|inho|inha)|estourando|estourad[oa]|gritando|berrando)', TOO = '(?: (?:demais|pra caramba|pra caralho|pra porra|ne))*';
const HEAR = '(?:ouvindo|escutando|ouvir|escutar|ouco|escuto)';

const whole = (...list: string[]) => new RegExp(`^(?:${list.join('|')})$`);
const PHRASES: [VoiceCommand, RegExp][] = [
  [{ type: 'block' }, whole(
    `(?:nunca mais|nao) (?:toca|toque|bota|coloca|quero ouvir|quero escutar) (?:mais )?${IT}(?: nunca)? mais`, `nunca mais (?:\\w+ ){1,2}${IT}`, `nao (?:toca|toque) mais ${IT}`, `nao (?:toca|quero(?: mais)? (?:ouvir|escutar)) ${IT} nunca mais`,
    `(?:bloqueia|bloqueie|bloquear|bane|bana|banir|proibe|proiba|proibir)(?: ${IT})*`, `${IT} (?:ta |esta )?(?:proibida|banida|bloqueada)`)],
  [{ type: 'volume', value: 100 }, whole(`(?:(?:${PUT}|${UP}) )?(?:${SOUND} )?(?:(?:no|pro|ate o|ao) )?(?:maximo|talo)`)],
  [{ type: 'volume', value: 50 }, whole(`(?:(?:${PUT}|${UP}|${DOWN}) )?(?:${SOUND} )?(?:na|pela|pra|ate a) metade`, `metade do (?:volume|som)`)],
  [{ type: 'volume', value: 0 }, whole(`(?:muta|mute|mutar|silencia|silenciar|zera|zerar)(?: ${SOUND})*`, `(?:tira|tire|tirar) (?:o|todo o) (?:som|volume|audio)`, `${PUT} (?:${SOUND} )?(?:no )?(?:mudo|mute)`)],
  [{ type: 'shortcut', action: 'volumeUp' }, whole(
    `${UP}(?: (?:${SOUND}|${MORE}|no volume))*`, `(?:(?:${PUT}|da|quero) )?(?:um pouco )?mais (?:volume|som|altura)`, `(?:da|dar) uma (?:aumentada|levantada|subida)(?: (?:n[oa] |em )?${SOUND})?`,
    `(?:${SOUND} )?${IS} (?:${HOW} )*${LOW}${TOO}(?: ${SOUND})?`, `(?:${SOUND} )?(?:muito|mais pra) ${LOW}${TOO}`, `(?:${PUT} )?(?:${SOUND} )?(?:${MORE} )*mais (?:alto|alta|altinho)(?: ${MORE})*`, `${PUT} (?:${SOUND} )?(?:bem )?(?:alto|alta)`,
    `(?:(?:to |estou )?quase nao|nao|mal) (?:(?:to|estou|da pra|da para|consigo|tava) )?${HEAR}(?: (?:nada|direito|${SOUND}))*`)],
  [{ type: 'shortcut', action: 'volumeDown' }, whole(
    `${DOWN}(?: (?:${SOUND}|${MORE}|no volume))*`, `(?:(?:${PUT}|quero) )?menos (?:volume|som|altura)`, `(?:da|dar) uma (?:abaixada|diminuida|baixada|reduzida)(?: (?:n[oa] |em )?${SOUND})?`, `(?:tira|tire|tirar) ${MORE} (?:d[oe] )?(?:volume|som)`,
    `(?:${SOUND} )?${IS} (?:${HOW} )*${LOUD}${TOO}(?: ${SOUND})?`, `(?:${SOUND} )?muito ${LOUD}${TOO}`, `(?:${PUT} )?(?:${SOUND} )?(?:${MORE} )*mais ${LOW}(?: ${MORE})*`, `${PUT} (?:${SOUND} )?(?:bem )?${LOW}`)],
  [{ type: 'shortcut', action: 'forward' }, whole(
    `(?:pula|pule|pular|passa|passe|passar|vai|avanca|avance|avancar|adianta|adiante|adiantar)(?: ${IT})? ${BIT}(?: (?:pra|para) (?:frente|a frente)| d?${IT})?`, `(?:pula|pular|passa|passar) (?:a |essa )?(?:introducao|intro)`,
    `(?:avanca|avance|avancar|adianta|adiante|adiantar)(?: (?:${IT}|${MORE}))*`)],
  [{ type: 'shortcut', action: 'rewind' }, whole(
    `(?:volta|volte|voltar|retrocede|retroceda|retroceder|rebobina|rebobinar)(?: ${IT})? ${BIT}(?: (?:${IT}|(?:pra|para) tras))?`, `(?:retrocede|retroceda|retroceder|rebobina|rebobinar)(?: (?:${IT}|${MORE}))*`)],
  [{ type: 'resume' }, whole(
    `(?:liga|ligue|ligar|continua|continue|continuar|retoma|retome|retomar|solta|solte|soltar|despausa|despausar|libera|desmuta|desmutar|play)(?: ${IT})*`, `(?:segue|segue com|volta com|volta|voltar) (?:o |esse )(?:som|audio)`, `(?:volta|voltar|volte) com ${IT}`,
    `(?:volta|volte|voltar|continua|continuar|pode) a? ?(?:tocar|rodar)(?: ${IT})?`, `(?:volta|voltar) ${IT} a tocar`, `(?:continua|continuar|segue)(?: ${IT})? (?:tocando|de onde (?:parou|tava|estava))`,
    `(?:(?:tira|tire|tirar|sai)(?: ${IT})? d[ao]|sai d[ao]) (?:pausa|pause|mudo|mute)`, `(?:da|dar|mete|bota|coloca|aperta) (?:um |o )?play(?: ${IT})?`)],
  [{ type: 'pause' }, whole(
    `(?:pausa|pause|pausar|pausasse|para|pare|parar|parasse|segura|segure|segurar|desliga|desligue|desligar|interrompe|interromper|corta|cortar|congela|stop)(?: ${IT})*`, `(?:para|pare|parar) de tocar(?: ${IT})?`,
    `(?:da|dar|mete|bota|coloca) (?:um |uma |o )?(?:pause|pausa|stop|pausada|segurada|parada|paradinha|pausinha)(?: ${IT})?`)],
  [{ type: 'shortcut', action: 'back' }, whole(
    `(?:(?:volta|volte|voltar|retorna|toca|toque|tocar|bota|bote|botar|coloca|colocar|poe|quero|quero ouvir|ir|vai) )?(?:(?:pra|para|a|na|essa) )*(?:(?:musica|faixa|som) )?(?:anterior|passada|de antes|de tras|que (?:passou|tocou antes|tocou agora ha pouco|veio antes|(?:tava|estava) (?:tocando|antes|rolando)|(?:tava|estava) tocando antes))(?: de novo)?`,
    `(?:volta|volte|voltar|retorna)(?! aqui$)(?: (?:uma|pra tras|para tras|pra|para|aquela|${IT}))*(?: de novo)?`)],
  [{ type: 'shortcut', action: 'skip' }, whole(
    `${SKIP}(?: (?:logo|${IT}))*`, `(?:pulo|pulou|pulei|pulamos|pulando|pulha|bula|puxa|paula|skipou|skipando|(?:da|dar|mete) (?:um |uma )?(?:skip|pulo|pulada|passada|trocada))(?: ${IT})?`,
    `(?:(?:toca|toque|tocar|bota|bote|botar|coloca|colocar|poe|manda|mandar|quero|quero ouvir|queria|joga|${SKIP}|vai|ir|vamos|vamo|bora|segue|solta|roda) )?(?:logo )?(?:(?:pra|para|a|na|uma|por) )*(?:proxima|outra|seguinte|outro)(?: (?:musica|coisa|faixa|som))?`,
    `(?:passa|pula|vai|joga|toca|segue) (?:pra|para) frente`, `(?:chega|enjoei|cansei|(?:to|estou) (?:de saco cheio|cansad[oa]|enjoad[oa]|fart[oa])|ja deu)(?: ?(?:d[ea] )?${IT})`, `${IT} nao(?: ${SKIP})?`,
    `nao (?:quero|aguento|aguento mais|curto|suporto)(?: mais)?(?: (?:ouvir|escutar))?(?: mais)? ${IT}(?: mais)?`)],
];
/** what the listed ways of asking mean; null when the sentence is none of them */
export const phrase = (t: string): VoiceCommand | null => { const s = t.replace(/ (?:ai|ae)(?= )/g, ''); return PHRASES.find(([, r]) => r.test(t) || r.test(s))?.[0] ?? null; };

const UNITS = ['zero', 'um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const TENS = ['vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const NUMBER = new RegExp(`\\b(?:(cem)|(${TENS.join('|')})(?: e (${UNITS.slice(1, 10).join('|')}))?|(${UNITS.join('|')}))$`);
/** "deixa em oitenta", "volume cinquenta e cinco", "abaixa pra 30%". "aumenta em 10" is a bit louder, not 10 */
export function volumeAt(t: string): number | null {
  const end = t.replace(/(?:%| por ?cento)$/, '');
  const n = end.replace(NUMBER, (_, cem, ten, unit, one) => String(cem ? 100 : ten ? 20 + 10 * TENS.indexOf(ten) + Math.max(0, UNITS.indexOf(unit)) : UNITS.indexOf(one)));
  const m = new RegExp(`^(?:(?:(${UP}|${DOWN})|${PUT}|muda|mudar|quero) )?(${SOUND} )?(?:(em|no|na|a|ao|pra|para|ate|pro) )?(\\d{1,3})$`).exec(n);
  if (!m || (!m[2] && !m[3] && end === t) || (m[1] && m[3] === 'em') || (m[1] && !m[3] && !m[2])) return null;
  return Math.min(100, Number(m[4]));
}

/** "pula o muro", "abaixa a arma": the verb is ours, what comes after is not */
export const notMusic = (rest: string) => /^(?:(?:ai|la|logo|so) )*(?:aqui$|(?:o|a|os|as|um|uma|de|do|da|no|na|pro|pra|para|com|meu|minha|seu|sua|ele|ela) (?!(?:(?:a|o|de|essa|esse|minha|mim|gente|nos) ?)*(?:music|som\b|faixa|volume|altura|audio|proxima|outra|anterior|intro|refrao|parte|que\b|pouc|pouquinho|segund|frente|tras|essa|esse|isso|porra|merda|mim\b|gente\b|nos\b|\d|$)))/.test(rest);

// "essa música é chata, pula": the reason first and the order at the end
const ENDS = new RegExp(`^(.*?) ((?:${SKIP}|${UP}|${DOWN}|pausa|muta|bloqueia|bane|volta)(?: .*)?)$`);
export function endsWith(t: string): VoiceCommand | null {
  const m = ENDS.exec(t);
  if (!m || /(?:^| )(?:nao|nem|para de|sem)$/.test(m[1]) || !/\b(?:musica|som|volume|d?ess[ae]|disso|isso|alt[oa]|baix[oa]|baixinh[oa]|faixa|gritando|estourando|estourad[oa])\b/.test(t)) return null;
  return phrase(m[2]) ?? endsWith(m[2]);
}
/** "pausa aí que eu vou atender": the order first and the reason after it */
export const beforeReason = (t: string) => /^(.+?)(?: (?:ai|ae|logo))* (?:que|porque|pq|pois) (?:eu|ta|to|ja|nao|a|o|essa|esse|isso|vou|preciso|ele|ela|tem|e|eh)\b.*$/.exec(t)?.[1] ?? null;
