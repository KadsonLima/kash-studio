import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_MUSIC_SETTINGS, type MusicSettings, type Role } from '@kash/contracts';
import { MusicEngine, STUCK_MS, SearchFailed, SearchUnavailable, type Resolver, type VideoInfo, type Actor } from '../src/engine.ts';

const vid = (n: number) => `vid${String(n).padStart(8, '0')}`;  // 11 chars like a YouTube id
const link = (n: number) => `https://youtu.be/${vid(n)}`;

function fakeResolver(over: Partial<Resolver> = {}): Resolver {
  return {
    search: async q => (q === 'nada' ? null : { videoId: vid(99) }),
    videos: async ids => new Map(ids.map(id => [id, id === vid(66) ? null : ({ title: `Song ${id}`, durationSec: 200 } as VideoInfo)])),
    spotifyTitle: async () => 'Spotify Song',
    playlist: async () => [vid(10), vid(11), vid(11), vid(12), vid(13), vid(14)],
    related: async () => [],
    lyrics: async () => [[1, 'oi']],
    ...over,
  };
}

const user = (login: string, ...roles: Role[]): Actor => ({ login, name: login.toUpperCase(), roles: new Set(roles) });
const viewer = user('fulano'), other = user('beltrano'), mod = user('moddy', 'moderator'), owner = user('canal', 'broadcaster');

let replies: string[];
let notices: { kind: string; text: string; cmd?: string }[], events: string[], clock: number;
function make(settings: Partial<MusicSettings> = {}, resolver = fakeResolver()) {
  notices = []; replies = []; events = []; clock = 1_000_000;
  return new MusicEngine({
    channelLogin: 'canal', resolver, now: () => clock,
    settings: { ...structuredClone(DEFAULT_MUSIC_SETTINGS), ...settings },
    effects: { changed() {}, event: t => events.push(t), notice: (n, cmd) => notices.push({ kind: n.kind, text: n.text, cmd }), reply: t => replies.push(t), seek() {} },
  });
}
const lastNotice = () => notices.at(-1)!;

