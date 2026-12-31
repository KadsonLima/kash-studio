/** what the drawing needs, in the browser's "standard" button order */
export interface PadState { buttons: number[]; axes: number[] }
export const EMPTY_PAD: PadState = { buttons: Array(18).fill(0), axes: [0, 0, 0, 0] };

/** radial deadzone, rescaled so movement starts at zero right outside it */
export function stick(x: number, y: number, dead: number): [number, number] {
  const len = Math.hypot(x, y);
  if (len <= dead || !len) return [0, 0];
  const k = Math.min(1, (len - dead) / (1 - dead)) / len;
  return [x * k, y * k];
}

const round = (n: number) => Math.round(n * 100) / 100;

export function readPad(g: Pick<Gamepad, 'buttons' | 'axes'>, dead: number): PadState {
  const [lx, ly] = stick(g.axes[0] ?? 0, g.axes[1] ?? 0, dead), [rx, ry] = stick(g.axes[2] ?? 0, g.axes[3] ?? 0, dead);
  return {
    buttons: EMPTY_PAD.buttons.map((_, i) => { const b = g.buttons[i]; return b ? round(b.pressed ? Math.max(b.value, 0.01) : b.value) : 0; }),
    axes: [lx, ly, rx, ry].map(round),
  };
}

export const isIdle = (p: PadState) => p.buttons.every(b => b < 0.05) && p.axes.every(a => a === 0);
const same = (a: PadState, b: PadState) => a.buttons.every((v, i) => v === b.buttons[i]) && a.axes.every((v, i) => v === b.axes[i]);

/**
 * Follows a gamepad frame by frame and reports only changes. `pad` -1 means the last one that was used:
 * many PCs list a second, virtual controller that never moves.
 */
export function watchPad(opts: { pad: number; deadzone: number }, onChange: (p: PadState | null, info: { id: string; standard: boolean } | null) => void): () => void {
  let frame = 0, chosen = -1, last: PadState | null = null, lastId = '';
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const list = [...navigator.getGamepads()].filter((g): g is Gamepad => !!g?.connected);
    let g: Gamepad | undefined;
    if (opts.pad >= 0) g = list.find(x => x.index === opts.pad);
    else {
      g = list.find(x => x.index === chosen);
      const used = list.find(x => !isIdle(readPad(x, Math.max(0.2, opts.deadzone))));
      if (used && (!g || isIdle(readPad(g, opts.deadzone)))) g = used;
      g ??= list[0];
    }
    chosen = g?.index ?? -1;
    if (!g) { if (last) { last = null; lastId = ''; onChange(null, null); } return; }
    const now = readPad(g, opts.deadzone);
    if (last && lastId === g.id && same(last, now)) return;
    last = now; lastId = g.id;
    onChange(now, { id: g.id, standard: g.mapping === 'standard' });
  };
  tick();
  return () => cancelAnimationFrame(frame);
}

/** a made-up player, so the look can be judged without a controller in hand */
export function demoPad(ms: number): PadState {
  const t = ms / 1000, buttons = Array(18).fill(0), beat = Math.floor(t * 2.2);
  if (t * 2.2 % 1 < 0.6) buttons[[0, 2, 1, 3, 5, 12, 15, 13, 14, 4, 0, 9][beat % 12]] = 1;
  buttons[7] = round(Math.max(0, Math.sin(t * 1.3)));
  buttons[6] = round(Math.max(0, Math.sin(t * 0.9 + 2)));
  return { buttons, axes: [Math.cos(t * 1.6) * 0.9, Math.sin(t * 1.6) * 0.9, Math.sin(t * 1.1) * 0.8, Math.cos(t * 2.3) * 0.4].map(round) };
}

/** buttons counted as pressed, by number. A trigger resting half way must not fire again and again */
export function pressedIn(before: ReadonlySet<string>, p: PadState): ReadonlySet<string> {
  const now = p.buttons.flatMap((v, i) => (v > 0 && (i !== 6 && i !== 7 || v >= (before.has(String(i)) ? 0.1 : 0.3)) ? [String(i)] : []));
  return now.length === before.size && now.every(i => before.has(i)) ? before : new Set(now);
}
