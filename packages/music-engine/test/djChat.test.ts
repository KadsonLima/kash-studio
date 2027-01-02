import { expect, it } from 'vitest';
import { DEFAULT_DJ, parseTalkLoose, parseTalk, type DjSettings, type Role } from '@kash/contracts';
import { DjChat } from '../src/djChat.ts';

const on: DjSettings = { ...DEFAULT_DJ, enabled: true, chat: true };
const who = (login: string, ...roles: Role[]) => ({ login, name: login, roles: new Set(roles) });
const make = () => { const c = { t: 1_000_000 }, dj = new DjChat(() => c.t); return { c, dj, say: (l: string, m: string, s = on, ...r: Role[]) => { const a = who(l, ...r), x = dj.ask(a, m, s); if (x) dj.answered(a); return x; } }; };

it('is off until the streamer turns it on, and only hears "!dj"', () => {
  const { say } = make();
  expect(DEFAULT_DJ.chat).toBe(false);
  expect(say('a', '!dj conta uma piada', DEFAULT_DJ)).toBeNull(); expect(say('a', '!dj conta uma piada', { ...on, enabled: false })).toBeNull();
  for (const m of ['dj conta uma piada', 'conta uma piada', '!djconta uma piada', '!dj', 'oi !dj conta uma piada']) expect(say('a', m), m).toBeNull();
  expect(say('a', '!DJ tem alguma piada boa?')).toBe('talkJoke');
});
it('never an order, and what he does not understand uses nobody\'s turn', () => {
  const { say } = make();
  for (const m of ['!dj pula', '!dj toca Evidências', '!dj volume 100', '!dj pausa', '!dj xablau', `!dj ${'oi '.repeat(60)}`]) expect(say('a', m), m).toBeNull();
  expect(say('a', '!dj tudo bem?')).toBe('talkHow');
});
it('one answer per interval, and the same person waits longer', () => {
  const { say, c } = make();
  expect(say('a', '!dj oi')).toBe('talkHello'); c.t += 59_000; expect(say('b', '!dj oi')).toBeNull();
  c.t += 1000; expect(say('a', '!dj oi')).toBeNull(); expect(say('b', '!dj oi')).toBe('talkHello');
  c.t += 120_000; expect(say('a', '!dj oi')).toBe('talkHello');
});
it('waits while the streamer is the one talking', () => {
  const { say, c, dj } = make();
  dj.heardVoice(); c.t += 19_000; expect(say('a', '!dj oi')).toBeNull(); c.t += 1000; expect(say('a', '!dj oi')).toBe('talkHello');
});
it('only who the streamer chose', () => {
  const subs: DjSettings = { ...on, chatWho: 'subscribers' }, mods: DjSettings = { ...on, chatWho: 'moderators' };
  for (const [s, r, ok] of [[subs, [], false], [subs, ['subscriber'], true], [subs, ['vip'], true], [mods, ['subscriber'], false], [mods, ['moderator'], true]] as [DjSettings, Role[], boolean][]) expect(!!make().say('a', '!dj oi', s, ...r)).toBe(ok);
});
it('a message made to be slow is not', () => {
  const t = performance.now();
  for (const x of ['voce ', 'oi ', 'a ', 'piada ', 'to ', 'fala ', 'voce e ', 'como ', 'musica ', 'ai cara ']) { const s = x.repeat(60).slice(0, 117); parseTalk(s, true); parseTalkLoose(s); parseTalkLoose(s.replace(/ /g, '')); }
  expect(performance.now() - t).toBeLessThan(200);
});

it('songs the chat adds or skips: only if asked for, and sharing the same interval with the talk', () => {
  const { say, c, dj } = make(), s: DjSettings = { ...on, chatMusic: true };
  expect(dj.music(on)).toBe(false); expect(dj.music({ ...s, enabled: false })).toBe(false); expect(dj.music({ ...s, chat: false })).toBe(true);
  dj.answered(); c.t += 59_000; expect(dj.music(s)).toBe(false); expect(say('a', '!dj oi', s)).toBeNull();
  c.t += 1000; expect(say('a', '!dj oi', s)).toBe('talkHello'); expect(dj.music(s)).toBe(false);
  c.t += 60_000; dj.heardVoice(); expect(dj.music(s)).toBe(false); c.t += 20_000; expect(dj.music(s)).toBe(true);
});
