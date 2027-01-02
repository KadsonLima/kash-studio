import { parseTalk, parseTalkLoose, type DjSettings, type DjTalkMoment } from '@kash/contracts';
import type { Actor } from './engine.ts';

export const DJ_CHAT_WORD = '!dj';
const MAX_TEXT = 120;
const PERSON_MS = 180_000;  // the same person again
const VOICE_MS = 20_000;    // the streamer is talking to him: the chat waits
const ALLOWED: Record<DjSettings['chatWho'], readonly string[] | null> = { everyone: null, subscribers: ['broadcaster', 'moderator', 'vip', 'subscriber'], moderators: ['broadcaster', 'moderator'] };

/** When the DJ speaks because of the chat: a song it added or skipped, and "!dj tem alguma piada?". One at a time and far apart.
 *  "!dj" is only small talk: never an order.
 *  Whoever does not get an answer gets nothing at all, so the chat has no reason to insist. */
export class DjChat {
  private last = -Infinity;
  private voice = -Infinity;
  private people = new Map<string, number>();
  constructor(private readonly now: () => number = Date.now) {}

  /** the DJ has just been used by voice */
  heardVoice() { this.voice = this.now(); }

  /** what to answer, or null. Nothing counts as answered until `answered` */
  ask(a: Actor, message: string, s: DjSettings): DjTalkMoment | null {
    const text = message.trim();
    if (!s.enabled || !s.chat || text.slice(0, DJ_CHAT_WORD.length + 1).toLowerCase() !== `${DJ_CHAT_WORD} ` || text.length > MAX_TEXT) return null;
    const who = ALLOWED[s.chatWho], at = this.now();
    if (who && !who.some(r => (a.roles as ReadonlySet<string>).has(r))) return null;
    if (!this.free(s) || at - (this.people.get(a.login) ?? -Infinity) < PERSON_MS) return null;
    const said = text.slice(DJ_CHAT_WORD.length);
    return parseTalk(said) ?? parseTalkLoose(said);
  }
  /** the chat added or skipped a song: may he say so now? */
  music(s: DjSettings) { return s.enabled && s.chatMusic && this.free(s); }
  private free(s: DjSettings) { const at = this.now(); return at - this.last >= s.chatEverySec * 1000 && at - this.voice >= VOICE_MS; }

  /** he spoke because of the chat; `a` when it was to somebody in a talk */
  answered(a?: Actor) {
    const at = this.last = this.now();
    if (!a) return;
    for (const [k, t] of this.people) if (at - t >= PERSON_MS) this.people.delete(k);
    this.people.set(a.login, at);
  }
}
