import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Volume2, VolumeX } from 'lucide-react';
import type { DjMoment, DjVoiceOption, MusicSettings } from '@kash/contracts';
import { api } from '../lib/api.ts';
import { useLive } from '../lib/session.tsx';
import { useVoice } from '../lib/voice.ts';
import { Button, Card, PageHeader, Pill, Spinner } from '../shell/ui.tsx';
import { ALL_LINES } from '../recorder/lines.ts';
import { ALSO, ORDERS, TALKS, exampleOf, knownLines } from './guide.ts';

/** everything the DJ understands by voice, and when he speaks */
export default function DjGuidePage() {
  const live = useLive();
  const { wake, on } = useVoice();
  const [s, setS] = useState<MusicSettings | null>(null);
  const [voices, setVoices] = useState<DjVoiceOption[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => { void Promise.all([api<MusicSettings>('/api/music/settings'), api<DjVoiceOption[]>('/api/dj/voices')]).then(([a, b]) => { setVoices(b); setS(a); }).catch(() => setFailed(true)); }, []);
  if (!s) return failed ? <p className="text-mute">Não deu para abrir agora. Atualize a página.</p> : <Spinner />;

  const voice = voices.find(v => v.id === s.dj.voice) ?? voices.find(v => v.id === 'jamaica'), id = voice?.id ?? 'jamaica';
  const have = knownLines(id, voice);
  const says = (moments: DjMoment[]) => {
    const t = moments.map(m => exampleOf(m, id, have)).find(Boolean);
    return t ? <span className="flex gap-2"><Volume2 size={15} className="mt-0.5 shrink-0 text-accent" aria-label="Ele fala" /><span>“{t}”</span></span>
      : <span className="flex gap-2 text-mute"><VolumeX size={15} className="mt-0.5 shrink-0" aria-hidden />{moments.length ? 'Sem gravação nesta voz: fica quieto' : 'Faz e fica quieto'}</span>;
  };
  const call = (list: string[]) => <span className="flex flex-wrap gap-1.5">{list.map(t => <span key={t} className="rounded-md border border-line bg-bg px-2 py-0.5">{wake}, {t}</span>)}</span>;

  return <>
    <PageHeader title="Voz do DJ" sub={`Tudo o que você pode falar com ele e quando ele responde. Chame sempre por "${wake}".`}>
      <Link to="/music/queue"><Button variant="primary"><Volume2 size={16} />Ligar e escolher a voz</Button></Link>
    </PageHeader>

    <div className="space-y-6">
      <Card title="Para ele falar na live">
        <ol className="divide-y divide-line text-sm">
          <Step n={1} state={s.dj.enabled ? 'Ligado' : 'Desligado'} ok={s.dj.enabled}>Ligue <b>DJ falar</b> em <Link className="underline" to="/music/queue">Fila e player</Link>.</Step>
          <Step n={2} state={live.state?.playerConnected ? 'Aberto' : 'Fechado'} ok={!!live.state?.playerConnected}>Deixe o widget de música aberto no OBS. A voz sai por ele, e a música abaixa enquanto ele fala.</Step>
          <Step n={3} state={on ? 'Ligado nesta janela' : ''} ok={on}>Ligue o microfone em <b>Comandos de voz</b>, na Fila e player, ou abra a janelinha. Funciona no Chrome e no Edge.</Step>
          <Step n={4} state="" ok={false}>Diga <b>{wake}</b> e o comando. Exemplo: “{wake}, pula”.</Step>
        </ol>
        {voice && voice.lines < ALL_LINES.length && <p className="mt-3 rounded-lg border border-line bg-bg p-3 text-sm text-mute">A voz <b className="text-ink">{voice.name}</b> tem {voice.lines} das {ALL_LINES.length} falas gravadas. Onde falta gravação, o comando funciona, mas ele fica quieto.</p>}
      </Card>

      <Table title="Comandos" head={['O que faz', 'Você fala', `O que ele responde (voz ${voice?.name ?? 'Jamaica'})`]}>
        {ORDERS.map(o => <Row key={o.does} a={<>{o.does}{o.note && <span className="mt-0.5 block text-xs font-normal text-mute">{o.note}</span>}</>} b={call(o.say)} c={says(o.moments)} />)}
        {s.voiceMessages.map(m => <Row key={m.say} a={<>Manda uma mensagem no chat<span className="mt-0.5 block text-xs font-normal break-words text-mute">{m.text}</span></>} b={call([m.say])} c={says([])} />)}
      </Table>
      <p className="-mt-3 text-xs text-mute">As mensagens do chat são suas: crie e mude em <Link className="text-ink underline" to="/music/queue">Fila e player</Link>. As respostas são exemplos, porque ele varia as falas.</p>

      <Table title="Conversa" head={['Assunto', 'Você fala', 'O que ele responde']}>
        {TALKS.map(t => <Row key={t.moment} a={t.about} b={call(t.say)} c={says([t.moment])} />)}
      </Table>
      <p className="-mt-3 text-xs text-mute">Não precisa falar igualzinho: chamando por “{wake}”, ele pega o assunto da frase. O nome também pode vir no fim: “valeu, {wake}”. Depois que ele responde, dá para continuar o papo por 10 segundos sem chamar de novo, até 3 vezes seguidas, com frases curtas como as daqui. Se ele fez uma pergunta, também vale “sim”, “não” ou “mais ou menos”, em até 12 segundos.</p>

      <Table title="Quando mais ele fala" head={['O que aconteceu', 'O que ele diz']}>
        {ALSO.map(a => <Row key={a.moment} a={<span className="font-normal">{a.when}</span>} c={says([a.moment])} />)}
      </Table>

      <Card title="Quando o chat mexe na música" action={<Pill tone={s.dj.enabled && s.dj.chatMusic ? 'ok' : 'mute'}>{s.dj.enabled && s.dj.chatMusic ? 'Ligado' : 'Desligado'}</Pill>}>
        <p className="text-sm">Ligue <b>Falar quando o chat mexe na música</b> em <Link className="underline" to="/music/queue">Fila e player</Link>. Aí ele fala quando alguém do chat <b>adiciona</b> uma música ou <b>pula</b> a que está tocando, também por votação.</p>
        <p className="mt-2 text-sm text-mute">Ele não fala todas as vezes: você escolhe o tempo mínimo entre uma fala e outra, de 30 segundos a 10 minutos. Os pedidos funcionam normalmente nesse meio tempo.</p>
      </Card>

      <Card title="O chat conversando com ele" action={<Pill tone={s.dj.enabled && s.dj.chat ? 'ok' : 'mute'}>{s.dj.enabled && s.dj.chat ? 'Ligado' : 'Desligado'}</Pill>}>
        <p className="text-sm">Ligue <b>Conversar com o chat</b> em <Link className="underline" to="/music/queue">Fila e player</Link>. Aí quem está no chat escreve <b>!dj</b> e um dos assuntos da conversa, e ouve a resposta na live:</p>
        <p className="mt-3 flex flex-wrap gap-1.5 text-sm">{['!dj tudo bem?', '!dj tem alguma piada?', '!dj quem é você?', '!dj manda um salve pro chat'].map(x => <span key={x} className="rounded-md border border-line bg-bg px-2 py-0.5">{x}</span>)}</p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-mute marker:text-line">
          <li>É só conversa. Por aqui, o chat não pula, não pede música e não mexe no volume.</li>
          <li>Você escolhe quem pode e o tempo entre uma resposta e outra, que é o mesmo das falas de música. A mesma pessoa espera pelo menos 3 minutos.</li>
          <li>Você tem a vez: depois que fala com ele, o chat espera 20 segundos.</li>
          <li>Quem escreve fora da vez ou sobre outro assunto não recebe resposta nenhuma.</li>
        </ul>
      </Card>

      <Card title="Quando ele fica quieto">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-mute marker:text-line">
          <li>Com o chat, se as duas opções dele estão desligadas. Mesmo ligadas, ele não fala quando o chat pausa ou muda o volume.</li>
          <li>Quando você usa os botões do painel ou os atalhos do teclado.</li>
          <li>Quando você fala sem chamar por “{wake}”, a não ser que vocês estejam no meio de uma conversa ou ele tenha pedido para repetir.</li>
          <li>Quando o pedido não entra porque a música já está na fila.</li>
          <li>Quando <b className="text-ink">DJ falar</b> está desligado ou o widget está fechado no OBS. Com a voz desligada, os comandos continuam funcionando.</li>
        </ul>
        <p className="mt-3 text-sm text-mute">Dizer “fica quieto” só rende uma resposta. Para ele parar de falar, desligue <b className="text-ink">DJ falar</b>.</p>
      </Card>
    </div>
  </>;
}

