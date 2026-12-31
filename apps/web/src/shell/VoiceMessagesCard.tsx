import { useEffect } from 'react';
import { MessageSquareText, Plus, Save, Send, Trash2 } from 'lucide-react';
import { MAX_VOICE_MESSAGES } from '@kash/contracts';
import { messagesSaved, sendVoiceMessage, useVoice } from '../lib/voice.ts';
import { useSettings } from '../lib/useSettings.ts';
import { Button, Card, Input, inputCls, useAction } from './ui.tsx';

/** messages sent to the chat by voice: the word, and the text that goes from the streamer's account */
export function VoiceMessagesCard() {
  const v = useVoice();
  const { draft, update, save, dirty, saving } = useSettings();
  const { run, busy } = useAction();
  const list = draft?.voiceMessages;
  useEffect(() => { if (list && !dirty) messagesSaved(list); }, [list, dirty]);
  if (!list) return null;
  const words = list.map(m => m.say.trim().toLowerCase());
  const problem = list.some(m => m.say.trim().length < 2 || !m.text.trim()) ? 'Preencha a palavra e a mensagem.' : new Set(words).size < words.length ? 'Duas mensagens usam a mesma palavra.' : '';
  return <Card title={<span className="flex items-center gap-2"><MessageSquareText size={16} className="text-accent" />Mensagens por voz</span>}>
    <p className="text-sm text-mute">Diga “{v.wake}, {list[0]?.say || 'site'}” e a mensagem vai para o chat pela sua conta.</p>
    <ul className="mt-4 space-y-4">{list.map((m, i) => <li key={i} className="space-y-2 rounded-lg border border-line p-3">
      <div className="flex items-center gap-2"><span className="shrink-0 text-sm text-mute">{v.wake},</span>
        <Input aria-label={`Palavra da mensagem ${i + 1}`} placeholder="site" maxLength={30} value={m.say} onChange={e => update(s => { s.voiceMessages[i].say = e.target.value; })} />
        <Button size="icon" variant="quiet" aria-label={`Apagar a mensagem ${m.say}`} onClick={() => update(s => { s.voiceMessages.splice(i, 1); })}><Trash2 size={15} /></Button></div>
      <textarea aria-label={`Texto da mensagem ${i + 1}`} placeholder="O que vai para o chat" rows={4} maxLength={450} className={`${inputCls} h-auto resize-y py-2`} value={m.text} onChange={e => update(s => { s.voiceMessages[i].text = e.target.value.replace(/[\r\n]+/g, ' '); })} />
      <Button size="sm" disabled={dirty} busy={busy === m.say} onClick={() => run(m.say, () => sendVoiceMessage(m.say), 'Mensagem enviada no chat')}><Send size={14} />Mandar agora</Button>
    </li>)}</ul>
    <div className="mt-4 flex flex-wrap gap-2">
      <Button size="sm" disabled={list.length >= MAX_VOICE_MESSAGES} onClick={() => update(s => { s.voiceMessages.push({ say: '', text: '' }); })}><Plus size={14} />Nova mensagem</Button>
      {dirty && <Button size="sm" variant="primary" disabled={!!problem} busy={saving} onClick={save}><Save size={14} />Salvar</Button>}
    </div>
    {dirty && problem && <p role="status" className="mt-2 text-xs text-live">{problem}</p>}
  </Card>;
}
