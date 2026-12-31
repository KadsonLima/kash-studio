import type { Shortcut } from '@kash/contracts';

/** what a sentence asks for. Plain word matching: nothing here guesses */
export type VoiceCommand =
  | { type: 'request'; text: string }
  | { type: 'shortcut'; action: Exclude<Shortcut, 'toggle'> }
  | { type: 'pause' | 'resume' | 'block' }
  | { type: 'volume'; value: number };

export const DEFAULT_WAKE = 'DJ';
// how the recognizer writes some words when they are spoken in Portuguese
const CLAUDE = ['cloud', 'clouds', 'claude', 'claud', 'klaud', 'clode', 'clodi', 'claudi', 'claudio', 'claudia', 'clau', 'clou de', 'clau de'];
const HEARD: Record<string, string[]> = { dj: ['dj', 'd j', 'deejay', 'dijei', 'di jei', 'de jei', 'dejota'], kash: ['kash', 'cash', 'cache', 'kesh', 'quech'], cloud: CLAUDE, claude: CLAUDE, claudio: CLAUDE, claudia: CLAUDE };

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** the words with their plain form, so the song name keeps its accents */
const split = (s: string) => s.split(/\s+/).map(raw => ({ raw, w: plain(raw).replace(/[^\p{L}\p{N}%'&-]/gu, '') })).filter(x => x.w);
export const cleanWake = (s: string) => split(s).map(x => x.raw).join(' ').slice(0, 20);

/** what comes after the wake word: null when it was not said, '' when it came alone */
export function afterWake(text: string, wake: string): string | null {
  const words = split(text), name = split(wake).map(x => x.w).join(' ');
  if (!name) return null;
  // the last one with an order after it counts: "DJ... DJ, pula", but "Cloud, toca Cláudia Leitte" is one call
  let last: string | null = null;
  for (let i = words.length - 1; i >= 0; i--) for (const form of HEARD[name] ?? [name]) {
    const n = form.split(' ').length;
    if (words.slice(i, i + n).map(x => x.w).join(' ') === form) {
      const order = words.slice(i + n).map(x => x.raw).join(' ');
      if (parseVoice(order)) return order;
      last ??= order;
    }
  }
  return last;
}

const FILLER = /^(?:(?:por favor|ai|ae|o|oh|ei|entao|agora|pode|vai|me|pra mim|para mim)\s+)+/;
const TAIL = /(?:\s+(?:por favor|ai|ae|pra mim|para mim|pra gente|para a gente|agora|no youtube))+$/;
const NOT_A_NAME = /^(?:(?:a|essa|outra|uma|mais uma) )?(?:musica|proxima|outra|som|faixa|essa|ela)?(?: (?:musica|faixa))?$/;

export function parseVoice(spoken: string): VoiceCommand | null {
  const words = split(spoken);
  let t = words.map(x => x.w).join(' ');
  const lead = FILLER.exec(`${t} `)?.[0].trim();
  if (lead) { words.splice(0, lead.split(' ').length); t = words.map(x => x.w).join(' '); }
  if (!t) return null;
  const go = (action: Exclude<Shortcut, 'toggle'>): VoiceCommand => ({ type: 'shortcut', action });

  const vol = /\bvolume\b/.test(t), value = /\b(\d{1,3})\b/.exec(t)?.[1];
  if (vol && value !== undefined) return { type: 'volume', value: Math.min(100, Number(value)) };
  if (/^(?:aumenta|aumente|sobe|suba|levanta)\b/.test(t)) return go('volumeUp');
  if (/^(?:abaixa|abaixe|baixa|baixe|diminui|diminua)\b/.test(t)) return go('volumeDown');
  if (/^(?:bloqueia|bloqueie|bloquear|bane|banir)\b/.test(t)) return { type: 'block' };
  if (/^(?:retrocede|retroceda|retroceder|rebobina)\b/.test(t) || /^volta \d+ segundos?\b/.test(t)) return go('rewind');
  if (/^(?:avanca|avance|avancar|adianta)\b/.test(t)) return go('forward');
  if (/^(?:pula|pule|pular|passa|passe|passar|proxima|skip|esquipa|skipa|troca|tira)\b/.test(t)) return go('skip');
  if (/^(?:volta|volte|voltar|anterior)\b/.test(t)) return go('back');
  if (/^(?:pausa|pause|pausar|para|pare|parar)\b/.test(t)) return { type: 'pause' };
  if (/^(?:continua|continue|continuar|retoma|despausa|play)$|^(?:continua|continue|continuar|retoma|despausa) (?:a musica|o som|essa|tocando)/.test(t)) return { type: 'resume' };

  const verb = /^(?:toca|toque|tocar|bota|bote|botar|coloca|coloque|colocar|poe|ponha|adiciona|adicione|adicionar|pede|pedir|quero ouvir|solta)\b(?: (?:pra|para) tocar\b)?/.exec(t)?.[0];
  if (!verb) return null;
  const rest = words.slice(verb.split(' ').length), name = rest.map(x => x.w).join(' ');
  if (/^(?:a )?(?:proxima|outra)(?: musica)?(?: ai)?$/.test(name)) return go('skip');
  const skip = /^(?:(?:ai|ae|pra mim|para mim|pra gente|a musica|uma musica|musica|aquela musica|aquela|o som)\s+)+/.exec(`${name} `)?.[0].trim().split(' ').length ?? 0;
  const drop = TAIL.exec(name)?.[0].trim().split(' ').length ?? 0;
  const song = rest.slice(skip, rest.length - drop);
  if (!song.length || NOT_A_NAME.test(song.map(x => x.w).join(' '))) return /^(?:toca|toque|tocar|solta)/.test(verb) ? { type: 'resume' } : null;
  return { type: 'request', text: song.map(x => x.raw).join(' ').replace(/[.,!?]+$/, '').slice(0, 200) };
}
