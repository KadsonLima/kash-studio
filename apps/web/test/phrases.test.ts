import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseTalk, parseTalkLoose } from '@kash/contracts';
import { parseVoice } from '../src/lib/voiceCommands.ts';

const SAID = JSON.parse(readFileSync(new URL('./comandos-falados.json', import.meta.url), 'utf8')) as Record<string, string[]>;
const got = (s: string) => {
  const small = parseTalk(s); if (small) return small;
  const c = parseVoice(s); if (!c) return parseTalkLoose(s) ?? 'NADA';
  return c.type === 'shortcut' ? c.action : c.type === 'volume' ? `volume:${c.value}` : c.type === 'request' ? `request:${c.text}` : c.type;
};
it('the same order said in many ways, and orders meant for the game', () => {
  const wrong = Object.entries(SAID).flatMap(([want, list]) => list.map(s => [s, got(s), want])).filter(([, a, b]) => a.toLowerCase() !== b.toLowerCase());
  expect(wrong).toEqual([]);
});
it('long nonsense is read quickly', () => {
  const at = Date.now();
  for (const w of ['a ', 'essa musica ', 'volta a ', 'pula essa ', 'aumenta o som ', 'toca uma do ', 'ta muito ', 'nao quero ', 'que eu ', 'uma musica do ']) parseVoice(w.repeat(80));
  expect(Date.now() - at).toBeLessThan(1000);
});
it('a bit louder is not a number', () => {
  expect(parseVoice('aumenta o volume em 10')).toEqual({ type: 'shortcut', action: 'volumeUp' });
  expect(parseVoice('aumenta o volume pra 10')).toEqual({ type: 'volume', value: 10 });
});