describe('requests', () => {
  let e: MusicEngine;
  beforeEach(() => { e = make(); });

  it('a link starts playing immediately when idle, next ones queue', async () => {
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(viewer, `!sr ${link(2)}`);
    const s = e.publicState();
    expect(s.current?.videoId).toBe(vid(1));
    expect(s.queue.map(t => t.videoId)).toEqual([vid(2)]);
    expect(s.playId).toBe(1);
    expect(lastNotice().text).toContain('adicionou: Song');
  });

  it('searches by name and through spotify', async () => {
    await e.handleChat(viewer, '!musica evidências chitãozinho');
    expect(e.publicState().current?.videoId).toBe(vid(99));
    await e.handleChat(other, '!musica https://open.spotify.com/intl-pt/track/2Fxmhks0bxGSBdJ92vM42m?si=x');
    expect(lastNotice().text).toMatch(/já está na fila/);  // spotify resolved to the same video → duplicate
    await e.handleChat(other, '!musica nada');
    expect(lastNotice().kind).toBe('error');
  });

  it('rejects spotify albums, unknown links and unplayable videos', async () => {
    await e.handleChat(viewer, '!musica https://open.spotify.com/album/2Fxmhks0bxGSBdJ92vM42m');
    expect(lastNotice().text).toMatch(/avulsa/);
    await e.handleChat(viewer, '!musica https://exemplo.com/watch?v=dQw4w9WgXcQ');
    expect(lastNotice().text).toMatch(/manda o nome ou o link/);
    await e.handleChat(viewer, `!musica ${link(66)}`);
    expect(lastNotice().text).toMatch(/não pode ser tocado/);
    expect(e.publicState().current).toBeNull();
  });

  it('name search off → clear message', async () => {
    e = make({}, fakeResolver({ search: async () => { throw new SearchUnavailable(); } }));
    await e.handleChat(viewer, '!musica alguma coisa');
    expect(lastNotice().text).toMatch(/busca por nome está desligada/);
  });

  it('blocks duplicates unless allowed', async () => {
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(other, `!musica ${link(1)}`);
    expect(lastNotice().text).toMatch(/já está na fila/);
    e.settings.rules.allowDuplicates = true;
    await e.handleChat(other, `!musica ${link(1)}`);
    expect(e.publicState().queue).toHaveLength(1);
  });

  it('per-user limit, bypassed by mods', async () => {
    for (let i = 1; i <= 5; i++) await e.handleChat(viewer, `!musica ${link(i)}`);
    expect(e.publicState().queue.filter(t => t.requester?.login === 'fulano')).toHaveLength(3);  // 1 playing + 3 queued
    expect(lastNotice().text).toMatch(/já tem 3 na fila/);
    for (let i = 10; i <= 14; i++) await e.handleChat(mod, `!musica ${link(i)}`);
    expect(e.publicState().queue.filter(t => t.requester?.login === 'moddy')).toHaveLength(5);
  });

  it('respects duration limits known at request time', async () => {
    e.settings.rules.maxDurationSec = 120;
    await e.handleChat(viewer, `!musica ${link(1)}`);
    expect(lastNotice().text).toMatch(/passa de 2 min/);
  });

  it('closed requests, blocked users, keywords and videos', async () => {
    e.settings.rules.requestsOpen = false;
    await e.handleChat(viewer, `!musica ${link(1)}`);
    expect(lastNotice().text).toMatch(/fechados/);
    await e.handleChat(mod, `!musica ${link(1)}`);  // bypassLimits
    expect(e.publicState().current?.videoId).toBe(vid(1));
    e.settings.rules.requestsOpen = true;
    e.settings.rules.blockedUsers = ['fulano'];
    const before = notices.length;
    await e.handleChat(viewer, `!musica ${link(2)}`);
    expect(notices.length).toBe(before);  // ignored silently
    e.settings.rules.blockedKeywords = ['song vid00000003'];
    await e.handleChat(other, `!musica ${link(3)}`);
    expect(lastNotice().text).toMatch(/bloqueada/);
    e.settings.rules.blockedVideos = [vid(4)];
    await e.handleChat(other, `!musica ${link(4)}`);
    expect(lastNotice().text).toMatch(/bloqueada/);
  });

  it('permission matrix: only subscribers may request', async () => {
    e.settings.permissions.request = ['subscriber'];
    await e.handleChat(viewer, `!musica ${link(1)}`);
    expect(e.publicState().current).toBeNull();
    await e.handleChat(user('sub', 'subscriber'), `!musica ${link(1)}`);
    expect(e.publicState().current?.videoId).toBe(vid(1));
  });

  it('priority requests jump ahead of normal ones, in order', async () => {
    e.settings.permissions.priority = ['vip'];
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(viewer, `!musica ${link(2)}`);
    await e.handleChat(user('v1', 'vip'), `!musica ${link(3)}`);
    await e.handleChat(user('v2', 'vip'), `!musica ${link(4)}`);
    expect(e.publicState().queue.map(t => t.videoId)).toEqual([vid(3), vid(4), vid(2)]);
  });

  it('youtube playlist: dedupes, respects slots, removable as a group', async () => {
    await e.handleChat(viewer, '!musica https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG');
    const s = e.publicState();
    expect([s.current, ...s.queue].map(t => t!.videoId)).toEqual([vid(10), vid(11), vid(12)]);  // maxPerUser 3
    expect(new Set(s.queue.map(t => t.groupId)).size).toBe(1);
    await e.handleChat(viewer, '!remover playlist');
    expect(e.publicState().queue).toHaveLength(0);
    expect(e.publicState().current).toBeNull();  // the playing one belonged to the playlist → skipped
  });

  it('!remover takes out the last own request only', async () => {
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(viewer, `!musica ${link(2)}`);
    await e.handleChat(other, `!musica ${link(3)}`);
    await e.handleChat(viewer, `!musica ${link(4)}`);
    await e.handleChat(viewer, '!remover');
    expect(e.publicState().queue.map(t => t.videoId)).toEqual([vid(2), vid(3)]);
  });
});

