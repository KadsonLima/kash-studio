import { Link } from 'react-router-dom';
import { Mark } from '../shell/Logo.tsx';

// Plain-language starting point. Must be reviewed by a lawyer before public launch (docs/ROADMAP.md).
const PRIVACY: [string, string][] = [
  ['O que coletamos', 'Da Twitch: seu ID, login, nome de exibição e foto. Do uso: sua fila, configurações, temas, arquivos enviados e o histórico de pedidos do seu canal (login e nome de quem pediu, música e horário).'],
  ['Para que usamos', 'Só para fazer o widget funcionar no seu canal e mostrar suas estatísticas. Não vendemos nem compartilhamos seus dados.'],
  ['Tokens da Twitch', 'Ficam criptografados no servidor e servem só para ler e responder no seu chat. Você pode desconectar a qualquer momento em Integrações; o acesso é revogado na Twitch.'],
  ['Mensagens do chat', 'Lemos as mensagens do seu canal para reconhecer comandos. Mensagens que não são comandos não são guardadas.'],
  ['Serviços de terceiros', 'YouTube (player e busca), Spotify (nome da faixa) e lrclib.net (letras, se você ligar). Cada um segue a própria política de privacidade.'],
  ['Comandos de voz', 'Só funcionam se você ligar o microfone. Quem transforma a fala em texto é o navegador; o Chrome usa o serviço de voz do Google. O Jamaica Studio não recebe nem guarda o áudio, só o comando.'],
  ['Gravação de voz para o DJ', 'Só para quem foi convidado a gravar e autorizou. Guardamos as falas gravadas; as aprovadas podem ser usadas por qualquer streamer do site. Quem gravou pode apagar cada uma na página Gravar voz, e apagar a conta apaga todas.'],
  ['Exclusão', 'Em Configurações você apaga sua conta e tudo o que está ligado a ela, de uma vez.'],
];
const TERMS: [string, string][] = [
  ['Uso permitido', 'O Jamaica Studio serve para exibir pedidos de música na sua transmissão. Não use para contornar regras da Twitch, do YouTube ou de outros serviços.'],
  ['Direitos autorais', 'Você é responsável pelas músicas tocadas na sua live. Toque só o que você tem direito de transmitir.'],
  ['Regras do YouTube', 'A reprodução usa o player oficial do YouTube, que precisa ficar visível. Não esconda o player nem tente tocar só o áudio.'],
  ['Arquivos enviados', 'Envie só imagens que você pode usar. Podemos remover conteúdo ilegal ou ofensivo e bloquear contas que abusem da plataforma.'],
  ['Disponibilidade', 'O serviço é oferecido como está, sem garantia de funcionamento contínuo. Avisos de manutenção aparecem no painel.'],
];

export default function Legal({ kind }: { kind: 'privacy' | 'terms' }) {
  const items = kind === 'privacy' ? PRIVACY : TERMS;
  return <div className="mx-auto max-w-2xl px-5 py-10">
    <Link to="/" className="mb-10 flex items-center gap-2.5"><Mark /><span className="display text-lg">Jamaica Studio</span></Link>
    <h1 className="display text-4xl">{kind === 'privacy' ? 'Privacidade' : 'Termos de uso'}</h1>
    <div className="mt-8 space-y-6">{items.map(([t, d]) => <section key={t}><h2 className="font-semibold">{t}</h2><p className="mt-1 leading-relaxed text-mute">{d}</p></section>)}</div>
  </div>;
}
