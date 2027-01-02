import { useEffect, useRef, useState, type DragEvent, type PointerEvent, type ReactNode } from 'react';
import { Copy, ImagePlus, Images, Link2, Palette, Play, Trash2, Type } from 'lucide-react';
import { FONTS, KEYBOARD_LAYOUTS, KEY_LABELS, PHOTO_LOOKS, keyboardMargin, type KeyLetter, type KeyPhotos, type KeyboardArt, type KeyboardConfig, type PhotoLook } from '@kash/contracts';
import { linksIn, openLink } from '../lib/pictureLink.ts';
import { Button, Card, Field, Input, Select, useAction, useToast } from '../shell/ui.tsx';
import { KeyboardView } from './KeyboardView.tsx';
import { LetterPlace } from './LetterPlace.tsx';
import { MAX_ZOOM, assignFiles, buildPictureKeys, crop, drawFace, faceOf, keyWidth, readPicture, withoutKey, type KeyPicture } from './keyPictures.ts';

const NONE: ReadonlySet<string> = new Set(), IMAGES = 'image/png,image/jpeg,image/webp,image/gif,image/avif';
const nameOf = (id: string) => KEY_LABELS[id] ?? id;

type Slider = [key: { [K in keyof PhotoLook]: PhotoLook[K] extends number ? K : never }[keyof PhotoLook], label: string, max: number, step: number, show: (v: number) => string, min?: number];
const pct = (v: number) => `${Math.round(v * 100)}%`;
const PRESSED: Slider[] = [['glow', 'Brilho em volta', 1, 0.05, pct], ['boost', 'Força da imagem acesa', 2, 0.05, pct, 1], ['zoom', 'Imagem cresce', 0.4, 0.01, pct], ['sink', 'Tecla afunda', 1, 0.05, pct], ['speed', 'Tempo para acender', 600, 10, v => (v ? `${v} ms` : 'na hora')]];
const RELEASED: Slider[] = [['dim', 'Luz da imagem', 1, 0.05, pct], ['gray', 'Tirar a cor', 1, 0.05, pct], ['vignette', 'Sombra nas bordas', 1, 0.05, pct]];
const COLORS: [key: 'back' | 'borderColor' | 'borderOn' | 'letterColor' | 'letterOn', label: string][] = [['back', 'Fundo'], ['borderColor', 'Borda'], ['borderOn', 'Borda acesa'], ['letterColor', 'Letra'], ['letterOn', 'Letra acesa']];