describe('skip and votes', () => {
  it('viewers vote; reaching the threshold skips', async () => {
    const e = make();
    await e.handleChat(owner, `!musica ${link(1)}`);
    await e.handleChat(owner, `!musica ${link(2)}`);
    await e.handleChat(viewer, '!pular');
    await e.handleChat(viewer, '!pular');  // same person twice counts once
    expect(e.publicState().votes).toEqual({ count: 1, needed: 3 });
    await e.handleChat(other, '!pular');
    await e.handleChat(user('x'), '!pular');
    expect(e.publicState().current?.videoId).toBe(vid(2));
    expect(e.publicState().votes.count).toBe(0);
  });

  it('requester and mods skip directly', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(other, `!musica ${link(2)}`);
    await e.handleChat(viewer, '!pular');
    expect(e.publicState().current?.videoId).toBe(vid(2));
    await e.handleChat(mod, '!skip');
    expect(e.publicState().current).toBeNull();
  });
});

describe('player reports', () => {
  it('ignores events for an old playId (no double advance)', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(other, `!musica ${link(2)}`);
    await e.handleChat(other, `!musica ${link(3)}`);
    const id = e.publicState().playId;
    e.playerEnded(id);
    e.playerEnded(id);  // duplicated report from a second tab
    expect(e.publicState().current?.videoId).toBe(vid(2));
  });

  it('skips tracks longer than the limit once the player knows the duration', async () => {
    const e = make({}, fakeResolver({ videos: async ids => new Map(ids.map(id => [id, { title: 't' }])) }));
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.playerStarted(e.publicState().playId, 900, 't');
    expect(e.publicState().current).toBeNull();
    expect(lastNotice().text).toMatch(/Passa de 10 min/);
  });

  it('loads lyrics for any song, also when turned on mid-song, once per track', async () => {
    let asked = 0;
    const e = make({}, fakeResolver({ lyrics: async () => { asked++; return [[1, 'oi']]; } }));
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.playerStarted(1, 200, 'x');
    expect(asked).toBe(0);
    expect(e.publicState().lyricsStatus).toBe('off');
    e.updateSettings({ ...e.settings, lyricsEnabled: true });
    expect(e.publicState().lyricsStatus).toBe('searching');
    e.playerProgress(1, 5); e.playerProgress(1, 6);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(asked).toBe(1);
    expect(e.publicState()).toMatchObject({ lyrics: [[1, 'oi']], lyricsStatus: 'found' });
    e.updateSettings({ ...e.settings, lyricsEnabled: false });
    expect(e.publicState().lyrics).toBeNull();
  });
  it('remembers the lyric adjustment of each video', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(viewer, `!musica ${link(2)}`);
    e.setLyricsOffset(-1.5);
    e.skip();
    expect(e.publicState().lyricsOffset).toBe(0);
    e.back();
    expect(e.publicState().lyricsOffset).toBe(-1.5);
    e.setLyricsOffset(0);
    expect(e.snapshot().lyricsOffsets).toEqual({});
  });


  it('back returns to the previous track and requeues the current one', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(other, `!musica ${link(2)}`);
    e.playerEnded(e.publicState().playId);
    e.back();
    expect(e.publicState().current?.videoId).toBe(vid(1));
    expect(e.publicState().queue[0].videoId).toBe(vid(2));
  });
});

describe('fallback playlist', () => {
  it('plays when idle, a chat request interrupts it, blocked fallback videos are dropped', async () => {
    const e = make({ fallback: { enabled: true, playlistId: 'x', shuffle: false, interruptForRequests: true } });
    e.setFallback([{ videoId: vid(50) }, { videoId: vid(51) }]);
    expect(e.publicState().current?.source).toBe('fallback');
    e.playerError(e.publicState().playId);  // vid50 blocked
    expect(e.publicState().current?.videoId).toBe(vid(51));
    await e.handleChat(viewer, `!musica ${link(1)}`);
    expect(e.publicState().current?.videoId).toBe(vid(1));
    e.playerEnded(e.publicState().playId);
    expect(e.publicState().current?.videoId).toBe(vid(51));  // vid50 never comes back
  });

  it('waits for the fallback track to end when interrupt is off', async () => {
    const e = make({ fallback: { enabled: true, playlistId: 'x', shuffle: false, interruptForRequests: false } });
    e.setFallback([{ videoId: vid(50) }]);
    await e.handleChat(viewer, `!musica ${link(1)}`);
    expect(e.publicState().current?.source).toBe('fallback');
    e.playerEnded(e.publicState().playId);
    expect(e.publicState().current?.videoId).toBe(vid(1));
  });
});

