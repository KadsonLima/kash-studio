import { create } from 'zustand';
import type { WidgetComponent, WidgetDesign } from '@kash/contracts';

export type PreviewMode = 'playing' | 'paused' | 'idle' | 'fallback';

interface EditorState {
  design: WidgetDesign | null;
  savedJson: string;           // last draft stored on the server (dirty check)
  selected: string | null;
  past: WidgetDesign[];
  future: WidgetDesign[];
  zoom: number | 'fit';
  snap: boolean;
  preview: PreviewMode;
  styleClipboard: Pick<WidgetComponent, 'box' | 'text'> | null;
  lastMerge: { key: string; at: number } | null;

  load(d: WidgetDesign, saved?: boolean): void;
  /** mutate a copy; edits sharing a merge key within 800 ms collapse into one undo step (drags, typing) */
  edit(fn: (d: WidgetDesign) => void, merge?: string): void;
  editComponent(id: string, fn: (c: WidgetComponent) => void, merge?: string): void;
  undo(): void;
  redo(): void;
  select(id: string | null): void;
  set(p: Partial<Pick<EditorState, 'zoom' | 'snap' | 'preview' | 'styleClipboard' | 'savedJson'>>): void;
}

const LIMIT = 100;

export const useEditor = create<EditorState>((set, get) => ({
  design: null, savedJson: '', selected: null, past: [], future: [], zoom: 'fit', snap: true, preview: 'playing', styleClipboard: null, lastMerge: null,

  load: (d, saved = false) => set(s => ({ design: d, past: s.design ? [...s.past, s.design].slice(-LIMIT) : [], future: [], selected: null, lastMerge: null, ...(saved && { savedJson: JSON.stringify(d) }) })),

  edit: (fn, merge) => {
    const { design, past, lastMerge } = get();
    if (!design) return;
    const next = structuredClone(design);
    fn(next);
    const now = Date.now();
    const coalesce = merge && lastMerge?.key === merge && now - lastMerge.at < 800;
    set({ design: next, past: coalesce ? past : [...past, design].slice(-LIMIT), future: [], lastMerge: merge ? { key: merge, at: now } : null });
  },

  editComponent: (id, fn, merge) => get().edit(d => { const c = d.components.find(x => x.id === id); if (c) fn(c); }, merge && `${id}:${merge}`),

  undo: () => set(s => s.past.length && s.design ? { design: s.past.at(-1)!, past: s.past.slice(0, -1), future: [s.design, ...s.future], lastMerge: null } : s),
  redo: () => set(s => s.future.length && s.design ? { design: s.future[0], future: s.future.slice(1), past: [...s.past, s.design], lastMerge: null } : s),
  select: id => set({ selected: id }),
  set: p => set(p),
}));

export const isDirty = (s: EditorState) => !!s.design && JSON.stringify(s.design) !== s.savedJson;
export const newId = (type: string) => `${type}-${Math.random().toString(36).slice(2, 8)}`;
