import { expect, it } from 'vitest';
import { DJ_LINES, DJ_TALK_MOMENTS, DJ_VOICES, type DjMoment } from '@kash/contracts';
import { Dj } from '../../../packages/music-engine/src/dj.ts';
import { ALSO, ORDERS, TALKS, exampleOf, knownLines } from '../src/dj/guide.ts';
import { parseVoice } from '../src/lib/voiceCommands.ts';
import { parseTalk } from '../src/lib/voiceTalk.ts';

const DOES: Record<string, object> = {
  'Pede uma música': { type: 'request' }, 'Pula a música': { action: 'skip' }, 'Volta para a música anterior': { action: 'back' }, Pausa: { type: 'pause' }, 'Continua de onde parou': { type: 'resume' },
  'Aumenta o volume': { action: 'volumeUp' }, 'Diminui o volume': { action: 'volumeDown' }, 'Coloca o volume no número que você disser': { type: 'volume', value: 40 }, 'Bloqueia a música que está tocando': { type: 'block' },
  'Volta 10 segundos': { action: 'rewind' }, 'Avança 10 segundos': { action: 'forward' },
};
it('every order in the guide does what the guide says', () => {
  expect(ORDERS.map(o => o.does).sort()).toEqual(Object.keys(DOES).sort());
  for (const o of ORDERS) for (const s of o.say) { expect([s, parseTalk(s)]).toEqual([s, null]); expect({ s, ...parseVoice(s) }).toMatchObject({ s, ...DOES[o.does] }); }
});
it('every talk in the guide is understood', () => {
  for (const t of TALKS) for (const s of t.say) expect([s, parseTalk(s)]).toEqual([s, t.moment]);
  expect([...TALKS.map(t => t.moment), 'talkYes', 'talkNo'].sort()).toEqual([...DJ_TALK_MOMENTS].sort());
});
it('no moment is left out', () => {
  const told = new Set<string>([...ORDERS.flatMap(o => o.moments), ...TALKS.map(t => t.moment), ...ALSO.map(a => a.moment), 'talkYes', 'talkNo']);
  expect(Object.keys(DJ_LINES).filter(m => !told.has(m))).toEqual([]);
});
it('he complains after as many orders as the guide says', () => {
  const last = (list: DjMoment[], gap: number) => { let t = 0; const dj = new Dj(() => (t += gap), () => 0); return list.map(m => dj.pick(m)).at(-1); };
  for (const [m, n, many] of [['request', 3, 'manyRequests'], ['skip', 3, 'manySkips'], ['volumeUp', 3, 'manyVolume']] as const) {
    expect(DJ_LINES[many]).toContain(last(Array(n).fill(m), 13_000)); expect(DJ_LINES[many]).not.toContain(last(Array(n).fill(m), 21_000));
  }
  expect(DJ_LINES.many).toContain(last(['skip', 'back', 'pause', 'resume', 'block'], 9000));
  expect(DJ_LINES.manyTalk).toContain(last(Array(7).fill('talkJoke'), 14_000)); expect(DJ_LINES.manyTalk).not.toContain(last(Array(7).fill('talkJoke'), 16_000));
});
it('shows a line of the chosen voice, or nothing when it was not recorded', () => {
  for (const v of ['ana', 'raquel', 'fernando'] as const) for (const m of Object.keys(DJ_LINES) as DjMoment[]) expect([v, m, typeof exampleOf(m, v, knownLines(v))]).toEqual([v, m, 'string']);
  expect(exampleOf('talkJoke', 'jamaica', knownLines('jamaica'))).toBeNull(); expect(exampleOf('skip', 'jamaica', knownLines('jamaica'))).toBeTruthy();
  expect(knownLines('jamaica', { id: 'jamaica', ...DJ_VOICES.jamaica, lines: 133 })).toBeNull();
});