describe('ranking, cooldown, info commands', () => {
  it('counts on start, excludes the owner, resets', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(owner, `!musica ${link(2)}`);
    await e.handleChat(viewer, `!musica ${link(3)}`);
    expect(e.publicState().ranking).toEqual([{ name: 'FULANO', count: 1 }]);
    e.next('finished'); e.next('finished');
    expect(e.publicState().ranking).toEqual([{ name: 'FULANO', count: 2 }]);
    e.resetRanking();
    expect(e.publicState().ranking).toEqual([]);
  });

  it('cooldown silences repeated info commands, mods bypass', async () => {
    const e = make();
    await e.handleChat(viewer, '!fila');
    await e.handleChat(viewer, '!fila');
    expect(notices.filter(n => n.cmd === 'queue')).toHaveLength(1);
    clock += 31_000;
    await e.handleChat(viewer, '!fila');
    await e.handleChat(mod, '!fila'); await e.handleChat(mod, '!fila');
    expect(notices.filter(n => n.cmd === 'queue')).toHaveLength(4);
  });

  it('renamed and disabled commands', async () => {
    const e = make();
    e.settings.commands.request.name = '!pedir';
    await e.handleChat(viewer, `!musica ${link(1)}`);
    expect(e.publicState().current).toBeNull();
    await e.handleChat(viewer, `!pedir ${link(1)}`);
    expect(e.publicState().current).not.toBeNull();
    e.settings.commands.skip.enabled = false;
    await e.handleChat(viewer, '!pular');
    expect(e.publicState().current).not.toBeNull();
  });

  it('volume and pause need permission', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(viewer, '!volume 10');
    await e.handleChat(viewer, '!pausar');
    expect(e.publicState()).toMatchObject({ volume: 50, paused: false });
    await e.handleChat(mod, '!volume 10');
    await e.handleChat(mod, '!pausar');
    expect(e.publicState()).toMatchObject({ volume: 10, paused: true });
    await e.handleChat(mod, '!volume 200');
    expect(lastNotice().text).toMatch(/0 a 100/);
  });
});

describe('panel actions', () => {
  it('reorder rejects stale key lists; playNow and moveToTop', async () => {
    const e = make();
    for (const n of [1, 2, 3, 4]) await e.handleChat(owner, `!musica ${link(n)}`);
    const keys = e.publicState().queue.map(t => t.key);
    expect(e.reorder([keys[2], keys[0]])).toBe(false);
    expect(e.reorder([keys[2], keys[1], keys[0]])).toBe(true);
    expect(e.publicState().queue.map(t => t.videoId)).toEqual([vid(4), vid(3), vid(2)]);
    e.moveToTop(keys[0]);
    expect(e.publicState().queue[0].videoId).toBe(vid(2));
    e.playNow(keys[1]);
    expect(e.publicState().current?.videoId).toBe(vid(3));
  });

  it('restores from snapshot', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(viewer, `!musica ${link(2)}`);
    const restored = new MusicEngine({ channelLogin: 'canal', settings: DEFAULT_MUSIC_SETTINGS, resolver: fakeResolver(),
      effects: { changed() {}, event() {}, notice() {}, reply() {}, seek() {} }, snapshot: e.snapshot() });
    expect(restored.publicState().current?.videoId).toBe(vid(1));
    expect(restored.publicState().queue[0].videoId).toBe(vid(2));
  });
});

