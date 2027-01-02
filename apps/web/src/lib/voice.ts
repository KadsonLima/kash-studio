import { useSyncExternalStore } from 'react';
import { parseTalk, parseTalkLoose, type DjTalkMoment, type DjVoiceMoment, type MusicSettings, type PublicState, type VoiceMessage } from '@kash/contracts';
import { api } from './api.ts';
import { DEFAULT_WAKE, afterWake, beforeWake, cleanWake, parseVoice, type VoiceCommand } from './voiceCommands.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
// The browser turns speech into text (in Chrome, with Google's service); only a sentence with the wake word does something.
// Lives outside the pages, so moving around the panel does not stop it.
const Recognition = (): any => (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
export const voiceSupported = () => typeof window !== 'undefined' && !!Recognition();

const ANSWER_MS = 12_000;  // the DJ asked something: time for him to say it and for the streamer to answer
const AGAIN_MS = 8000;  // not understood: says it again without the name
const FOLLOW_MS = 10_000, FOLLOWS = 3;  // the talk goes on without the name, a few times: on speakers he would end up answering himself
const ARMED_MS = 6000;  // "DJ" ... "pula": the order may come in the next sentence
const WAKE_KEY = 'kash.voz.palavra';
const stored = () => { try { return cleanWake(localStorage.getItem(WAKE_KEY) ?? '') || DEFAULT_WAKE; } catch { return DEFAULT_WAKE; } };

export interface VoiceState { on: boolean; wake: string; heard: string; result: string; ok: boolean; problem: string }
let state: VoiceState = { on: false, wake: '', heard: '', result: '', ok: true, problem: '' };
const listeners = new Set<() => void>();
const set = (p: Partial<VoiceState>) => { state = { ...state, ...p }; listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => (state.wake ? state : (state = { ...state, wake: stored() }));
export const useVoice = () => useSyncExternalStore(subscribe, snapshot);
export function setWake(raw: string) {
  const wake = cleanWake(raw) || DEFAULT_WAKE;
  try { localStorage.setItem(WAKE_KEY, wake); } catch { /* private window: lasts while the page is open */ }
  set({ wake });
}

// the streamer's own messages; a change made in another window arrives through the storage event
const MESSAGES_KEY = 'kash.voz.mensagens';
let messages: readonly VoiceMessage[] = [];
const loadMessages = () => api<Partial<MusicSettings>>('/api/music/settings').then(s => { messages = s.voiceMessages ?? []; }, () => {});
export function messagesSaved(list: readonly VoiceMessage[]) {
  messages = list;
  try { localStorage.setItem(MESSAGES_KEY, String(Date.now())); } catch { /* the other window reads them when it opens */ }
}
export const sendVoiceMessage = (say: string) => api('/api/music/voice-message', { body: { say } });

const DONE: Record<string, string> = { skip: 'Pulei a música', back: 'Voltei a música', rewind: 'Retrocedi 10 segundos', forward: 'Avancei 10 segundos', volumeUp: 'Aumentei o volume', volumeDown: 'Diminuí o volume' };
/** the DJ's voice in the widget; the server stays silent when it is off. Never gets in the way of the command */
const dj = (moment: DjVoiceMoment) => void api('/api/music/dj', { body: { moment } }).catch(() => {});
const SPOKEN: Partial<Record<string, DjVoiceMoment>> = { skip: 'skip', back: 'back', volumeUp: 'volumeUp', volumeDown: 'volumeDown' };
let mutedFrom = 0;  // "muta" ... "volta o som"
async function run(c: VoiceCommand): Promise<string> {
  const control = (body: object) => api('/api/music/control', { body });
  switch (c.type) {
    case 'request': await api('/api/music/request', { body: { text: c.text, voice: true } }); return `Pedi: ${c.text}`;
    case 'shortcut': { await api('/api/music/shortcut', { body: { action: c.action } }); const m = SPOKEN[c.action]; if (m) dj(m); } return DONE[c.action];
    case 'pause': await control({ action: 'pause' }); dj('pause'); return 'Pausei';
    case 'resume': if (mutedFrom) { const back = mutedFrom; mutedFrom = 0; if ((await api<PublicState>('/api/music/state')).volume === 0) await control({ action: 'volume', value: back }); } await control({ action: 'resume' }); dj('resume'); return 'Continuei';
    case 'volume': {
      const { volume } = await api<PublicState>('/api/music/state');
      await control({ action: 'volume', value: c.value });
      mutedFrom = c.value ? 0 : volume || mutedFrom;
      if (c.value !== volume) dj(c.value > volume ? 'volumeUp' : 'volumeDown');
      return `Volume em ${c.value}`;
    }
    case 'message': await sendVoiceMessage(c.say); return `Mandei no chat: ${c.say}`;
    case 'block': {
      const { current } = await api<PublicState>('/api/music/state');
      if (!current) return 'Nada tocando para bloquear';
      await api('/api/music/block', { body: { videoId: current.videoId } });
      dj('block');
      return `Bloqueei: ${current.title || current.videoId}`;
    }
  }
}

/** small talk: the DJ answers, and may ask something back */
async function talk(moment: DjTalkMoment): Promise<string> {
  const r = await api<{ spoke?: boolean; asks?: boolean }>('/api/music/dj', { body: { moment } });
  if (r.asks) answerUntil = Date.now() + ANSWER_MS;
  if (r.spoke) followUntil = Date.now() + FOLLOW_MS;
  return r.spoke ? (r.asks ? 'Ele perguntou: pode responder' : 'O DJ respondeu') : 'Entendi, mas ele ficou quieto. Veja se "DJ falar" está ligado, se o widget está aberto no OBS e se essa voz tem a fala gravada';
}

let armedUntil = 0, answerUntil = 0, followUntil = 0, againUntil = 0, follows = 0, queue: Promise<unknown> = Promise.resolve();
/** "tô meio triste hoje", after he asked how it is going */
const moodOf = (g: string) => { const m = parseTalkLoose(g); return m === 'talkGood' || m === 'talkBad' ? m : null; };
/** one finished sentence; the recognizer's guesses, best first */
export function hear(guesses: string[], now = Date.now()) {
  const armed = now < armedUntil, answering = now < answerUntil, following = now < followUntil && follows < FOLLOWS, again = now < againUntil, { wake } = snapshot();
  const chat = (moment: DjTalkMoment) => { armedUntil = answerUntil = followUntil = againUntil = 0; set({ heard: guesses[0], result: '…', ok: true }); queue = queue.then(() => talk(moment)).then(result => set({ result, ok: true }), e => set({ result: e instanceof Error ? e.message : String(e), ok: false })); };
  const named = guesses.map(g => afterWake(g, wake, messages) ?? (armed ? g : null)).filter(o => o !== null);
  const retry = !named.length && again && guesses.some(g => parseVoice(g, messages));
  if (!named.length && !retry) {  // not for us: not shown, not kept. Unless it goes on with the talk: whole sentences only, as it may be for the chat
    const more = answering || following || again ? guesses.map(g => parseTalk(g, answering) ?? (answering ? moodOf(g) : null)).find(Boolean) : null;
    if (more) { follows++; chat(more); }
    return;
  }
  const orders = retry ? guesses : named;
  armedUntil = againUntil = follows = 0;
  const command = orders.map(o => parseVoice(o, messages)).find(Boolean);
  // before the orders: "para de falar" is not "pausa". A saved message with the same words still wins
  const small = command?.type === 'message' ? null : [...orders, ...guesses.map(g => beforeWake(g, wake))].map(o => parseTalk(o, answering)).find(Boolean);
  const about = small ?? (command ? null : [...orders, ...guesses.map(g => beforeWake(g, wake))].map(parseTalkLoose).find(Boolean));
  if (about) return chat(about);
  if (!command) {
    if (orders.some(o => !o.trim())) { armedUntil = now + ARMED_MS; dj('called'); return set({ heard: guesses[0], result: 'Pode falar…', ok: true }); }
    dj('notUnderstood'); againUntil = now + AGAIN_MS;
    return set({ heard: guesses[0], result: 'Não entendi. Pode repetir sem chamar de novo', ok: false });
  }
  set({ heard: guesses[0], result: '…', ok: true });
  queue = queue.then(() => run(command)).then(result => set({ result, ok: true }), e => { dj('failed'); set({ result: e instanceof Error ? e.message : String(e), ok: false }); });
}

const PROBLEM: Record<string, string> = {
  'not-allowed': 'O navegador bloqueou o microfone. Clique no ícone ao lado do endereço do site e permita o microfone.',
  'service-not-allowed': 'Este navegador não deixa usar o reconhecimento de voz. Use o Chrome.',
  'audio-capture': 'Nenhum microfone encontrado.',
  'language-not-supported': 'Este navegador não reconhece português.',
};
let active: any = null;
// the panel and the small window can both be open: the last one turned on listens, so one order is not done twice
let room: BroadcastChannel | null = null;
const joinRoom = () => {
  if (room || typeof BroadcastChannel === 'undefined') return room;
  room = new BroadcastChannel('kash.voz');
  room.onmessage = () => { if (active) stopVoice('A escuta passou para outra janela do Jamaica Studio.'); };
  window.addEventListener('storage', e => { if (e.key === WAKE_KEY) set({ wake: stored() }); if (e.key === MESSAGES_KEY) void loadMessages(); });
  return room;
};
export function stopVoice(problem = '') { const r = active; active = null; armedUntil = answerUntil = followUntil = againUntil = follows = 0; set({ on: false, problem }); r?.abort?.(); }
export function startVoice() {
  if (active || !voiceSupported()) return;
  const r = new (Recognition())();
  let startedAt = 0, fails = 0;
  r.lang = 'pt-BR'; r.continuous = true; r.interimResults = false; r.maxAlternatives = 5;
  r.onresult = (e: any) => {
    fails = 0;
    if (r === active) for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) hear(Array.from(e.results[i] as ArrayLike<{ transcript: string }>, a => a.transcript.trim()));
  };
  r.onerror = (e: any) => {
    if (r !== active) return;
    if (PROBLEM[e.error]) stopVoice(PROBLEM[e.error]);
    else if (e.error === 'network') set({ problem: 'Sem resposta do serviço de voz. Tentando de novo…' });
  };
  r.onstart = () => { startedAt = Date.now(); };
  r.onspeechstart = () => { if (state.problem) set({ problem: '' }); };
  // the browser ends it after a while (or in silence): go on until the person turns it off
  const again = () => { if (r === active) try { r.start(); } catch { /* already running */ } };
  r.onend = () => {
    if (r !== active) return;
    fails = Date.now() - startedAt < 1500 ? fails + 1 : 0;
    if (fails) setTimeout(again, Math.min(30_000, 500 * 2 ** fails)); else again();
  };
  active = r;
  joinRoom()?.postMessage('on');
  void loadMessages();
  set({ on: true, problem: '', heard: '', result: '' });
  again();
}
