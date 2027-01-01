// Reading a text aloud with the browser's own speech (the Web Speech API). Only voices that are on the device are used: others send the text to a
// server (SpeechSynthesisVoice.localService, https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService), and Help says
// that this site contacts two outside services only.
import { lang } from "../i18n/index.js";

const synth = globalThis.speechSynthesis;
/** The best of `voices` for "en" or "hi": of the device, and Indian before others; null when there is none. No DOM, for the tests. */
export function voiceFor(voices, l) {
  const of = (v) => String(v.lang).toLowerCase().replace("_", "-");
  const mine = voices.filter((v) => v.localService && of(v).split("-")[0] === l);
  return mine.find((v) => of(v) === `${l}-in`) || mine[0] || null;
}
const voice = () => (synth ? voiceFor(synth.getVoices(), lang()) : null);

/** Can this device read the language of the page? Some browsers know their voices only later: onVoices(fn) says when. */
export const canSpeak = () => Boolean(voice());
export const onVoices = (fn) => synth?.addEventListener?.("voiceschanged", fn);

let now = null; // held here, because some browsers drop an utterance that nothing refers to, and its "end" with it
/** Reads `text` in place of what is being read. done(ok): it was read to its end, or it failed; not called when hush() or another text cut it. */
export function speak(text, done = () => {}) {
  hush();
  const v = voice();
  if (!v) return done(false);
  const u = now = Object.assign(new SpeechSynthesisUtterance(text), { voice: v, lang: v.lang, rate: 0.95 });
  const end = (ok) => () => { if (now === u) { now = null; done(ok); } };
  u.onend = end(true);
  u.onerror = end(false);
  synth.speak(u);
}
export function hush() { now = null; synth?.cancel(); }
