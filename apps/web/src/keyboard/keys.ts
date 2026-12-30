const CODES: Record<string, string> = { ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', ControlLeft: 'CTRL', ControlRight: 'CTRL', AltLeft: 'ALT', AltRight: 'ALT', Tab: 'TAB', Escape: 'ESC', Space: 'SPACE', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT' };
/** browser key code -> the names the OBS script uses */
export const keyId = (code: string): string | null => (Object.hasOwn(CODES, code) ? CODES[code] : null) ?? /^(?:Key([A-Z])|Digit([1-5]))$/.exec(code)?.slice(1).find(Boolean) ?? null;

const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every(k => b.has(k));

/** keys coming from the OBS script; it repeats the current state every second */
export function watchObsKeys(onChange: (down: Set<string>) => void): () => void {
  let last = new Set<string>();
  const on = (e: Event) => {
    const keys = (e as CustomEvent<{ keys?: unknown } | null>).detail?.keys;
    if (!Array.isArray(keys)) return;
    const now = new Set(keys.filter((k): k is string => typeof k === 'string'));
    if (!same(last, now)) onChange(last = now);
  };
  window.addEventListener('kashKeys', on);
  return () => window.removeEventListener('kashKeys', on);
}

/** keys pressed while the settings page itself is in front, to try the look without OBS */
export function watchPageKeys(onChange: (down: Set<string>) => void): () => void {
  let down = new Set<string>();
  const set = (id: string | null, on: boolean) => { if (!id || down.has(id) === on) return; down = new Set(down); on ? down.add(id) : down.delete(id); onChange(down); };
  const typing = (e: Event) => e.target instanceof HTMLElement && !!e.target.closest('input, select, textarea');
  const kd = (e: KeyboardEvent) => { if (typing(e)) return; if ((e.code === 'Space' || e.code.startsWith('Arrow')) && e.target === document.body) e.preventDefault(); set(keyId(e.code), true); };
  const ku = (e: KeyboardEvent) => set(keyId(e.code), false);
  const mouse = (on: boolean) => (e: MouseEvent) => set(e.button === 0 ? 'MOUSE1' : e.button === 2 ? 'MOUSE2' : null, on);
  const md = mouse(true), mu = mouse(false), clear = () => { if (down.size) onChange(down = new Set()); };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('mousedown', md); window.addEventListener('mouseup', mu); window.addEventListener('blur', clear);
  return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('mousedown', md); window.removeEventListener('mouseup', mu); window.removeEventListener('blur', clear); };
}

const DEMO = ['W', 'W SHIFT', 'W A', 'W', 'W D SPACE', 'D', 'S', 'A MOUSE2', 'W MOUSE1 MOUSE2', 'W E', 'UP', 'UP LEFT', 'RIGHT 2'];
export const demoKeys = (ms: number) => new Set(DEMO[Math.floor(ms / 450) % DEMO.length].split(' '));
