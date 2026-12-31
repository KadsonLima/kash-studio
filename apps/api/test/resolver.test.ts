import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchFailed } from '@kash/music-engine';
import { createResolver } from '../src/resolver.ts';

const answer = (status: number, body: unknown = {}) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
afterEach(() => vi.unstubAllGlobals());

describe('youtube resolver', () => {
  it('quota or server errors are not "no result", and are not remembered', async () => {
    const r = createResolver('k');
    answer(403);
    await expect(r.search('despacito')).rejects.toBeInstanceOf(SearchFailed);
    answer(200, { items: [{ id: { videoId: 'aaaaaaaaaaa' } }] });
    expect(await r.search('despacito')).toEqual({ videoId: 'aaaaaaaaaaa' });
  });

  it('the same search is paid for once, found or not', async () => {
    const r = createResolver('k');
    answer(200, { items: [{ id: { videoId: 'aaaaaaaaaaa' } }] });
    await r.search('Despacito'); await r.search('  despacito ');
    expect(fetch).toHaveBeenCalledTimes(1);
    answer(200, { items: [] });
    expect(await r.search('xyz')).toBeNull(); expect(await r.search('xyz')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('marks live and scheduled streams', async () => {
    const v = (id: string, duration: string, liveBroadcastContent: string) => ({ id, snippet: { title: id, liveBroadcastContent }, contentDetails: { duration }, status: {} });
    answer(200, { items: [v('aaaaaaaaaaa', 'P0D', 'live'), v('bbbbbbbbbbb', 'P0D', 'none'), v('ccccccccccc', 'PT3M', 'none')] });
    const m = await createResolver('k').videos(['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']);
    expect([...m.values()].map(x => !!x?.live)).toEqual([true, true, false]);
  });
});

describe('similar songs', () => {
  const id = (c: string) => c.repeat(11);
  const youtube = (mixes: Record<string, string[]>, found: string[] = []) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = new URL(url), json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (u.pathname.endsWith('/search')) return json({ items: found.map(videoId => ({ id: { videoId } })) });
    if (u.pathname.endsWith('/videos')) return json({ items: u.searchParams.get('id')!.split(',').map(v => ({ id: v, snippet: { title: v }, contentDetails: { duration: 'PT3M' }, status: { embeddable: v !== id('n') } })) });
    const list = mixes[u.searchParams.get('playlistId')!.slice(2)];
    return list ? json({ items: list.map(videoId => ({ contentDetails: { videoId } })) }) : json({}, 404);
  }));
  const calls = (part: string) => (fetch as any).mock.calls.filter(([u]: [string]) => u.includes(part)).length;

  it("uses the video's mix, without itself, what cannot play and what is in every mix; asks once", async () => {
    youtube({ [id('a')]: [id('a'), id('b'), id('x'), id('n'), id('c')], kJQP7kiw5Fk: [id('x'), id('b')], '9bZkp7q19f0': [id('x')] });
    const r = createResolver('k');
    expect((await r.related(id('a'), 'Song')).map(v => v.videoId)).toEqual([id('b'), id('c')]);
    await r.related(id('a'), 'Song');
    expect(calls('playlistItems')).toBe(7);  // the two references without a mix are asked again expect(calls('/search')).toBe(0);
  });

  it('without a mix, searches the name', async () => {
    youtube({}, [id('d')]);
    expect(await createResolver('k').related(id('a'), 'Song')).toMatchObject([{ videoId: id('d'), durationSec: 180 }]);
  });
});
