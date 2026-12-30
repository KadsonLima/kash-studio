const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** what the user changed, in the shape PATCH /api/music/settings merges: top-level keys, or keys inside each section */
export function settingsPatch(saved: object, draft: object): Record<string, unknown> {
  const out: Record<string, unknown> = {}, before = saved as Record<string, unknown>;
  for (const [k, v] of Object.entries(draft)) {
    const old = before[k];
    if (same(v, old)) continue;
    out[k] = plain(v) && plain(old) ? Object.fromEntries(Object.entries(v).filter(([sub, x]) => !same(x, old[sub]))) : v;
  }
  return out;
}

/** one item per line; blank lines and surrounding spaces do not count */
export const parseLines = (text: string) => text.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 500);
/** Twitch logins are lowercase and people paste them with @ */
export const parseLogins = (text: string) => parseLines(text).map(x => x.replace(/^@/, '').toLowerCase()).filter(Boolean);