describe('stuck tracks', () => {
  async function playing() {
    const e = make();
    for (const n of [1, 2, 3, 4]) await e.handleChat(owner, `!musica ${link(n)}`);
    e.setPlayerConnected(true);
    return e;
  }
  const now = (e: MusicEngine) => e.publicState().current?.videoId;

  it('skips a track that does not move, but never one that plays, is paused or has no player', async () => {
    const e = await playing();
    for (let pos = 0; pos < 200; pos += 10) { clock += 10_000; e.playerProgress(e.publicState().playId, pos); e.checkStuck(); }
    expect(now(e)).toBe(vid(1));
    e.setPaused(true); clock += STUCK_MS * 3; e.checkStuck();
    e.setPaused(false); e.checkStuck();
    expect(now(e)).toBe(vid(1));
    e.setPlayerConnected(false); clock += STUCK_MS * 3; e.checkStuck();
    e.setPlayerConnected(true); e.checkStuck();
    expect(now(e)).toBe(vid(1));
    clock += STUCK_MS - 1; e.playerProgress(e.publicState().playId, 190); e.checkStuck();
    expect(now(e)).toBe(vid(1));
    clock += 1; e.checkStuck();
    expect(now(e)).toBe(vid(2));
    expect(events).toContain('music.failed');
  });

  it('stops after two in a row: then the player is the problem, not the songs', async () => {
    const e = await playing();
    for (let i = 0; i < 10; i++) { clock += STUCK_MS; e.checkStuck(); }
    expect(now(e)).toBe(vid(3));
    const id = e.publicState().playId;
    e.playerProgress(id, 0); e.playerProgress(id, 1);  // works again
    clock += STUCK_MS; e.checkStuck();
    expect(now(e)).toBe(vid(4));
  });

  it('cuts a stream nobody could recognise as live once it passes the limit', async () => {
    const e = await playing(), id = e.publicState().playId;
    e.playerProgress(id, 629);
    expect(now(e)).toBe(vid(1));
    e.playerProgress(id, 631);
    expect(now(e)).toBe(vid(2));
  });
});

describe('reviewed bugs', () => {
  it('refuses livestreams, alone or inside a playlist', async () => {
    const e = make({}, fakeResolver({ videos: async ids => new Map(ids.map(id => [id, { title: 't', durationSec: 0, live: id !== vid(12) }])) }));
    await e.handleChat(viewer, `!musica ${link(1)}`);
    expect(e.publicState().current).toBeNull();
    expect(lastNotice().text).toMatch(/ao vivo/);
    await e.handleChat(mod, '!musica https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG');
    expect([e.publicState().current, ...e.publicState().queue].map(t => t!.videoId)).toEqual([vid(12)]);
  });

  it('a search that did not answer is not "song not found"', async () => {
    const e = make({}, fakeResolver({ search: async () => { throw new SearchFailed(); } }));
    await e.handleChat(viewer, '!musica despacito');
    expect(lastNotice().text).toMatch(/não respondeu/);
  });

  it('song names with "youtube" or "spotify" are searched', async () => {
    const e = make();
    await e.handleChat(viewer, '!musica youtube rewind spotify');
    expect(e.publicState().current?.videoId).toBe(vid(99));
  });

  it('going back does not count twice, for neither of the two songs', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(other, `!musica ${link(2)}`);
    e.skip(); e.back(); e.skip();
    expect(e.publicState().ranking).toEqual([{ name: 'FULANO', count: 1 }, { name: 'BELTRANO', count: 1 }]);
  });

  it('fallback: keeps titles, keeps its place after an error, skips blocked songs', () => {
    const e = make({ fallback: { enabled: true, playlistId: 'x', shuffle: false, interruptForRequests: true } });
    e.setFallback([50, 51, 52, 53].map(n => ({ videoId: vid(n), title: `F${n}` })));
    expect(e.publicState().current?.title).toBe('F50');
    e.playerError(e.publicState().playId);
    expect(e.publicState().current?.title).toBe('F51');
    e.settings.rules.blockedVideos = [vid(52)];
    e.settings.rules.blockedKeywords = ['f53'];
    e.skip();
    expect(e.publicState().current?.title).toBe('F51');
    e.settings.rules.blockedKeywords = ['f'];
    e.skip();
    expect(e.publicState().current).toBeNull();
  });
});

