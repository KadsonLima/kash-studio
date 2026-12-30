import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { cutMs, type Transition } from '@kash/contracts';
import { Button } from '../shell/ui.tsx';
import { canvasSize, createRenderer, loadFont, NO_PICTURES, type Pictures } from './render.ts';
import { RATE } from './sound.ts';

const REST = 900;  // time showing only the scene before the transition runs again
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** the transition running over two pretend scenes, swapped at the same moment OBS will swap the real ones */
export function Preview({ t, pics, sound }: { t: Transition; pics: Pictures; sound: Float32Array<ArrayBuffer>[] | null }) {
  const canvas = useRef<HTMLCanvasElement>(null), bar = useRef<HTMLInputElement>(null), clock = useRef<HTMLSpanElement>(null), scenes = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(() => !calm()), [loud, setLoud] = useState(false);
  const ms = useRef(0), flip = useRef(false), live = useRef({ t, pics, sound, loud }), audio = useRef<AudioContext | null>(null), source = useRef<AudioBufferSourceNode | null>(null);
  live.current = { t, pics, sound, loud };
  const [vw, vh] = canvasSize(t), k = 960 / Math.max(vw, vh), W = Math.round(vw * k), H = Math.round(vh * k);
  const show = useRef(() => {});

  const hush = () => { try { source.current?.stop(); } catch { /* it already ended */ } source.current = null; };
  useEffect(() => () => { hush(); void audio.current?.close(); }, []);
  const startSound = () => {
    hush();
    const { sound: s, loud: on } = live.current, a = audio.current;
    if (!s || !on || !a) return;
    const b = a.createBuffer(2, s[0].length, RATE); s.forEach((ch, i) => b.copyToChannel(ch, i));
    const n = a.createBufferSource(); n.buffer = b; n.connect(a.destination); n.start(); source.current = n;
  };

  useEffect(() => {
    const c = canvas.current!.getContext('2d')!, draw = createRenderer(W, H);
    show.current = () => {
      const { t: now, pics: p } = live.current, at = ms.current;
      draw(c, now, at, p);
      scenes.current!.dataset.second = String((at >= cutMs(now)) !== flip.current);
      if (bar.current) bar.current.value = String(Math.min(at, now.durationMs));
      if (clock.current) clock.current.textContent = `${(Math.min(at, now.durationMs) / 1000).toFixed(2)} s`;
    };
    show.current();
  }, [W, H]);
  useEffect(() => { show.current(); void loadFont(t.text.font).then(() => show.current()); }, [t, pics]);

  useEffect(() => {
    if (!playing) { hush(); return; }
    let frame = 0, last = performance.now();
    if (ms.current >= live.current.t.durationMs || ms.current === 0) { ms.current = 0; startSound(); }
    const tick = (now: number) => {
      ms.current += Math.min(100, now - last); last = now;
      if (ms.current > live.current.t.durationMs + REST) { ms.current = 0; flip.current = !flip.current; startSound(); }
      show.current();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  return <section className="overflow-hidden rounded-xl border border-line bg-card" aria-label="Prévia da transição">
    <div className="flex justify-center bg-black"><div ref={scenes} data-second="false" className="group relative overflow-hidden" style={{ aspectRatio: `${W} / ${H}`, width: '100%', maxWidth: `calc(56vh * ${W / H})` }}>
      <Scene name="Cena 1" className="bg-[linear-gradient(160deg,#27445c,#12202c)] group-data-[second=true]:hidden" />
      <Scene name="Cena 2" className="hidden bg-[linear-gradient(160deg,#5c3a27,#2c1812)] group-data-[second=true]:grid" />
      <canvas ref={canvas} width={W} height={H} className="absolute inset-0 h-full w-full" />
    </div></div>
    <div className="flex items-center gap-3 border-t border-line px-4 py-3">
      <Button size="icon" onClick={() => setPlaying(p => !p)} aria-label={playing ? 'Pausar' : 'Tocar'}>{playing ? <Pause size={16} /> : <Play size={16} />}</Button>
      <input ref={bar} type="range" min={0} max={t.durationMs} step={1} defaultValue={0} aria-label="Momento da transição" className="min-w-0 flex-1 accent-[#9146FF]" onChange={e => { setPlaying(false); ms.current = Number(e.target.value); show.current(); }} />
      <span ref={clock} className="w-14 text-right text-xs text-mute">0.00 s</span>
      <Button size="icon" disabled={!sound} aria-pressed={loud} aria-label={loud ? 'Desligar o som da prévia' : 'Ligar o som da prévia'} title={sound ? 'Som da prévia' : 'Esta transição não tem som'}
        onClick={() => { audio.current ??= new AudioContext(); void audio.current.resume(); live.current.loud = !loud; setLoud(!loud); if (loud) hush(); else { flip.current = !flip.current && ms.current >= cutMs(t); ms.current = 0; startSound(); setPlaying(true); } }}>{loud && sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</Button>
    </div>
  </section>;
}
const Scene = ({ name, className }: { name: string; className: string }) => <div className={`absolute inset-0 grid place-items-center text-2xl font-semibold text-white/50 ${className}`}>{name}</div>;

/** small still picture; runs while the pointer or the keyboard is on its button */
export function Thumb({ t, active }: { t: Transition; active: boolean }) {
  const el = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = el.current!.getContext('2d')!, draw = createRenderer(192, 108), still = ((t.durationMs - t.holdMs) / 2) * 0.62;
    if (!active || calm()) { draw(c, t, still, NO_PICTURES); return; }
    let frame = 0; const start = performance.now() - still;
    const tick = (now: number) => { draw(c, t, (now - start) % (t.durationMs + 300), NO_PICTURES); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [t, active]);
  return <canvas ref={el} width={192} height={108} className="block aspect-video w-full rounded-md bg-[#2b4a63]" aria-hidden="true" />;
}
