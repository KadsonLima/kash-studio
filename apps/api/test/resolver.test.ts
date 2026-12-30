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
