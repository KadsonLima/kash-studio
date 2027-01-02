import { join, resolve } from 'node:path';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { PrismaClient } from '@prisma/client';
import { DJ_BUILT_IN, DJ_LINES, DJ_VOICES, type DjVoice, type DjVoiceOption } from '@kash/contracts';

interface LiveVoice { name: string; description: string; base: string | null; lines: Map<string, string> }  // line → recording id
const isBuiltIn = (v: string): v is DjVoice => v in DJ_VOICES;

/** The voices streamers can choose: the ones that come with the site, and the ones recorded on it that an admin approved.
 *  Kept in memory; `reload` after every change. */
export class DjVoices {
  private live = new Map<string, LiveVoice>();
  private readonly root: string;
  constructor(private db: PrismaClient, storageDir: string) { this.root = resolve(storageDir); }

  async reload() {
    const rows = await this.db.djVoice.findMany({ where: { live: true }, include: { recordings: { where: { approved: true } } } });
    this.live = new Map(rows.filter(v => v.recordings.length).map(v => [v.id, { name: v.name, description: v.description, base: v.base, lines: new Map(v.recordings.map(r => [r.line, r.id])) }]));
  }

  /** what this voice can say: url is null for a recording that comes with the overlay page */
  lines(voice: string): ReadonlyMap<string, string | null> {
    const id = isBuiltIn(voice) ? voice : this.live.has(voice) ? voice : 'jamaica';  // a voice taken away: back to the first one
    const own = this.live.get(id) ?? [...this.live.values()].find(v => v.base === id);
    return new Map([...(isBuiltIn(id) ? DJ_BUILT_IN[id].map(l => [l, null] as const) : []), ...[...(own?.lines ?? [])].map(([l, rec]) => [l, `/media/dj/${rec}`] as const)]);
  }
  /** the built-in voice whose files the overlay uses for lines without an address */
  builtIn(voice: string): DjVoice { return isBuiltIn(voice) ? voice : 'jamaica'; }

  options(): DjVoiceOption[] {
    const known = (Object.keys(DJ_VOICES) as DjVoice[]).map(id => ({ id, ...DJ_VOICES[id] as { name: string; description: string } }));
    const added = [...this.live].filter(([, v]) => !v.base).map(([id, v]) => ({ id, name: v.name, description: v.description }));
    return [...known, ...added].map(v => ({ ...v, lines: this.lines(v.id).size })).filter(v => v.lines > 0);
  }
  exists(voice: string) { return isBuiltIn(voice) || (this.live.has(voice) && !this.live.get(voice)!.base); }

  // files live in the folder of who recorded them, so removing the account removes them too
  private file(userId: string, id: string) { return join(this.root, userId, 'dj', `${id}.wav`); }
  async write(userId: string, id: string, body: Buffer) { await mkdir(join(this.root, userId, 'dj'), { recursive: true }); await writeFile(this.file(userId, id), body); }
  read(userId: string, id: string) { return readFile(this.file(userId, id)).catch(() => null); }
  remove(userId: string, ids: string[]) { return Promise.all(ids.map(id => rm(this.file(userId, id), { force: true }))); }
}
export const DJ_LINE_IDS: ReadonlySet<string> = new Set(Object.values(DJ_LINES).flat());