/** click a key, choose any picture, drag it into place. The originals live only in this tab: what is saved is each picture as framed, and the look. */
export function KeyPicturesCard({ config: c, src, onArt, onChange }: { config: KeyboardConfig; src?: string; onArt: (art: KeyboardArt, blob: Blob, photos: KeyPhotos) => void; onChange: (p: Partial<KeyboardConfig>) => void }) {
  const { run, busy } = useAction(), toast = useToast();
  const [pics, setPics] = useState<ReadonlyMap<string, KeyPicture>>(new Map());
  const [sel, setSel] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [play, setPlay] = useState<ReadonlySet<string> | null>(null);
  const input = useRef<HTMLInputElement>(null), target = useRef<string | undefined>(undefined);
  const l = KEYBOARD_LAYOUTS[c.layout], order = l.keys.map(k => k[0]), own = c.skin === 'upload' ? c.art : null;
  const photos = own ? c.photos : null, look = photos?.look ?? PHOTO_LOOKS.glow.look;
  const has = (id: string) => !!own?.parts[id];
  const current = sel && order.includes(sel) ? sel : null, pic = current ? pics.get(current) : undefined;

  // shows the movement, key by key
  const beat = useRef(0);
  useEffect(() => {
    if (!play) return;
    const t = setTimeout(() => setPlay(p => { if (!p) return p; if (p.size) return NONE; const ids = order.filter(id => photos?.keys[id as keyof KeyPhotos['keys']]); return ids.length ? new Set([ids[beat.current++ % ids.length]]) : null; }), play.size ? 420 : 260);
    return () => clearTimeout(t);
  });

  // redraw the sheet a moment after the last change; an older drawing still running is thrown away
  const latest = useRef({ own, src, onArt, photos, look }); latest.current = { own, src, onArt, photos, look };
  useEffect(() => {
    if (!pics.size) return;
    let stop = false;
    const t = setTimeout(() => void run('draw', async () => {
      const { own, src } = latest.current, r = await buildPictureKeys(pics, c.layout, own && { art: own, url: src ?? `/media/${own.asset}` });
      if (stop) return;
      const { photos, look } = latest.current, keys = { ...photos?.keys } as Record<string, { color: string }>;
      for (const [id, p] of pics) keys[id] ??= { color: p.color };
      latest.current.onArt(r.art, r.blob, { look, keys: keys as KeyPhotos['keys'] });
    }), 180);
    return () => { stop = true; clearTimeout(t); };
  }, [pics, c.layout, run]);

  const change = (id: string, p: Partial<KeyPicture>) => setPics(m => { const was = m.get(id); return was ? new Map(m).set(id, { ...was, ...p }) : m; });
  const mayStart = () => !(c.skin === 'drawn' && c.art && !pics.size) || confirm('Você tem um desenho guardado nas teclas. Começar um novo com imagens? O guardado é apagado quando você publicar.');
  const put = async (files: File[], from?: string) => {
      const where = assignFiles(files, order, new Set(order.filter(has)), from), ready: [string, KeyPicture][] = [];
      if (!where.size) throw new Error('todas as teclas já têm imagem: solte em cima da que você quer trocar');
      for (const [id, f] of where) ready.push([id, await readPicture(f, c.colors.pressed)]);
      // a new picture brings its own light
      if (photos) onChange({ photos: { ...photos, keys: { ...photos.keys, ...Object.fromEntries(ready.filter(([id]) => id in photos.keys).map(([id, p]) => [id, { ...photos.keys[id as keyof KeyPhotos['keys']], color: p.color }])) } } });
      setPics(m => new Map([...m, ...ready])); setSel(ready[0][0]);
  };
  const add = (list: FileList | null, from?: string) => {
    const files = [...(list ?? [])].filter(f => f.type.startsWith('image/'));
    if (files.length && mayStart()) void run('read', () => put(files, from));
  };
  /** one link for this key, or several: the others fill the next free keys. A link that fails does not stop the others */
  const addLinks = async (text: string, from?: string): Promise<boolean> => {
    const links = linksIn(text).slice(0, order.length);
    if (!links.length) { toast('error', 'cole o endereço de uma imagem, que comece com https://'); return false; }
    if (!mayStart()) return false;
    return !!await run('link', async () => {
      const got = await Promise.allSettled(links.map(openLink)), files = got.flatMap(g => (g.status === 'fulfilled' ? [g.value] : [])), bad = got.find(g => g.status === 'rejected');
      if (files.length) await put(files, from);
      if (bad) throw files.length ? new Error(`${links.length - files.length} de ${links.length} links não abriram: ${(bad.reason as Error).message}`) : bad.reason;
      return true;
    });
  };
  const choose = (id?: string) => { target.current = id; if (input.current) { input.current.multiple = !id; input.current.value = ''; input.current.click(); } };
  const remove = (id: string) => { setPics(m => { const n = new Map(m); n.delete(id); return n; }); setSel(null); onChange(withoutKey(c, id)); };
  const setLook = (p: Partial<PhotoLook>) => photos && onChange({ photos: { ...photos, look: { ...photos.look, ...p } } });
  const colorOf = (id: string) => photos?.keys[id as keyof KeyPhotos['keys']]?.color;
  const paint = (ids: string[], color: string) => photos && onChange({ photos: { ...photos, keys: { ...photos.keys, ...Object.fromEntries(ids.map(id => [id, { ...photos.keys[id as keyof KeyPhotos['keys']], color }])) } } });
  /** places the letter on these keys; without a place it goes back to the corner or the middle */
  const place = (ids: string[], letter?: KeyLetter, look?: Partial<PhotoLook>) => photos && onChange({ photos: { look: { ...photos.look, ...look }, keys: { ...photos.keys, ...Object.fromEntries(ids.map(id => { const { letter: _, ...k } = photos.keys[id as keyof KeyPhotos['keys']]!; return [id, letter ? { ...k, letter } : k]; })) } } });
  const all = Object.keys(photos?.keys ?? {}), moved = all.some(id => photos!.keys[id as keyof KeyPhotos['keys']]!.letter);
  const styled = (l: PhotoLook) => ({ ...l, letterFont: look.letterFont, letterCut: look.letterCut });  // a ready style keeps the user's letter
  const slider = ([key, label, max, step, show, min = 0]: Slider) => <Field key={key} label={`${label}: ${show(look[key])}`}><input type="range" className="w-full accent-accent" min={min} max={max} step={step} value={look[key]} onChange={e => setLook({ [key]: Number(e.target.value) })} /></Field>;
  const drop = (id?: string) => ({
    onDragOver: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(id ?? 'all'); },
    onDragLeave: () => setOver(null),
    onDrop: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(null); const link = e.dataTransfer.getData('text/uri-list'); if (e.dataTransfer.files.length) add(e.dataTransfer.files, id); else if (link) void addLinks(link, id); },
  });
  const free = order.filter(id => !has(id));

  return <Card title="Uma imagem em cada tecla" action={<Button size="sm" onClick={() => choose()} busy={busy === 'read'}><Images size={14} />Enviar várias</Button>}>
    <input ref={input} type="file" accept={IMAGES} className="hidden" aria-label="Imagens das teclas" onChange={e => add(e.target.files, target.current)} />
    <p className="mb-4 text-sm text-mute">Clique em uma tecla e cole o link da imagem ou envie um arquivo: um personagem, uma splash art, uma foto. Ela fica apagada e acende quando você aperta. Depois mexa no brilho, no movimento, na borda e na letra. Também dá para arrastar as imagens para cá.</p>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div {...drop()} className={`checker rounded-lg p-4 ${over === 'all' ? 'outline-2 outline-accent' : ''}`}>
        <div className="relative mx-auto" style={{ maxWidth: l.width * 110 }}><Trim c={c}>
          <KeyboardView config={{ ...c, mouse: false, fx: { ...c.fx, effect: 'none' } }} down={play ?? (current ? new Set([current]) : NONE)} artSrc={src} />
          {l.keys.map(([id, x, y, w = 1]) => <button key={id} type="button" {...drop(id)} aria-pressed={current === id} aria-label={has(id) ? `Tecla ${nameOf(id)}: ajustar imagem` : `Tecla ${nameOf(id)}: escolher imagem`}
            onClick={() => setSel(id)}
            className={`group absolute cursor-pointer rounded-lg border-2 ${over === id || current === id ? 'border-accent' : has(id) ? 'border-transparent hover:border-white/50' : 'border-dashed border-white/40 hover:border-accent'}`}
            style={{ left: `${(x / l.width) * 100}%`, top: `${(y / l.height) * 100}%`, width: `${(w / l.width) * 100}%`, height: `${100 / l.height}%` }}>
            {!has(id) && <ImagePlus size={14} aria-hidden="true" className="absolute top-1.5 right-1.5 text-white/70 group-hover:text-accent" />}
          </button>)}
        </Trim></div>
        {photos && <div className="mt-4 flex justify-center"><Button size="sm" aria-pressed={!!play} onClick={() => setPlay(p => (p ? null : NONE))}><Play size={14} />{play ? 'Parar' : 'Ver o efeito'}</Button></div>}
      </div>

      <div className="space-y-4">
        {current && has(current) ? <>
          <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Tecla {nameOf(current)}</h3>{pic && <span className="text-xs text-mute">Arraste a imagem para enquadrar</span>}</div>
          {pic ? <><Framing id={current} w={keyWidth(c.layout, current)} pic={pic} radius={c.radius} color={colorOf(current) ?? pic.color} onChange={p => change(current, p)} />
            <Field label={`Zoom: ${Math.round(pic.zoom * 100)}%`}><input type="range" className="w-full accent-accent" min={1} max={MAX_ZOOM} step={0.05} value={pic.zoom} onChange={e => change(current, { zoom: Number(e.target.value) })} /></Field></>
            : <p className="text-sm text-mute">Para mudar o enquadramento desta tecla, escolha a imagem de novo. O resto você ajusta normalmente.</p>}
          {colorOf(current) && (look.letter === 'none'
            ? <div className="rounded-lg border border-line p-3 text-sm text-mute"><p>Se a letra já vem pintada na sua imagem, ela não se mexe sozinha. Troque por uma imagem sem letra e coloque a letra por aqui.</p><Button size="sm" className="mt-3" onClick={() => setLook({ letter: 'center' })}><Type size={14} />Colocar letra</Button></div>
            : <LetterPlace key={current} id={current} config={c} src={src} many={all.length > 1} onChange={l => place([current], l)} onAll={l => place(all, l)} />)}
          <div className="flex flex-wrap items-center gap-2">
            {colorOf(current) && <><label className="flex items-center gap-2 text-[13px] text-mute"><input type="color" value={colorOf(current)} onChange={e => paint([current], e.target.value.toUpperCase())} className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-line bg-bg p-0.5" />Cor do brilho</label>
              <Button size="sm" variant="quiet" onClick={() => paint(Object.keys(photos!.keys), colorOf(current)!)}><Palette size={14} />Esta cor em todas</Button></>}
            <Button size="sm" onClick={() => choose(current)}><ImagePlus size={14} />Trocar</Button>
            {pic && free.length > 0 && <Button size="sm" onClick={() => setPics(m => new Map([...m, ...free.map(id => [id, { ...pic }] as [string, KeyPicture])]))}><Copy size={14} />Usar nas vazias</Button>}
            <Button size="sm" variant="quiet" onClick={() => remove(current)}><Trash2 size={14} />Tirar</Button>
          </div>
          <LinkField key={`link${current}`} label="Trocar por outro link" busy={busy === 'link'} onUse={t => addLinks(t, current)} />
        </> : current ? <>
          <h3 className="text-sm font-semibold">Tecla {nameOf(current)}</h3>
          <LinkField key={`link${current}`} label="Link da imagem" focus busy={busy === 'link'} onUse={t => addLinks(t, current)} />
          <p className="text-xs text-mute">No site da imagem, clique nela com o botão direito e use <b className="text-ink">Copiar endereço da imagem</b>. Se colar vários links de uma vez, cada um vai para uma tecla vazia.</p>
          <Button onClick={() => choose(current)} busy={busy === 'read'}><ImagePlus size={15} />Enviar arquivo</Button>
        </> : <p className="text-sm text-mute">{free.length === order.length ? 'Comece por qualquer tecla. As que ficarem sem imagem continuam com o visual simples.' : 'Clique em uma tecla com imagem para enquadrar, trocar ou tirar.'}</p>}
        <p className="text-xs text-mute">PNG, JPG ou WebP. GIF fica parado. Use imagens que você pode mostrar na live. Clique em Publicar para mudar no OBS.</p>
      </div>
    </div>

    {photos && <div className="mt-6 border-t border-line pt-5">
      <div role="radiogroup" aria-label="Estilos prontos" className="flex flex-wrap items-center gap-2"><span className="mr-1 text-sm font-semibold">Estilo</span>
        {Object.entries(PHOTO_LOOKS).map(([id, p]) => { const on = JSON.stringify(styled(p.look)) === JSON.stringify(look); return <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setLook(styled(p.look))} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent-soft' : 'border-line hover:border-mute'}`}>{p.name}</button>; })}
      </div>
      <div className="mt-5 grid gap-x-8 gap-y-6 md:grid-cols-3">
        <div className="space-y-3"><h3 className="text-sm font-semibold">Ao apertar</h3>{PRESSED.map(slider)}</div>
        <div className="space-y-3"><h3 className="text-sm font-semibold">Solta</h3>{RELEASED.map(slider)}
          <Field label={`Cantos arredondados: ${Math.round(c.radius * 200)}%`}><input type="range" className="w-full accent-accent" min={0} max={0.5} step={0.02} value={c.radius} onChange={e => onChange({ radius: Number(e.target.value) })} /></Field></div>
        <div className="space-y-3"><h3 className="text-sm font-semibold">Borda e letra</h3>{slider(['border', 'Borda', 6, 0.5, v => (v ? `${v} px` : 'sem')])}
          <Field label="Letra"><Select value={look.letter} onChange={e => { const letter = e.target.value as PhotoLook['letter']; if (letter === 'none') setLook({ letter }); else place(all, undefined, { letter }); }}><option value="corner">No canto</option><option value="center">No meio</option><option value="none">Sem letra</option></Select></Field>
          {look.letter !== 'none' && <>
            {moved && <p className="text-xs text-mute">Escolher um lugar aqui desfaz as letras que você arrastou.</p>}
            <Field label="Fonte da letra"><Select value={look.letterFont} onChange={e => setLook({ letterFont: e.target.value as PhotoLook['letterFont'] })}>{FONTS.map(f => <option key={f} value={f}>{f}</option>)}</Select></Field>
            {slider(['letterSize', 'Tamanho em todas', 2, 0.1, pct, 0.3])}{slider(['letterCut', 'Letra cortada', 1, 0.05, v => (v ? pct(v) : 'não')])}
          </>}
          <div className="grid grid-cols-2 gap-2">{COLORS.map(([k, label]) => <label key={k} className="flex items-center gap-2 text-[13px] text-mute"><input type="color" value={look[k]} onChange={e => setLook({ [k]: e.target.value.toUpperCase() })} className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-line bg-bg p-0.5" />{label}</label>)}</div></div>
      </div>
    </div>}
  </Card>;
}

function LinkField({ label, focus, busy, onUse }: { label: string; focus?: boolean; busy: boolean; onUse: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const use = async () => { if (await onUse(text)) setText(''); };
  return <Field label={label}><span className="flex gap-2">
    <Input autoFocus={focus} inputMode="url" placeholder="https://site.com/imagem.png" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (!busy) void use(); } }}
      onPaste={e => { const t = e.clipboardData.getData('text'); if (/\n/.test(t)) { e.preventDefault(); setText(t.trim().split(/\s+/).join(' ')); } }} />
    <Button onClick={use} disabled={!text.trim()} busy={busy}><Link2 size={15} />Usar</Button></span></Field>;
}

/** cancels the free space around the drawing, so the buttons over the keys can use plain percentages */
function Trim({ c, children }: { c: KeyboardConfig; children: ReactNode }) {
  const l = KEYBOARD_LAYOUTS[c.layout], m = keyboardMargin({ ...c, fx: { ...c.fx, effect: 'none' } }) / 100;
  return <div className="relative" style={{ aspectRatio: `${l.width} / ${l.height}` }}>
    <div className="absolute" style={{ left: `${(-m / l.width) * 100}%`, right: `${(-m / l.width) * 100}%`, top: `${(-m / l.height) * 100}%` }}>{Array.isArray(children) ? children[0] : children}</div>
    {Array.isArray(children) && children.slice(1)}
  </div>;
}

/** the key, large, with the picture following the pointer */
function Framing({ id, w, pic, radius, color, onChange }: { id: string; w: number; pic: KeyPicture; radius: number; color: string; onChange: (p: Partial<KeyPicture>) => void }) {
  const box = useRef<HTMLCanvasElement>(null), from = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  useEffect(() => {
    const el = box.current!, k = drawFace(w, pic);
    el.width = k.width; el.height = k.height; el.getContext('2d')!.drawImage(k, 0, 0);
  }, [w, pic]);
  const face = faceOf(w), clamp = (v: number) => Math.min(1, Math.max(0, v));
  /** moves the picture by a distance given in the key's own pixels */
  const by = (dx: number, dy: number, at: { px: number; py: number }) => {
    const [, , sw, sh] = crop(pic.img, face, pic), roomX = pic.img.width - sw, roomY = pic.img.height - sh, k = sw / face[0];
    onChange({ x: roomX > 0.5 ? clamp(at.px - (dx * k) / roomX) : at.px, y: roomY > 0.5 ? clamp(at.py - (dy * k) / roomY) : at.py });
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = from.current; if (!s) return;
    const k = face[0] / e.currentTarget.getBoundingClientRect().width;
    by((e.clientX - s.x) * k, (e.clientY - s.y) * k, s);
  };
  return <div className="checker flex justify-center rounded-lg p-6">
    <canvas ref={box} tabIndex={0} role="img" aria-label={`Enquadramento da tecla ${nameOf(id)}. Arraste, ou use as setas.`} className="cursor-grab touch-none active:cursor-grabbing" style={{ width: `min(100%, ${Math.min(420, 170 * w)}px)`, background: '#0A0A0E', border: '2px solid #fff', borderRadius: `${(radius * 100 * face[1]) / face[0]}% / ${radius * 100}%`, boxShadow: `0 0 14px ${color}, 0 0 28px ${color}` }}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, px: pic.x, py: pic.y }; }}
      onPointerMove={move} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
      onKeyDown={e => { const d = ({ ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] } as Record<string, [number, number]>)[e.key]; if (d) { e.preventDefault(); by(...d, { px: pic.x, py: pic.y }); } }} />
  </div>;
}