describe('chat replies', () => {
  it('says who added which song and where it is in the queue', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await e.handleChat(other, `!musica ${link(2)}`);
    await e.handleChat(viewer, `!musica ${link(3)}`);
    expect(replies).toEqual([`🎵 @FULANO adicionou: Song ${vid(1)} · já vai tocar`, `🎵 @BELTRANO adicionou: Song ${vid(2)} · 1ª da fila`, `🎵 @FULANO adicionou: Song ${vid(3)} · 2ª da fila`]);
    expect(lastNotice().text).toBe(`🎵 @FULANO adicionou: Song ${vid(3)}`);  // the overlay stays short
  });
  it('names the songs of a playlist', async () => {
    const e = make();
    await e.handleChat(mod, '!musica https://www.youtube.com/playlist?list=PL1234567890abcdef');
    expect(replies.at(-1)).toBe(`🎶 @MODDY adicionou 5 músicas da playlist: Song ${vid(10)} · Song ${vid(11)} · Song ${vid(12)} e mais 2`);
  });
  it('answers votes once per person, pause and resume, but not the panel buttons', async () => {
    const e = make();
    await e.handleChat(owner, `!musica ${link(1)}`);
    replies = [];
    await e.handleChat(viewer, '!pular'); await e.handleChat(viewer, '!pular');
    await e.handleChat(viewer, '!pausar');  // not allowed: silent
    await e.handleChat(mod, '!pausar'); await e.handleChat(mod, '!continuar'); await e.handleChat(mod, '!continuar');
    e.setPaused(true);
    expect(replies).toEqual(['🗳️ @FULANO votou para pular (1/3)', '⏸️ @MODDY pausou a música', '▶️ @MODDY continuou a música']);
  });
});

it('a pause that belongs to the song that just left does not pause the new one', async () => {
  const e = make();
  await e.handleChat(mod, `!musica https://youtu.be/${vid(1)}`);
  await e.handleChat(mod, `!musica https://youtu.be/${vid(2)}`);
  await e.playerStarted(e.publicState().playId, 180, '');
  e.next('skipped');
  const id = e.publicState().playId;
  e.playerPaused(id, true);
  expect(e.publicState().paused).toBe(false);
  await e.playerStarted(id, 180, '');
  e.playerPaused(id, true);
  expect(e.publicState().paused).toBe(true);
  e.playerPaused(id, false);
  expect(e.publicState().paused).toBe(false);
});