function Step({ n, state, ok, children }: { n: number; state: string; ok: boolean; children: ReactNode }) {
  return <li className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"><span className="w-4 shrink-0 font-semibold text-accent">{n}</span><span className="min-w-0 flex-1">{children}</span>{state && <Pill tone={ok ? 'ok' : 'mute'}>{state}</Pill>}</li>;
}

const cols = (n: number) => (n === 3 ? 'md:grid-cols-[1fr_1.3fr_1.2fr]' : 'md:grid-cols-2');
function Table({ title, head, children }: { title: string; head: string[]; children: ReactNode }) {
  return <Card title={title}>
    <div aria-hidden className={`hidden gap-4 border-b border-line pb-2 text-xs text-mute md:grid ${cols(head.length)}`}>{head.map(h => <span key={h}>{h}</span>)}</div>
    <ul className="divide-y divide-line text-sm">{children}</ul>
  </Card>;
}
function Row({ a, b, c }: { a: ReactNode; b?: ReactNode; c: ReactNode }) {
  return <li className={`grid gap-2 py-3 md:gap-4 ${cols(b ? 3 : 2)}`}><div className="min-w-0 font-medium">{a}</div>{b && <div className="min-w-0">{b}</div>}<div className="min-w-0">{c}</div></li>;
}
