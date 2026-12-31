import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { Twitch } from '../shell/brand.tsx';
import { PRESENTATIONS, PRESENTATION_IDS, THEMES, THEME_IDS, buildPreset, type Notice, type PublicState, type ThemeId } from '@kash/contracts';
import { useSession } from '../lib/session.tsx';
import { Mark } from '../shell/Logo.tsx';
import { WidgetPreview } from '../shell/music.tsx';
import { SAMPLE_TRACKS, sampleState } from '../widget/sample.ts';
import tour from '../assets/tour.mp4';
import tourPoster from '../assets/tour.jpg';

// Scripted, fictional chat. Nothing here connects to Twitch or plays audio.
const SCRIPT: { user: string; color: string; text: string; apply: (s: PublicState) => [PublicState, string] }[] = [
  { user: 'LunaFPS', color: '#ff7ab6', text: '!musica despacito', apply: s => [{ ...s, current: SAMPLE_TRACKS[0], queue: [], playId: s.playId + 1, votes: { count: 0, needed: 3 } }, '🎵 @LunaFPS adicionou: Despacito'] },
  { user: 'TiagoCraft', color: '#6ec1ff', text: '!musica https://youtu.be/fJ9rUzIMcZQ', apply: s => [{ ...s, queue: [...s.queue, SAMPLE_TRACKS[1]] }, '🎵 @TiagoCraft adicionou: Bohemian Rhapsody'] },
  { user: 'mel_rush', color: '#3ddc97', text: '!pular', apply: s => [{ ...s, votes: { count: 1, needed: 3 } }, ''] },
  { user: 'Duduzera', color: '#ffbf00', text: '!musica open.spotify.com/track/…', apply: s => [{ ...s, queue: [...s.queue, SAMPLE_TRACKS[3]] }, '🎵 @Duduzera adicionou: Uptown Funk'] },
  { user: 'xandao', color: '#c3a1ff', text: '!pular', apply: s => [{ ...s, votes: { count: 2, needed: 3 } }, ''] },
  { user: 'bia.gg', color: '#ff6675', text: '!pular', apply: s => [{ ...s, current: s.queue[0] ?? null, queue: s.queue.slice(1), playId: s.playId + 1, votes: { count: 0, needed: 3 } }, '⏭️ O chat votou e pulou a música'] },
];

// the gallery pairs each colour with a different shape
const shapeOf = (i: number) => buildPreset('classic', PRESENTATION_IDS[i]).canvas;

function useDemo() {
  const [state, setState] = useState<PublicState>({ ...sampleState('idle'), lyrics: null });
  const [chat, setChat] = useState<typeof SCRIPT>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [pos, setPos] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setState(sampleState()); return; }
    let i = 0;
    const t = setInterval(() => {
      if (i === SCRIPT.length) { i = 0; setChat([]); setState({ ...sampleState('idle'), lyrics: null }); setPos(0); return; }
      const step = SCRIPT[i++];
      setChat(c => [...c.slice(-6), step]);
      setState(s => { const [n, msg] = step.apply(s); if (msg) setNotices([{ id: Date.now(), kind: 'success', text: msg }]); if (n.playId !== s.playId) setPos(0); return n; });
    }, 2600);
    const p = setInterval(() => setPos(x => x + 0.5), 500);
    return () => { clearInterval(t); clearInterval(p); };
  }, []);
  return { state, chat, notices, progress: { position: pos, duration: 214 } };
}

/** the flag's diagonal cross, cropped by the edge of the page. The text column never reaches it */
const Saltire = () => <svg viewBox="0 0 400 400" aria-hidden="true" className="absolute top-1/2 left-[max(62%,calc(50%+150px))] hidden h-[150%] -translate-y-1/2 lg:block">
  <path d="M200 200 400 0V400Z" fill="#0A110D" opacity=".28" />
  <path d="M-30 0 170 200-30 400H60L200 260 340 400H430L230 200 430 0H340L200 140 60 0Z" fill="#FED100" />
</svg>;

