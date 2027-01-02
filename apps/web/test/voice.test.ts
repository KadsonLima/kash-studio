import { afterEach, expect, it, vi } from 'vitest';
import { afterWake, parseVoice } from '../src/lib/voiceCommands.ts';
import { hear, startVoice, stopVoice } from '../src/lib/voice.ts';

const said = (t: string, wake = 'DJ') => { const o = afterWake(t, wake); return o === null ? 'nada' : parseVoice(o); };
const request = (text: string) => ({ type: 'request', text });
const go = (action: string) => ({ type: 'shortcut', action });

it('talking to the chat does nothing without the wake word', () => {
  for (const t of ['passa essa música aí', 'toca Raul', 'pula essa', 'ajeita isso', 'adjetivo', '']) expect(said(t), t).toBe('nada');
});

it('requests keep the name as spoken', () => {
  expect(said('DJ, toca Djavan Oceano')).toEqual(request('Djavan Oceano'));
  expect(said('ô dj bota aí a música Evidências por favor')).toEqual(request('Evidências'));
  expect(said('DJ coloca pra tocar Para de Chorar')).toEqual(request('Para de Chorar'));
  expect(said('então eu falei DJ quero ouvir A Pior Pessoa do Mundo')).toEqual(request('A Pior Pessoa do Mundo'));
  expect(said('DJ toca Volume 10 do Belo')).not.toEqual(go('skip'));
});

it('controls', () => {
  for (const t of ['DJ passa essa música aí', 'dj, pula', 'DJ próxima', 'DJ toca a próxima', 'DJ esquipa essa porra', 'di jei pula', 'DJ... DJ, pode passar essa']) expect(said(t), t).toEqual(go('skip'));
  expect(said('DJ volta a música')).toEqual(go('back'));
  expect(said('DJ retrocede')).toEqual(go('rewind'));
  expect(said('DJ volta 10 segundos')).toEqual(go('rewind'));
  expect(said('DJ avança aí')).toEqual(go('forward'));
  expect(said('DJ para a música')).toEqual({ type: 'pause' });
  expect(said('DJ continua')).toEqual({ type: 'resume' });
  expect(said('DJ solta o som')).toEqual({ type: 'resume' });
  expect(said('DJ bota o volume em 40%')).toEqual({ type: 'volume', value: 40 });
  expect(said('DJ volume 300')).toEqual({ type: 'volume', value: 100 });
  expect(said('DJ abaixa o volume')).toEqual(go('volumeDown'));
  expect(said('DJ bloqueia essa')).toEqual({ type: 'block' });
  for (const t of ['DJ', 'DJ é muito bom', 'DJ bota']) expect(said(t), t).toBeNull();
});

it('Cloud is understood however the browser writes it', () => {
  for (const wake of ['Cloud', 'Claude', 'Cláudio']) for (const t of ['Cloud, passa', 'pô Claude passa', 'Cláudio, passa essa música', 'Cláudia passa', 'clou de passa']) expect(said(t, wake), `${wake}: ${t}`).toEqual(go('skip'));
  expect(said('Cloud, toca Cláudia Leitte', 'Cloud')).toEqual(request('Cláudia Leitte'));
  expect(said('Cloud, toca Cláudia', 'Cloud')).toEqual(request('Cláudia'));
  expect(afterWake('Cloud é bom, Cloud', 'Cloud')).toBe('');
  expect(said('DJ passa', 'Cloud')).toBe('nada');
  expect(said('Cloud passa')).toBe('nada');
});

it('any wake word works', () => {
  expect(said('Cash, pula', 'Kash')).toEqual(go('skip'));
  expect(said('ô Claudinha passa', 'claudinha')).toEqual(go('skip'));
  expect(said('fala meu robô pula', 'meu robô')).toEqual(go('skip'));
});

