import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Twitch } from '../shell/brand.tsx';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.tsx';
import { Mark } from '../shell/Logo.tsx';
import { Button, Input, useAction } from '../shell/ui.tsx';

const ERRORS: Record<string, string> = { oauth: 'O login foi cancelado ou expirou. Tente de novo.', twitch: 'A Twitch não respondeu. Tente de novo em instantes.', bloqueado: 'Esta conta está bloqueada na plataforma.' };

export default function Login() {
  const { me, refresh } = useSession();
  const [params] = useSearchParams();
  const [cfg, setCfg] = useState<{ twitch: boolean; devLogin: boolean } | null>(null);
  const [dev, setDev] = useState('');
  const { run, busy } = useAction();
  useEffect(() => { void api('/api/auth/config').then(setCfg); }, []);
  const next = params.get('next')?.startsWith('/') && !params.get('next')!.startsWith('//') ? params.get('next')! : '/dashboard';
  if (me) return <Navigate to={next} replace />;
  const err = ERRORS[params.get('erro') ?? ''];

  return <div className="grid min-h-dvh place-items-center px-5">
    <div className="w-full max-w-sm">
      <Link to="/" className="mb-10 flex items-center gap-2.5"><Mark /><span className="display text-lg">Jamaica Studio</span></Link>
      <h1 className="display text-4xl">Entrar</h1>
      <p className="mt-3 text-mute">Use a conta da Twitch do seu canal. O Jamaica Studio pede permissão para ler e responder no seu chat, nada além disso. Os comandos e as respostas, pela sua conta, já começam ligados. Dá para desligar em Integrações.</p>
      {err && <p role="alert" className="mt-4 rounded-lg border border-live/30 bg-live/10 px-3 py-2 text-sm">{err}</p>}
      {cfg?.twitch ? <a href="/api/auth/twitch/login" className="mt-8 flex h-12 items-center justify-center gap-2 rounded-lg bg-twitch font-semibold text-white hover:bg-[#a165ff]"><Twitch size={18} />Entrar com a Twitch</a>
        : cfg && <p className="mt-8 rounded-lg border border-line bg-card p-3 text-sm text-mute">O login com a Twitch ainda não está configurado neste servidor.</p>}
      {cfg?.devLogin && <form className="mt-8 border-t border-line pt-6" onSubmit={e => { e.preventDefault(); void run('dev', async () => { await api('/api/auth/dev-login', { body: { login: dev } }); await refresh(); }); }}>
        <p className="mb-2 text-sm font-medium">Login de desenvolvimento</p>
        <p className="mb-3 text-xs text-mute">Só existe com DEV_LOGIN=1 e fora de produção. Cria uma conta local sem Twitch; o chat fica desligado.</p>
        <div className="flex gap-2"><Input value={dev} onChange={e => setDev(e.target.value)} placeholder="nome_do_canal" pattern="\w{3,25}" required aria-label="Login de teste" /><Button busy={busy === 'dev'}>Entrar</Button></div>
      </form>}
      <p className="mt-10 text-xs text-mute">Ao entrar, você aceita os <Link to="/termos" className="underline">termos de uso</Link> e a <Link to="/privacidade" className="underline">política de privacidade</Link>.</p>
    </div>
  </div>;
}