describe('similar songs when the queue ends', () => {
  const song = (n: number, over = {}) => ({ videoId: vid(n), title: `Parecida ${n}`, durationSec: 200, ...over });
  const flush = () => new Promise(r => setTimeout(r));
  const cur = (e: MusicEngine) => e.publicState().current;
  const end = (e: MusicEngine) => e.playerEnded(e.publicState().playId);
  const start = (e: MusicEngine) => e.playerStarted(e.publicState().playId, 200, '');
  const setup = (list = [song(21), song(22)], over: Partial<MusicSettings> = {}) => {
    const asked: string[] = [];
    const e = make({ relatedWhenEmpty: true, ...over }, fakeResolver({ related: async id => { asked.push(id); return id === vid(1) ? list : [song(31)]; } }));
    return { e, asked };
  };

  it('goes on without silence, does not repeat, and continues from the last one when used up', async () => {
    const { e, asked } = setup([song(1), song(21), song(22), song(23, { title: 'Parecida 21 (Letra)' })]);
    await e.handleChat(viewer, `!musica ${link(1)}`);
    await start(e); await flush();
    end(e);
    expect(cur(e)).toMatchObject({ videoId: vid(21), source: 'related', requester: null });  // no wait
    end(e); expect(cur(e)?.videoId).toBe(vid(22));
    end(e); await flush();
    expect(cur(e)?.videoId).toBe(vid(31));
    expect(asked).toEqual([vid(1), vid(22)]);
  });

  it('skips blocked, long and live ones; a request cuts in and becomes the new start', async () => {
    const { e, asked } = setup([song(21), song(22, { title: 'Proibida' }), song(23, { durationSec: 9000 }), song(24, { live: true }), song(26, { durationSec: 30 }), song(25)]);
    e.settings.rules.blockedVideos = [vid(21)]; e.settings.rules.blockedKeywords = ['proibida'];
    await e.handleChat(viewer, `!musica ${link(1)}`);
    end(e); await flush();
    expect(cur(e)?.videoId).toBe(vid(25));
    await e.handleChat(viewer, `!musica ${link(2)}`);
    expect(cur(e)?.videoId).toBe(vid(2));
    end(e); await flush();
    expect(asked.at(-1)).toBe(vid(2));
  });

  it('off by default, gives way to the backup playlist, and stops when turned off', async () => {
    const off = setup(undefined, { relatedWhenEmpty: false });
    await off.e.handleChat(viewer, `!musica ${link(1)}`); end(off.e); await flush();
    expect(cur(off.e)).toBeNull();
    off.e.updateSettings({ ...off.e.settings, relatedWhenEmpty: true }); await flush();
    expect(cur(off.e)?.source).toBe('related');
    off.e.updateSettings({ ...off.e.settings, relatedWhenEmpty: false }); await flush();
    expect(cur(off.e)).toBeNull();
    const fb = setup(undefined, { fallback: { enabled: true, playlistId: 'x', shuffle: false, interruptForRequests: true } });
    fb.e.setFallback([{ videoId: vid(50) }]);
    await fb.e.handleChat(viewer, `!musica ${link(1)}`); await start(fb.e); end(fb.e); await flush();
    expect(cur(fb.e)?.source).toBe('fallback');
    expect(fb.asked).toEqual([]);
  });

  it('finding nothing does not ask again and again; a request during the search wins', async () => {
    const { e, asked } = setup([]);
    e.setPlayerConnected(true);
    await e.handleChat(viewer, `!musica ${link(1)}`); end(e); await flush();
    for (let i = 0; i < 5; i++) { e.checkStuck(); await flush(); }
    expect(asked).toHaveLength(1);
    clock += 61_000; e.checkStuck(); await flush();
    expect(asked).toHaveLength(2);
    let answer!: (v: { videoId: string; title: string }[]) => void;
    const slow = make({ relatedWhenEmpty: true }, fakeResolver({ related: () => new Promise(r => { answer = r; }) }));
    await slow.handleChat(viewer, `!musica ${link(1)}`); end(slow);
    await slow.handleChat(viewer, `!musica ${link(2)}`);
    answer([song(21)]); await flush();
    expect(cur(slow)?.videoId).toBe(vid(2));
  });
});

describe('shortcuts', () => {
  it('rewinds and forwards inside the song, adding up quick presses, without passing the end', async () => {
    const seeks: number[] = [];
    const e = make();
    (e as any).fx.seek = (_: number, p: number) => seeks.push(p);
    e.shortcut('rewind');  // nothing playing
    await e.handleChat(viewer, `!musica ${link(1)}`);
    const id = e.publicState().playId;
    e.shortcut('forward');  // not started yet
    await e.playerStarted(id, 100, ''); e.playerProgress(id, 50);
    e.shortcut('rewind'); e.shortcut('rewind');
    e.playerProgress(id, 4); e.shortcut('rewind');
    e.playerProgress(id, 95); e.shortcut('forward');
    e.playerProgress(id, 99); e.shortcut('forward');
    expect(seeks).toEqual([40, 30, 0, 97, 99]);
    expect(e.publicState().playId).toBe(id);
  });

  it('pauses, continues and changes the volume', async () => {
    const e = make();
    await e.handleChat(viewer, `!musica ${link(1)}`);
    e.shortcut('toggle'); expect(e.publicState().paused).toBe(true);
    e.shortcut('toggle'); expect(e.publicState().paused).toBe(false);
    const v = e.publicState().volume;
    e.shortcut('volumeUp'); e.shortcut('volumeUp'); e.shortcut('volumeDown');
    expect(e.publicState().volume).toBe(v + 5);
  });

  it('back also reaches automatic songs, does not queue them, and never brings a blocked one', () => {
    const e = make({ fallback: { enabled: true, playlistId: 'x', shuffle: false, interruptForRequests: true } });
    e.setFallback([50, 51, 52].map(n => ({ videoId: vid(n), title: `F${n}` })));
    e.shortcut('skip'); e.shortcut('skip');
    e.settings.rules.blockedVideos = [vid(51)];
    e.shortcut('back');
    expect(e.publicState().current?.videoId).toBe(vid(50));
    expect(e.publicState().queue).toEqual([]);
  });
});