/** nothing is downloaded until play is pressed: only the poster loads with the page */
function Tour() {
  const video = useRef<HTMLVideoElement>(null), [started, setStarted] = useState(false);
  return <figure className="min-w-0 overflow-hidden rounded-xl border border-line bg-bg shadow-2xl">
    <div className="relative">
      <video ref={video} controls={started} playsInline preload="none" poster={tourPoster} src={tour} width={1920} height={1080} aria-label="Vídeo: conheça o Jamaica Studio" onPlay={() => setStarted(true)} className="block aspect-video h-auto w-full" />
      {!started && <button onClick={() => { setStarted(true); void video.current?.play().catch(() => {}); video.current?.focus(); }} aria-label="Assistir ao vídeo do Jamaica Studio" className="group absolute inset-0 grid cursor-pointer place-items-center bg-black/25 hover:bg-black/10">
        <span className="grid h-18 w-18 place-items-center rounded-full bg-accent text-on-accent shadow-xl transition-transform group-hover:scale-110"><Play size={32} fill="currentColor" className="ml-1" aria-hidden="true" /></span></button>}
    </div>
    <figcaption className="px-4 py-3 text-sm text-ink/90"><b className="text-ink">Conheça tudo em 5 minutos.</b> Narrado e com legendas.</figcaption>
  </figure>;
}

