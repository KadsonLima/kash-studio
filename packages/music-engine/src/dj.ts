import { DJ_LINES, type DjMoment } from '@kash/contracts';

const WINDOW_MS = 40_000;  // commands this close together count as "one after the other"
const SAME = 3, ANY = 5;   // how many of them before the DJ complains

const GROUP: Partial<Record<DjMoment, DjMoment>> = {
  request: 'manyRequests', requestNow: 'manyRequests',
  skip: 'manySkips', volumeUp: 'manyVolume', volumeDown: 'manyVolume',
};
// talk, not one more command
const TALK: ReadonlySet<DjMoment> = new Set(['called', 'notUnderstood', 'failed']);

/** Picks what the DJ says: never the same line twice in a row while there is another, and complains when commands pile up. */
export class Dj {
  private recent: { at: number; group?: DjMoment }[] = [];
  private lastUse = new Map<string, number>();
  private uses = 0;
  constructor(private readonly now: () => number = Date.now, private readonly random: () => number = Math.random) {}

  pick(moment: DjMoment): string {
    const at = this.now();
    if (!TALK.has(moment)) this.recent = [...this.recent.filter(r => at - r.at < WINDOW_MS), { at, group: GROUP[moment] }];
    return this.fresh(TALK.has(moment) ? moment : this.piledUp(moment));
  }

  private piledUp(moment: DjMoment): DjMoment {
    const group = GROUP[moment];
    const many = group && this.recent.filter(r => r.group === group).length >= SAME ? group : this.recent.length >= ANY ? 'many' : null;
    if (!many) return moment;
    this.recent = [];  // complained: starts counting again
    return many;
  }

  /** any line but the last one said, preferring what was not heard for longer */
  private fresh(moment: DjMoment): string {
    const lines = [...DJ_LINES[moment]].sort((a, b) => (this.lastUse.get(a) ?? 0) - (this.lastUse.get(b) ?? 0));
    const line = lines[Math.floor(this.random() * Math.ceil(lines.length / 2))];
    this.lastUse.set(line, ++this.uses);
    return line;
  }
}
