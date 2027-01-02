import { lazy, Suspense, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './styles.css';
import { SessionProvider } from './lib/session.tsx';
import { Spinner, ToastProvider } from './shell/ui.tsx';

const p = <T,>(f: () => Promise<{ default: T }>) => lazy(f as never);
const OverlayPage = p(() => import('./overlay/OverlayPage.tsx'));
const ControllerOverlay = p(() => import('./controller/ControllerOverlay.tsx'));
const KeyboardOverlay = p(() => import('./keyboard/KeyboardOverlay.tsx'));
const KeyboardPage = p(() => import('./keyboard/KeyboardPage.tsx'));
const TransitionPage = p(() => import('./transition/TransitionPage.tsx'));
const ControllerPage = p(() => import('./controller/ControllerPage.tsx'));
const AppShell = p(() => import('./shell/AppShell.tsx'));
const Landing = p(() => import('./pages/Landing.tsx'));
const VoiceWindow = p(() => import('./pages/VoiceWindow.tsx'));
const Login = p(() => import('./pages/Login.tsx'));
const Legal = p(() => import('./pages/Legal.tsx'));
const Dashboard = p(() => import('./pages/Dashboard.tsx'));
const Queue = p(() => import('./pages/Queue.tsx'));
const Editor = p(() => import('./editor/Editor.tsx'));
const Themes = p(() => import('./pages/Themes.tsx'));
const Playlists = p(() => import('./pages/Playlists.tsx'));
const Commands = p(() => import('./pages/Commands.tsx'));
const DjGuidePage = p(() => import('./dj/DjGuidePage.tsx'));
const Permissions = p(() => import('./pages/Permissions.tsx'));
const Assets = p(() => import('./pages/Assets.tsx'));
const Statistics = p(() => import('./pages/Statistics.tsx'));
const Integrations = p(() => import('./pages/Integrations.tsx'));
const Setup = p(() => import('./pages/Setup.tsx'));
const Settings = p(() => import('./pages/Settings.tsx'));
const Admin = p(() => import('./pages/Admin.tsx'));
const RecorderPage = p(() => import('./recorder/RecorderPage.tsx'));
const NotFound = p(() => import('./pages/NotFound.tsx'));

function App() {
  return <Suspense fallback={<Spinner />}>
    <Routes>
      {/* OBS browser source: no session, no shell, only the renderer */}
      <Route path="/overlay/music/:token" element={<OverlayPage />} />
      <Route path="/overlay/controller/:token" element={<ControllerOverlay />} />
      <Route path="/overlay/keyboard/:token" element={<KeyboardOverlay />} />
      <Route path="*" element={<SessionProvider><ToastProvider><Suspense fallback={<Spinner />}><Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/voz" element={<VoiceWindow />} />
        <Route path="/privacidade" element={<Legal kind="privacy" />} />
        <Route path="/termos" element={<Legal kind="terms" />} />
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/music/queue" element={<Queue />} />
          <Route path="/music/editor" element={<Editor />} />
          <Route path="/music/themes" element={<Themes />} />
          <Route path="/music/playlists" element={<Playlists />} />
          <Route path="/music/commands" element={<Commands />} />
          <Route path="/music/dj" element={<DjGuidePage />} />
          <Route path="/music/permissions" element={<Permissions />} />
          <Route path="/music/statistics" element={<Statistics />} />
          <Route path="/music/setup" element={<Setup />} />
          <Route path="/controller" element={<ControllerPage />} />
          <Route path="/keyboard" element={<KeyboardPage />} />
          <Route path="/transitions" element={<TransitionPage />} />
          <Route path="/assets" element={<Assets />} />
          <Route path="/integrations" element={<Integrations />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/gravar-voz" element={<RecorderPage />} />
          <Route path="/admin" element={<Admin />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes></Suspense></ToastProvider></SessionProvider>} />
    </Routes>
  </Suspense>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
