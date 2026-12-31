import { useLive } from '../lib/session.tsx';
import { Card, PageHeader, Pill } from '../shell/ui.tsx';
import { CopyUrl, useWidget } from '../shell/music.tsx';

export default function Setup() {
  const { widget } = useWidget();
  const live = useLive();
  const c = widget?.published.canvas;
  const steps: [string, React.ReactNode][] = [
    ['Copie a URL do seu widget', <><p>Ela é única do seu canal e não dá acesso ao painel. Mesmo assim, não mostre na live: quem tiver a URL vê o widget e pode controlar a música.</p><div className="mt-3"><CopyUrl url={widget?.overlayUrl ?? ''} variant="primary" /></div></>],
    ['Abra o OBS Studio', <p>Funciona no OBS 28 ou mais novo (e em outros programas com fonte de navegador, como o Streamlabs).</p>],
    ['Adicione uma fonte de navegador', <p>Na cena da live, clique em <b>+</b> em Fontes e escolha <b>Navegador</b>. Dê um nome, por exemplo "Jamaica Music".</p>],
    ['Cole a URL', <p>No campo <b>URL</b>, cole o endereço copiado. Desmarque "Arquivo local".</p>],
    ['Ajuste largura e altura', <p>Use <b>{c?.width ?? 820}</b> de largura e <b>{c?.height ?? 480}</b> de altura, o tamanho do seu widget publicado. O fundo já é transparente.</p>],
    ['Configure o áudio', <p>Marque <b>Controlar áudio via OBS</b> para o som da música aparecer no mixer e poder ser ajustado ali. Desmarque "Desligar a fonte quando não estiver visível" se quiser que a música continue tocando em outras cenas.</p>],
    ['Teste', <><p>Mande <b>!musica</b> com um link no chat (ou use o simulador na página da fila). O status abaixo fica verde quando o widget conecta.</p>
      <p className="mt-2">Status agora: {live.state?.playerConnected ? <Pill tone="ok">Widget conectado</Pill> : <Pill>Esperando o OBS</Pill>}</p></>],
  ];
  return <>
    <PageHeader title="Instalar no OBS" sub="Sete passos, uma vez só. Depois disso, mudanças no visual aparecem na hora, sem mexer no OBS." />
    <ol className="space-y-3">{steps.map(([t, body], i) => <li key={t} className="flex gap-4 rounded-xl border border-line bg-card p-4">
      <span className="display grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">{i + 1}</span>
      <div className="min-w-0 text-sm text-mute [&_b]:text-ink"><h2 className="mb-1 text-base font-semibold text-ink">{t}</h2>{body}</div>
    </li>)}</ol>
    <Card className="mt-6" title="Boas práticas">
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-mute">
        <li>Deixe só uma fonte do widget por cena. Se houver mais de uma aberta, só a primeira toca o som; as outras apenas espelham a imagem.</li>
        <li>O player do YouTube precisa ficar visível (mínimo 200 × 200). Não esconda a fonte para "tocar só o áudio".</li>
        <li>Toque músicas que você tem direito de transmitir. Música com direitos autorais pode gerar silenciamento ou punição na Twitch.</li>
        <li>Trocou a URL em Configurações? A antiga para de funcionar: cole a nova no OBS.</li>
      </ul>
    </Card>
  </>;
}
