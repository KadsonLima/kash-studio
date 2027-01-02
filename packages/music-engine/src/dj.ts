import { DJ_LINES, DJ_TALK_MOMENTS, type DjMoment } from '@kash/contracts';

const WINDOW_MS = 40_000;  // commands this close together count as "one after the other"
const SAME = 3, ANY = 5;   // how many of them before the DJ complains

const GROUP: Partial<Record<DjMoment, DjMoment>> = {
  request: 'manyRequests', requestNow: 'manyRequests',
  skip: 'manySkips', volumeUp: 'manyVolume', volumeDown: 'manyVolume',
};
// talk, not one more command
const SMALL: ReadonlySet<DjMoment> = new Set(DJ_TALK_MOMENTS);
const TALK: ReadonlySet<DjMoment> = new Set(['called', 'notUnderstood', 'failed', ...DJ_TALK_MOMENTS]);
const CHATTY = 7, CHAT_MS = 90_000;  // so much small talk that the DJ notices

/** Picks what the DJ says: never the same line twice in a row while there is another, and complains when commands pile up. */
export class Dj {
  private recent: { at: number; group?: DjMoment }[] = [];
  private chats: number[] = [];
  private lastUse = new Map<string, number>();
  private uses = 0;
  constructor(private readonly now: () => number = Date.now, private readonly random: () => number = Math.random) {}

  /** `have`: the lines the chosen voice can say. null = nothing for this moment, stay silent */
  pick(moment: DjMoment, have?: { has(line: string): boolean }): string | null {
    const at = this.now();
    if (!TALK.has(moment)) this.recent = [...this.recent.filter(r => at - r.at < WINDOW_MS), { at, group: GROUP[moment] }];
    if (SMALL.has(moment)) {
      this.chats = [...this.chats.filter(t => at - t < CHAT_MS), at];
      if (this.chats.length >= CHATTY) { this.chats = []; const line = this.fresh('manyTalk', have); if (line) return line; }
    }
    const say = TALK.has(moment) ? moment : this.piledUp(moment);
    return this.fresh(say, have) ?? (say === moment ? null : this.fresh(moment, have));
  }

  private piledUp(moment: DjMoment): DjMoment {
    const group = GROUP[moment];
    const many = group && this.recent.filter(r => r.group === group).length >= SAME ? group : this.recent.length >= ANY ? 'many' : null;
    if (!many) return moment;
    this.recent = [];  // complained: starts counting again
    return many;
  }

  /** any line but the last one said, preferring what was not heard for longer */
  private fresh(moment: DjMoment, have?: { has(line: string): boolean }): string | null {
    const lines = [...DJ_LINES[moment]].filter(l => !have || have.has(l)).sort((a, b) => (this.lastUse.get(a) ?? 0) - (this.lastUse.get(b) ?? 0));
    const line = lines[Math.floor(this.random() * Math.ceil(lines.length / 2))];
    if (!line) return null;
    this.lastUse.set(line, ++this.uses);
    return line;
  }
}
