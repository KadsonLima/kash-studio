import { expect, it } from 'vitest';
import { DEFAULT_MUSIC_SETTINGS } from '@kash/contracts';
import { parseLines, parseLogins, settingsPatch } from '../src/lib/settingsPatch.ts';

it('sends only what changed', () => {
  const draft = structuredClone(DEFAULT_MUSIC_SETTINGS);
  expect(settingsPatch(DEFAULT_MUSIC_SETTINGS, draft)).toEqual({});
  draft.rules.blockedUsers = ['x']; draft.pauseWhenHidden = true; draft.commands.top.enabled = false;
  expect(settingsPatch(DEFAULT_MUSIC_SETTINGS, draft)).toEqual({ rules: { blockedUsers: ['x'] }, pauseWhenHidden: true, commands: { top: draft.commands.top } });
});

it('reads lists typed one per line', () => {
  expect(parseLines(' mc teste \n\nfunk')).toEqual(['mc teste', 'funk']);
  expect(parseLogins('@Fulano\n@\nbeltrano')).toEqual(['fulano', 'beltrano']);
});
