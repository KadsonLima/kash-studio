import { useEffect } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useSession } from '../lib/session.tsx';
import { startVoice, stopVoice, useVoice, voiceSupported } from '../lib/voice.ts';
import { VOICE_TITLE, setVoiceLogin } from '../lib/voiceWindow.ts';
import { Mark } from '../shell/Logo.tsx';
import { Twitch } from '../shell/brand.tsx';
import { VoiceStatus, WakeField } from '../shell/VoiceCard.tsx';
import { Button, Spinner } from '../shell/ui.tsx';

/** small window the OBS script opens: listens as soon as it loads, with the panel closed */
export default function VoiceWindow() {
  const { me, loading } = useSession();
  const v = useVoice();
  const ok = voiceSupported();
  useEffect(() => { document.title = VOICE_TITLE; }, []);
  useEffect(() => { if (me) { setVoiceLogin(false); startVoice(); } }, [me]);
  if (loading) return <Spinner />;
  return <main className="flex min-h-dvh flex-col gap-5 p-5">
    <h1 className="flex items-center gap-2.5"><Mark /><span className="display text-lg">Jamaica Voz</span></h1>
    {!ok ? <p className="text-sm text-mute">Este navegador não reconhece voz. Use o Chrome ou o Edge.</p>
      : !me ? <>
        <p className="text-sm text-mute">Entre uma vez com a conta do seu canal. Depois, esta janela abre já ouvindo.</p>
        <a href="/api/auth/twitch/login" onClick={() => setVoiceLogin(true)} className="flex h-11 items-center justify-center gap-2 rounded-lg bg-twitch font-semibold text-white hover:bg-[#a165ff]"><Twitch size={18} />Entrar com a Twitch</a>
      </> : <>
        <div className="flex items-center gap-3">
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${v.on ? 'bg-accent text-on-accent' : 'border border-line bg-card text-mute'}`}>{v.on ? <Mic size={22} /> : <MicOff size={22} />}</span>
          <div className="min-w-0"><p className="font-semibold">{v.on ? 'Microfone ligado' : 'Microfone desligado'}</p><p className="truncate text-sm text-mute">Canal {me.displayName}</p></div>
        </div>
        <VoiceStatus />
        <WakeField />
        <div className="mt-auto space-y-3">
          <Button variant={v.on ? 'danger' : 'primary'} className="w-full justify-center" onClick={() => (v.on ? stopVoice() : startVoice())}>{v.on ? <MicOff size={16} /> : <Mic size={16} />}{v.on ? 'Desligar o microfone' : 'Ligar o microfone'}</Button>
          <p className="text-xs text-mute">Pode deixar atrás do jogo. Se fechar esta janela, os comandos de voz param.</p>
        </div>
      </>}
  </main>;
}