const SAVED = [{ say: 'site', text: 'https://x' }, { say: 'meu Discord', text: 'https://y' }];
it('saved messages: only when they are all that was said', () => {
  const msg = (t: string) => { const o = afterWake(t, 'Jarbas', SAVED); return o === null ? 'nada' : parseVoice(o, SAVED); }, site = { type: 'message', say: 'site' };
  for (const t of ['Jarbas, site', 'Jarbas site.', 'ô Jarbas manda o site', 'Jarbas, manda o link do site no chat', 'Jarbas passa o site aí', 'Jarbas bota o link do site pra galera', 'Jarvis sites', 'Jarbas... Jarbas, site']) expect(msg(t), t).toEqual(site);
  expect(msg('Jarbas meu discord')).toEqual({ type: 'message', say: 'meu Discord' });
  for (const t of ['entra no site', 'o site caiu']) expect(msg(t), t).toBe('nada');
  expect(msg('Jarbas, o site caiu de novo')).toBeNull();
  expect(msg('Jarbas passa')).toEqual(go('skip'));
  expect(msg('Jarbas toca Site Specific')).toEqual(request('Site Specific'));
});

const calls: [string, any][] = [];
const spoken: string[] = [];  // what the DJ was asked to say, apart from the commands themselves
const mock = () => { calls.length = spoken.length = 0; vi.stubGlobal('fetch', vi.fn(async (u: string, o: any) => { if (u === '/api/music/settings') return new Response(JSON.stringify({ voiceMessages: SAVED })); if (u === '/api/music/dj') { spoken.push(JSON.parse(o.body).moment ?? ''); return new Response('{}'); } calls.push([u, o.body && JSON.parse(o.body)]); return new Response('{}'); })); };
const settle = () => new Promise(r => setTimeout(r, 5));
afterEach(() => { stopVoice(); vi.unstubAllGlobals(); });

it('the order may come in the next sentence, for a few seconds, and only once', async () => {
  mock();
  hear(['DJ'], 1000); hear(['pula essa'], 3000); hear(['pula essa'], 3500);
  hear(['DJ'], 10_000); hear(['pula essa'], 20_000);
  await settle();
  expect(calls).toEqual([['/api/music/shortcut', { action: 'skip' }]]);
});

it('the DJ answers what was done, being called, and not understanding; never the talk around', async () => {
  mock();
  hear(['pula essa'], 1000); hear(['DJ'], 2000); hear(['pula essa'], 3000); hear(['DJ pausa'], 4000); hear(['DJ xablau'], 5000);
  await settle();
  expect(spoken.sort()).toEqual(['called', 'notUnderstood', 'pause', 'skip']);
});

it('talks: after the name, before it, and answering his question without it; the rest of the talk is ignored', async () => {
  mock();
  let asks = true;
  const was = fetch; vi.stubGlobal('fetch', vi.fn(async (u: string, o: any) => (u === '/api/music/dj' ? (spoken.push(JSON.parse(o.body).moment), new Response(JSON.stringify({ spoke: true, asks }))) : was(u, o))));
  const now = Date.now();
  hear(['tudo bem'], now); hear(['sim'], now); await settle(); expect(spoken).toEqual([]);
  hear(['DJ, tudo bem?'], now); await settle();
  asks = false;
  hear(['o cara passou ali'], now + 1000); hear(['tudo ótimo'], now + 2000); await settle();
  hear(['sim'], now + 3000); hear(['valeu DJ'], now + 4000); hear(['DJ para de falar'], now + 5000); await settle();
  expect(spoken).toEqual(['talkHow', 'talkGood', 'talkThanks', 'talkQuiet']); expect(calls).toEqual([]);
});

it('uses the first guess that makes sense', async () => {
  mock();
  hear(['de já pulha', 'DJ pula']); await settle();
  expect(calls).toEqual([['/api/music/shortcut', { action: 'skip' }]]);
});

