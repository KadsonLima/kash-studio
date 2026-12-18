import { Link } from 'react-router-dom';

export default function NotFound() {
  return <div className="grid min-h-dvh place-items-center px-5 text-center">
    <div><p className="display text-7xl text-accent">404</p><p className="mt-3 text-mute">Esta página não existe.</p><Link to="/" className="mt-6 inline-block underline">Voltar ao início</Link></div>
  </div>;
}
