// The Twitch login always comes back to /dashboard; when it started in the voice window, that window goes back to /voz.
const KEY = 'kash.voz.login';
export const voiceLoginPending = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
export function setVoiceLogin(on: boolean) { try { if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch { /* the login still works, it ends in the panel */ } }
/** must be called from a click, or the browser blocks it */
export const openVoiceWindow = () => window.open('/voz', 'kash-voz', 'popup,width=420,height=460');
/** kash-atalhos.lua finds the window by this title */
export const VOICE_TITLE = 'Jamaica Voz';
