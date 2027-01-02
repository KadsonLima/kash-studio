import type { Shortcut, VoiceMessage } from '@kash/contracts';
import { beforeReason, endsWith, notMusic, phrase, volumeAt } from './voicePhrases.ts';

/** what a sentence asks for. Plain word matching: nothing here guesses */
export type VoiceCommand =
  | { type: 'request'; text: string }
  | { type: 'shortcut'; action: Exclude<Shortcut, 'toggle'> }
  | { type: 'pause' | 'resume' | 'block' }
  | { type: 'volume'; value: number }
  | { type: 'message'; say: string };

export const DEFAULT_WAKE = 'DJ';
// how the recognizer writes some words when they are spoken in Portuguese
const CLAUDE = ['cloud', 'clouds', 'claude', 'claud', 'klaud', 'clode', 'clodi', 'claudi', 'claudio', 'claudia', 'clau', 'clou de', 'clau de'];
const HEARD: Record<string, string[]> = { dj: ['dj', 'd j', 'deejay', 'dijei', 'di jei', 'de jei', 'dejota', 'djei', 'dejei', 'djay', 'dijay', 'de jay', 'di jay', 'dejay', 'digei', 'de gei', 'di gei'], kash: ['kash', 'cash', 'cache', 'kesh', 'quech'], jarbas: ['jarbas', 'jarba', 'jarbes', 'jarvas', 'jarvis'], cloud: CLAUDE, claude: CLAUDE, claudio: CLAUDE, claudia: CLAUDE };

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** the words with their plain form, so the song name keeps its accents */
const split = (s: string) => s.split(/\s+/).map(raw => ({ raw, w: plain(raw).replace(/[^\p{L}\p{N}%'&-]/gu, '') })).filter(x => x.w);
export const cleanWake = (s: string) => split(s).map(x => x.raw).join(' ').slice(0, 20);

/** what comes after the wake word: null when it was not said, '' when it came alone */
export function afterWake(text: string, wake: string, messages: readonly VoiceMessage[] = []): string | null {
  const words = split(text), name = split(wake).map(x => x.w).join(' ');
  if (!name) return null;
  // the last one with an order after it counts: "DJ... DJ, pula", but "Cloud, toca Cláudia Leitte" is one call
  let last: string | null = null;
  for (let i = words.length - 1; i >= 0; i--) for (const form of HEARD[name] ?? [name]) {
    const n = form.split(' ').length;
    if (words.slice(i, i + n).map(x => x.w).join(' ') === form) {
      const order = words.slice(i + n).map(x => x.raw).join(' ');
      if (parseVoice(order, messages)) return order;
      last ??= order;
    }
  }
  return last;
}

/** "valeu, DJ": what came before the wake word, when nothing came after it */
export function beforeWake(text: string, wake: string): string {
  const words = split(text), name = split(wake).map(x => x.w).join(' ');
  for (const form of HEARD[name] ?? [name]) {
    const n = form.split(' ').length, at = words.length - n;
    if (name && at > 0 && words.slice(at).map(x => x.w).join(' ') === form) return words.slice(0, at).map(x => x.raw).join(' ');
  }
  return '';
}

// "pra pular" is often written "para pular": that is not the order to stop
const FILLER = /^(?:(?:por favor|cara|mano|vei|veio|velho|rapaz|irmao|parceiro|amigo|bicho|na moral|na boa|nossa|caramba|caralho|ow|opa|eita|rapidao|anda|(?:eu )?(?:quero|queria|gostaria) que(?= (?!voce )\w+(?:e|asse)\b)|meu|porra|po|mas|olha|escuta|faz(?: o| um)? favor(?: de)?|(?:e |eh )?(?:(?:eu )?(?:quero|queria|vou|vamos|preciso)|deixa eu|deixa|(?:e |eh )?(?:pra|para)|e|eh)(?= (?:pular|passar|skipar|trocar|mudar|pausar|parar|continuar|voltar|aumentar|abaixar|baixar|diminuir|subir|tocar|bloquear|banir|avancar|retroceder|ligar|botar|colocar|tirar|mutar|adiantar|reduzir|dar|ir|rodar)\b)|eu(?= (?:quero|queria)\b)|sera que|(?:eu )?(?:quero|queria|gostaria) que (?:voce|ce|tu)|(?:voce|ce|tu) (?:pode|podia|consegue|poderia)|(?:da|tem como|consegue|podia|vamos|vamo|bora)(?: (?:pra|para))?(?= (?:voce )?(?:pular|passar|trocar|mudar|pausar|parar|continuar|voltar|aumentar|abaixar|baixar|diminuir|subir|tocar|botar|colocar|bloquear|banir|avancar|retroceder|dar|ir|rodar|desligar|ligar|tirar|mutar|adiantar|reduzir|ouvir|escutar|proxima|pra proxima))|tem como|(?:voce|ce|tu)(?= \w+(?:ar|ir)\b)|ai|ae|o|oh|ei|entao|agora|pode|vai|me|pra mim|para mim)\s+)+/;
const TAIL = /(?:\s+(?:por favor|ai|ae|(?:pra|para) (?:mim|gente|a gente|nos|nois|galera|a galera|tocar|rodar)|agora|no youtube|na fila))+$/;
// "Volta pra Mim" is the song
const NAMED_TAIL = /\b(?:volta|olha|liga|vem|fala|canta|conta|sorri|danca|mente|corre|foge|reza) (?:pra|para) (?:mim|gente|a gente|nos)$/;
// after an order, not after the name of a song
const ORDER_TAIL = /(?:\s+(?:por favor|por gentileza|ai|ae|agora|logo|ja|mano|cara|vei|velho|meu|irmao|parceiro|dj|rapidao|rapidinho|na moral|pelo amor de deus|(?:pra|para) (?:mim|gente|a gente|nos|nois)|pfv|um instante|um minuto|um segundo|de uma vez))+$/;
// verbs that are also used for everything else: only when what follows looks like a song
const WEAK = /^(?:solta|roda|rode|rodar|manda|mande|mandar|mete|lanca|joga|jogue|procura|procure|procurar|busca|busque|buscar|bora de|vamos de|vamo de|ve)$/;
const NOT_A_SONG = /^(?:(?:a|o|os|as|ele|ela|eles|eu|voce|esse cara|ver|bem|mal|bala|fogo|la|aqui|ai|no|na|pro|pra|para|embora|todo)\b|(?:(?:um|uma|uns|mais|esse|essa)\s+)*(?:abraco|beijo|beijao|salve|oi|ola|alo|link|mensagem|msg|piada|tiro|bala|granada|bomba|foto|print|video|pix|real|papo|recado|soco|moto|carro)\b)/;
const THINGS = /^(?:a|o|as|os|um|uma|meu|minha|seu|sua) (?:capacete|cinto|colete|mascara|roupa|arma|faca|gasolina|carro|moto|bola|maos? (?:na cabeca|pra cima|para cima))\b/;
/** "uma do Djavan", "aquela música do Djavan": the name is what comes after */
const SOME = /^(?:(?:ai|ae|na fila|pra mim|para mim|pra gente|pra (?:tocar|rodar)|para (?:tocar|rodar)|(?:uma|aquela|alguma coisa|algo|qualquer uma|mais uma|(?:aquela |uma |alguma )?musica|(?:um |aquele |o )?som) (?:do|da|de|dos|das)(?= \S)|a musica|uma musica|um som|alguma musica|musica|aquela musica|aquela|o som)\s+)+/;
const NOT_A_NAME = /^(?:(?:a|essa|outra|uma|mais uma) )?(?:musica|proxima|outra|som|faixa|essa|ela)?(?: (?:musica|faixa))?$/;

const SEND = /^(?:(?:manda|mande|mandar|envia|envie|enviar|joga|jogue|jogar|solta|solte|mostra|mostre|divulga|divulgue|passa|passe|bota|bote|coloca|coloque|fala|fale)\s+)?(?:(?:ai|ae|la)\s+)?(?:(?:o|a|os|as|um|uma|meu|minha|nosso|nossa)\s+)?(?:(?:link|mensagem|msg)\s+(?:(?:do|da|de|dos|das|pro|para o)\s+)?)?/;
const SEND_TAIL = /(?:\s+(?:ai|ae|agora|por favor|no chat|na live|pra galera|para a galera|pro chat|para o chat|pro pessoal))+$/;
const SOUNDS: Record<string, string> = { sites: 'site', saite: 'site', saites: 'site', sait: 'site' };
/** a saved message is only sent when its words are all that was said, besides "manda o link do ... no chat" */
function messageOf(t: string, messages: readonly VoiceMessage[]): VoiceCommand | null {
  const core = t.replace(SEND_TAIL, '').replace(SEND, ''), same = (s: string) => s.split(' ').map(w => SOUNDS[w] ?? w).join(' ');
  const m = messages.find(x => { const say = split(x.say).map(y => y.w).join(' '); return !!say && (say === t || same(core) === same(say)); });
  return m ? { type: 'message', say: m.say } : null;
}

export function parseVoice(spoken: string, messages: readonly VoiceMessage[] = []): VoiceCommand | null {
  const words = split(spoken);
  let t = words.map(x => x.w).join(' ');
  const whole = t && messageOf(t, messages);  // before the lead goes away: "meu Discord"
  if (whole) return whole;
  const lead = FILLER.exec(`${t} `)?.[0].trim();
  if (lead) { words.splice(0, lead.split(' ').length); t = words.map(x => x.w).join(' '); }
  if (!t) return null;
  const message = messageOf(t, messages);
  if (message) return message;
  const go = (action: Exclude<Shortcut, 'toggle'>): VoiceCommand => ({ type: 'shortcut', action });

  // "mais alto", "a musica ta muito baixa", "bota o volume mais alto": the whole sentence, so a song called like that still plays
  const order = t.replace(ORDER_TAIL, ''), at = volumeAt(order);
  if (at !== null) return { type: 'volume', value: at };
  const reason = beforeReason(order), known = phrase(order) ?? (reason && phrase(reason.replace(ORDER_TAIL, '')));
  if (known) return known;
  const level = /^(?:(?:deixa|deixe|deixar|coloca|coloque|colocar|bota|bote|botar|poe|fala|toca)\s+)?(?:(?:(?:a|o|essa|esse) )?(?:musica|som|volume)\s+)?(?:(?:(?:um pouco|um pouquinho|bem|muito) )?(mais)|(?:ta|esta)(?: (?:muito|bem|meio|tao))?) (alt|baix)[oa](?: (?:demais|um pouco|um pouquinho|ai|agora|por favor|ne))*$/.exec(t);
  if (level) return go((level[1] ? level[2] === 'alt' : level[2] === 'baix') ? 'volumeUp' : 'volumeDown');
  if (/^(?:da|dar|mete|bota|coloca) (?:um |uma |o )?(?:pause|pausa|stop)(?: ai)?$/.test(t)) return { type: 'pause' };
  if (/^(?:(?:da|dar|mete|bota|coloca|aperta) (?:um |o )?play(?: ai)?|(?:tira|sai) do pause|volta a tocar|(?:despausa|continua|retoma)(?: ai)?)$/.test(t)) return { type: 'resume' };
  if (/^(?:da|dar) uma (?:aumentad|levantad)/.test(t)) return go('volumeUp');
  if (/^(?:da|dar) uma (?:abaixad|diminuid)/.test(t)) return go('volumeDown');
  if (/^(?:(?:toca|toque|tocar|bota|coloca|poe)(?: de novo)? )?(?:a |essa )?(?:musica )?anterior(?: de novo| ai)?$/.test(t)) return go('back');

  if (/^(?:pulo|pulou|pulei|pulamos|pulando|pulha|bula|puxa|skipou|skipando|skip|(?:da|dar|mete) (?:um )?(?:skip|pulo))(?: (?:a|essa|de|nessa|na))?(?: (?:musica|som|faixa))?(?: (?:ai|agora|por favor))*$/.test(t)) return go('skip');

  const vol = /\bvolume\b/.test(t) && !/^(?:toca|toque|tocar)\b/.test(t), value = /\b(\d{1,3})\b/.exec(t)?.[1];
  if (vol && value !== undefined && !/^(?:aumenta|aumente|aumentar|sobe|suba|abaixa|abaixe|baixa|diminui|diminua)\b.* em \d/.test(t)) return { type: 'volume', value: Math.min(100, Number(value)) };
  const mine = !notMusic(t.split(' ').slice(1).join(' ')) && !/^(?:para|pare|parar) de (?!tocar|musica|som)/.test(t);
  if (mine) {
    if (/^(?:aumenta|aumente|aumentar|sobe|suba|subir|levanta)\b/.test(t)) return go('volumeUp');
    if (/^(?:abaixa|abaixe|abaixar|baixa|baixe|baixar|diminui|diminua|diminuir)\b/.test(t)) return go('volumeDown');
    if (/^(?:bloqueia|bloqueie|bloquear|bane|banir)\b/.test(t)) return { type: 'block' };
    if (/^(?:retrocede|retroceda|retroceder|rebobina)\b/.test(t) || /^volta \d+ segundos?\b/.test(t)) return go('rewind');
    if (/^(?:avanca|avance|avancar|adianta)\b/.test(t)) return go('forward');
    if (/^(?:pula|pule|pular|passa|passe|passar|proxima|skip|esquipa|esquipar|skipa|skipar|troca|troque|trocar|tira)\b|^(?:vai )?(?:pra|para) (?:a )?proxima\b|^(?:muda|mude|mudar)(?: (?:de|a|essa))?(?: (?:musica|som|faixa))?(?: ai)?$/.test(t)) return go('skip');
    if (/^(?:volta|volte|voltar|anterior)\b/.test(t)) return go('back');
    if (/^(?:pausa|pause|pausar|para|pare|parar)\b/.test(t)) return { type: 'pause' };
    if (/^(?:continua|continue|continuar|retoma|despausa|play)$|^(?:continua|continue|continuar|retoma|despausa) (?:a musica|o som|essa|tocando)/.test(t)) return { type: 'resume' };
  }

  const verb = /^(?:toca|toque|tocar|bota|bote|botar|coloca|coloque|colocar|poe|ponha|adiciona|adicione|adicionar|pede|pedir|tocasse|botasse|colocasse|(?:quero|queria) (?:ouvir|escutar)|(?:quero|queria)(?= (?:uma|aquela|alguma|um som)(?: musica)? d[aeo]s? )|ouvir|escutar|solta|roda|rode|rodar|manda|mande|mandar|mete|lanca|joga|jogue|procura|procure|procurar|busca|busque|buscar|bora de|vamos de|vamo de|ve(?= uma? ))\b(?: (?:pra|para) (?:tocar|rodar)\b)?/.exec(t)?.[0];
  if (!verb) return endsWith(order);
  const rest = words.slice(verb.split(' ').length), name = rest.map(x => x.w).join(' ');
  if (/^(?:a )?(?:proxima|outra)(?: musica)?(?: ai)?$/.test(name)) return go('skip');
  if (THINGS.test(name)) return null;
  const weak = WEAK.test(verb), some = SOME.exec(`${name} `)?.[0].trim() ?? '', left = name.slice(some.length).trim();
  if (weak && !/\b(?:musica|som)\b/.test(some) && NOT_A_SONG.test(left)) return endsWith(order);
  const one = (weak || /^(?:ai|ae)$/.test(some)) && /^uma? \S/.test(left) ? 1 : 0;  // "manda um Djavan"; "toca Um Dia" keeps it
  const skip = (some ? some.split(' ').length : 0) + one;
  const drop = NAMED_TAIL.test(name) ? 0 : TAIL.exec(name)?.[0].trim().split(' ').length ?? 0;
  const song = rest.slice(skip, rest.length - drop);
  if (!song.length || NOT_A_NAME.test(song.map(x => x.w).join(' '))) return /^(?:toca|toque|tocar|solta)/.test(verb) ? { type: 'resume' } : null;
  return { type: 'request', text: song.map(x => x.raw).join(' ').replace(/[.,!?]+$/, '').slice(0, 200) };
}
