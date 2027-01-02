import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppWindow, Mic, MicOff } from 'lucide-react';
import { setWake, startVoice, stopVoice, useVoice, voiceSupported } from '../lib/voice.ts';
import { openVoiceWindow } from '../lib/voiceWindow.ts';
import { Button, Card, Field, Input } from './ui.tsx';

const EXAMPLES: [string, string][] = [
  ['toca Djavan Oceano', 'Pede a música'], ['passa essa música', 'Pula'], ['volta', 'Música anterior'], ['retrocede', '10 segundos para trás'],
  ['pausa', 'Pausa'], ['continua', 'Continua'], ['volume 40', 'Muda o volume'], ['bloqueia', 'Bloqueia a que está tocando'], ['site', 'Manda o link no chat'],
];

export function VoiceStatus() {
  const v = useVoice();
  return <div aria-live="polite" className="text-sm">
    {v.problem ? <p className="text-live">{v.problem}</p>
      : v.on && (v.heard ? <><p className="break-words text-mute">“{v.heard}”</p><p className={`mt-0.5 break-words font-medium ${v.ok ? '' : 'text-live'}`}>{v.result}</p></>
        : <p className="text-mute">Ouvindo. Diga <b className="text-ink">{v.wake}</b> e o comando.</p>)}
  </div>;
}

export function WakeField() {
  const v = useVoice();
  const [word, setWord] = useState(v.wake);
  useEffect(() => setWord(v.wake), [v.wake]);
  return <Field label="Palavra de chamada" hint="Só frases com ela fazem alguma coisa.">
    <Input value={word} maxLength={20} onChange={e => setWord(e.target.value)} onBlur={() => { setWake(word); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></Field>;
}

export function VoiceCard() {
  const v = useVoice();
  const ok = voiceSupported();
  return <Card title={<span className="flex items-center gap-2"><Mic size={16} className="text-accent" />Comandos de voz</span>} action={<Link to="/music/dj" className="text-sm text-mute hover:text-ink">Ver todos</Link>}>
    {!ok ? <p className="text-sm text-mute">Este navegador não reconhece voz. Abra o Jamaica Studio no Chrome ou no Edge.</p> : <>
      <Button variant={v.on ? 'danger' : 'primary'} className="w-full justify-center" aria-pressed={v.on} onClick={() => (v.on ? stopVoice() : startVoice())}>
        {v.on ? <MicOff size={16} /> : <Mic size={16} />}{v.on ? 'Desligar o microfone' : 'Ligar o microfone'}</Button>
      <Button className="mt-2 w-full justify-center" onClick={openVoiceWindow}><AppWindow size={16} />Abrir em uma janelinha</Button>
      <div className="mt-3"><VoiceStatus /></div>
      <div className="mt-4"><WakeField /></div>
      <ul className="mt-4 space-y-1.5 text-sm">{EXAMPLES.map(([say, does]) => <li key={say} className="flex justify-between gap-3"><span>“{v.wake}, {say}”</span><span className="shrink-0 text-right text-xs leading-5 text-mute">{does}</span></li>)}</ul>
      <p className="mt-4 text-xs text-mute">Funciona com o jogo na frente, enquanto esta aba ou a janelinha estiver aberta. O script do OBS, em Atalhos, pode abrir a janelinha sozinho. O navegador transforma a fala em texto (o Chrome usa o serviço de voz do Google). O Jamaica Studio não recebe nem guarda o áudio. Use fone para a música não entrar no microfone.</p>
    </>}
  </Card>;
}