it('keeps listening when the browser stops by itself, until turned off or refused', async () => {
  mock();
  const made: any[] = [];
  vi.stubGlobal('window', { addEventListener() {}, SpeechRecognition: class { starts = 0; constructor() { made.push(this); } start() { this.starts++; (this as any).onstart(); } abort() {} } });
  startVoice(); startVoice();
  expect(made).toHaveLength(1);
  const r = made[0], real = Date.now;
  Date.now = () => real() + 60_000; r.onend(); Date.now = real;
  expect(r.starts).toBe(2);
  const final = (t: string) => Object.assign([{ transcript: t }], { isFinal: true });
  r.onresult({ resultIndex: 1, results: [final('DJ pula'), final(' DJ volta')] }); await settle();
  expect(calls).toEqual([['/api/music/shortcut', { action: 'back' }]]);
  r.onerror({ error: 'not-allowed' }); r.onend(); r.onresult({ resultIndex: 0, results: [final('DJ pula')] }); await settle();
  expect(r.starts).toBe(2); expect(calls).toHaveLength(1);
});

it('sends a saved message by voice', async () => {
  mock();
  const made: any[] = [];
  vi.stubGlobal('window', { addEventListener() {}, SpeechRecognition: class { constructor() { made.push(this); } start() {} abort() {} } });
  startVoice(); await settle();
  made[0].onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'DJ, site' }], { isFinal: true })] }); await settle();
  expect(calls).toEqual([['/api/music/voice-message', { say: 'site' }]]);
});

it('stops here when another Kash window starts listening', async () => {
  mock();
  const made: any[] = [];
  vi.stubGlobal('window', { addEventListener() {}, SpeechRecognition: class { aborted = 0; constructor() { made.push(this); } start() {} abort() { this.aborted++; } } });
  startVoice();
  expect(made[0].aborted).toBe(0);
  const other = new BroadcastChannel('kash.voz');
  other.postMessage('on');
  await vi.waitFor(() => expect(made[0].aborted).toBe(1));
  other.close();
  made[0].onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'DJ pula' }], { isFinal: true })] }); await settle();
  expect(calls).toEqual([]);
});

it('the talk goes on without the name for a while, only with whole sentences, and not forever', async () => {
  mock();
  const was = fetch; vi.stubGlobal('fetch', vi.fn(async (u: string, o: any) => (u === '/api/music/dj' ? (spoken.push(JSON.parse(o.body).moment), new Response(JSON.stringify({ spoke: true, asks: false }))) : was(u, o))));
  const now = Date.now(), say = async (t: string, at = 0) => { hear([t], now + at); await settle(); };
  await say('DJ, tem alguma piada boa?'); await say('galera essa piada foi muito ruim viu'); await say('pula essa');
  expect(spoken).toEqual(['talkJoke']); expect(calls).toEqual([]);
  await say('outra piada'); await say('que piada ruim'); await say('foi mal'); await say('te amo');
  expect(spoken).toEqual(['talkJoke', 'talkJoke', 'talkBadJoke', 'talkSorry']);
  await say('DJ te amo'); await say('valeu', 20_000); expect(spoken.slice(4)).toEqual(['talkLove']);
});

it('what he did not understand can be said again without the name', async () => {
  mock();
  const now = Date.now();
  hear(['DJ xablau'], now); hear(['o cara passou ali'], now + 1000); hear(['pula essa'], now + 2000); hear(['pula essa'], now + 3000); await settle();
  expect(calls).toEqual([['/api/music/shortcut', { action: 'skip' }]]);
  hear(['DJ xablau'], now + 20_000); hear(['pula essa'], now + 30_000); await settle(); expect(calls).toHaveLength(1);
});

it('the sound comes back at the volume it had before "muta"', async () => {
  mock();
  let volume = 70;
  const was = fetch; vi.stubGlobal('fetch', vi.fn(async (u: string, o: any) => { if (u === '/api/music/state') return new Response(JSON.stringify({ volume })); if (u === '/api/music/control') { const b = JSON.parse(o.body); if (b.action === 'volume') volume = b.value; } return was(u, o); }));
  hear(['DJ muta']); await settle(); expect(volume).toBe(0);
  hear(['DJ volta o som']); await settle(); expect(volume).toBe(70);
});