export default function Landing() {
  const { me } = useSession();
  const demo = useDemo();
  const [theme, setTheme] = useState<ThemeId>('dragao');
  const cta = me ? <Link to="/dashboard" className="inline-flex h-12 items-center gap-2 rounded-lg bg-accent px-5 font-semibold text-on-accent hover:bg-[#ffdf4d]">Abrir meu painel</Link>
    : <a href="/login" className="inline-flex h-12 items-center gap-2 rounded-lg bg-accent px-5 font-semibold text-on-accent hover:bg-[#ffdf4d]"><Twitch size={18} />Entrar com a Twitch</a>;

  return <div className="min-h-dvh">
    <header className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-4">
      <Mark /><span className="display text-lg">Jamaica Studio</span>
      <nav className="ml-auto flex items-center gap-5 text-sm text-ink">
        <a href="#como" className="hidden hover:underline sm:inline">Como funciona</a><a href="#temas" className="hidden hover:underline sm:inline">Temas</a><a href="#faq" className="hidden hover:underline sm:inline">Dúvidas</a>
        <a href="/rp/" className="whitespace-nowrap rounded-lg border border-line px-3 py-1.5 text-ink hover:border-accent">Jamaica RP</a>
        <Link to={me ? '/dashboard' : '/login'} className="text-ink hover:text-accent">{me ? 'Painel' : 'Entrar'}</Link>
      </nav>
    </header>

    <div className="relative overflow-hidden bg-field">
    <Saltire />
    <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pt-10 pb-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:pt-16 lg:pb-20">
      <div>
      <h1 className="display text-[44px] sm:text-6xl lg:text-[54px]">O chat pede.<br />A live toca.</h1>
      <p className="mt-6 max-w-lg text-lg text-ink/90">Jamaica Music é a fila de músicas da sua live na Twitch: o espectador manda <b className="text-ink">!musica</b> com o nome ou o link, e o widget no OBS toca, mostra quem pediu e deixa o chat votar para pular.</p>
      <div className="mt-8 flex flex-wrap items-center gap-4">{cta}<span className="max-w-60 text-sm text-ink/90">Grátis. Sem instalar nada além de uma fonte no OBS.</span></div>
      </div>
      <Tour />
    </div>
    </div>

    <section className="mx-auto max-w-6xl px-5 pt-12 pb-20">
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]" aria-label="Demonstração com dados fictícios">
        <div className="flex h-[300px] flex-col rounded-xl border border-line bg-rail lg:h-auto">
          <p className="border-b border-line px-4 py-2.5 text-sm font-semibold">Chat da live</p>
          <ul className="flex flex-1 flex-col justify-end gap-2 overflow-hidden p-4 text-sm" aria-live="off">
            {demo.chat.map((m, i) => <li key={i + m.user + demo.chat.length} className="kw-enter-slide-up"><b style={{ color: m.color }}>{m.user}</b>: <span className="text-ink/90">{m.text}</span></li>)}
          </ul>
        </div>
        <div className="checker relative rounded-xl p-4 sm:p-6">
          <WidgetPreview design={buildPreset(theme, 'full')} state={demo.state} progress={demo.progress} notices={demo.notices} />
          <div className="mt-4 flex flex-wrap gap-1 rounded-lg bg-black/60 p-1" role="radiogroup" aria-label="Tema da demonstração">
            {THEME_IDS.map(t => <button key={t} role="radio" aria-checked={theme === t} onClick={() => setTheme(t)} className={`rounded-md px-3 py-1 text-xs ${theme === t ? 'bg-white text-black' : 'text-white/80 hover:text-white'}`}>{THEMES[t].name}</button>)}
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-mute">Demonstração com dados fictícios. Esta demonstração não toca áudio.</p>
    </section>

    <section id="como" className="border-t border-line bg-rail/50">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-3">
        <h2 className="display text-4xl md:col-span-3">Como funciona</h2>
        {[['Entre com a Twitch', 'O Jamaica Studio pede só o necessário: ler e responder no seu chat. Mais nada.'],
          ['Escolha e ajuste o visual', 'São 9 formatos e 9 cores. Comece por um e mexa em cada pedaço no editor: posição, cores, fontes, avatares em GIF.'],
          ['Cole a URL no OBS', 'Uma fonte de navegador, uma vez. Depois, cada mudança que você publica aparece na hora na live.']].map(([t, d], i) =>
          <div key={t}><span className="display text-5xl text-accent">{i + 1}</span><h3 className="mt-3 text-lg font-semibold">{t}</h3><p className="mt-1 text-mute">{d}</p></div>)}
      </div>
    </section>

    <section className="mx-auto max-w-6xl px-5 py-20">
      <h2 className="display text-4xl">Feito para quem está ao vivo</h2>
      <dl className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {[['Pedidos do jeito que o chat manda', 'Nome da música, link do YouTube, faixa do Spotify ou playlist inteira.'],
          ['Votação para pular', 'O chat decide. Mods, VIPs e quem pediu podem pular direto, se você deixar.'],
          ['Permissões por cargo', 'Escolha quem pede, quem pula, quem mexe no volume. Tudo conferido no servidor.'],
          ['Playlist reserva', 'Quando ninguém pede nada, toca a sua seleção. O primeiro pedido assume.'],
          ['Controle pelo celular', 'Pause, pule e reordene a fila do celular, sem sair do jogo.'],
          ['Ranking de DJs', 'Top 3 no widget e estatísticas completas no painel.']].map(([t, d]) =>
          <div key={t}><dt className="font-semibold">{t}</dt><dd className="mt-1 text-mute">{d}</dd></div>)}
      </dl>
    </section>

    <section id="temas" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="display text-4xl">Nove cores, nove formatos</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">{THEME_IDS.map((t, i) => <figure key={t}>
          <div className="checker flex h-72 items-center justify-center rounded-xl p-3"><div className="w-full" style={{ maxWidth: 264 * shapeOf(i).width / shapeOf(i).height }}><WidgetPreview design={buildPreset(t, PRESENTATION_IDS[i])} state={sampleState()} progress={{ position: 80, duration: 214 }} /></div></div>
          <figcaption className="mt-3"><b>{THEMES[t].name} · {PRESENTATIONS[PRESENTATION_IDS[i]].name}</b><span className="block text-sm text-mute">{THEMES[t].description}</span></figcaption>
        </figure>)}</div>
      </div>
    </section>

    <section id="faq" className="border-t border-line bg-rail/50">
      <div className="mx-auto max-w-3xl px-5 py-20">
        <h2 className="display text-4xl">Dúvidas</h2>
        <div className="mt-8 divide-y divide-line">{[
          ['Preciso instalar algum programa?', 'Não. O widget é uma fonte de navegador do OBS. O painel funciona no navegador do computador ou do celular.'],
          ['Como a música toca?', 'Pelo player oficial do YouTube, dentro do widget. Por isso o vídeo fica visível: é uma regra do YouTube.'],
          ['E o Spotify?', 'O Spotify não toca fora do app dele. O Jamaica Studio usa o nome da faixa para tocar a versão do YouTube.'],
          ['Posso tomar strike por música?', 'Pode, se tocar música protegida. Use músicas que você tem direito de transmitir. O Jamaica Studio não contorna regras de direitos autorais.'],
          ['Outra pessoa pode mexer na minha fila?', 'Não. Cada canal tem dados separados e tudo é conferido no servidor. A URL do OBS só mostra o widget; não dá acesso ao painel.'],
        ].map(([q, a]) => <details key={q} className="group py-4"><summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">{q}</summary><p className="mt-2 text-mute">{a}</p></details>)}</div>
      </div>
    </section>

    <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-8 text-sm text-mute">
      <Mark size={20} /><span>Jamaica Studio</span>
      <Link to="/privacidade" className="hover:text-ink">Privacidade</Link><Link to="/termos" className="hover:text-ink">Termos de uso</Link>
      <span className="ml-auto">Não afiliado à Twitch, ao YouTube ou ao Spotify.</span>
    </footer>
  </div>;
}
