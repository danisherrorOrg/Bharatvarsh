// web/js/ext/languages/model.js on a small voices.json, run by tests/test_language_voices.py.
import { firstOf, languageOf, playlist, readAddress, readVoices, rowsOf, stateLanguages, tourOf } from "../../web/js/ext/languages/model.js";

const w = (text) => ({ text });
const v = readVoices({
  words: ["hello", "water", "sun", "mango"].map((id) => ({ id, en: id, hi: id })),
  languages: [
    { id: "hindi", en: "Hindi", words: { hello: w("h"), water: w("w"), sun: w("s") }, states: { BR: w("bihar"), UP: w("up") } },
    { id: "bhojpuri", en: "Bhojpuri", words: { water: w("bw") }, states: {} },
    { id: "gujarati", en: "Gujarati", words: { mango: w("m") }, states: {} },
  ],
});
const hi = v.byId.get("hindi"), gu = v.byId.get("gujarati"), keys = (l) => l.map((r) => r.key + (r.item ? "" : "-"));
const d = (language, top_languages, mother_tongue) => languageOf(v, { language, top_languages, mother_tongue });
const short = (x) => x && [x.id, x.name, x.share, x.tongue, x.under, Boolean(x.voice)];
console.log(JSON.stringify({
  first: [firstOf("Lushai/Mizo 73%; Bengali 9%"), firstOf("Nissi/Dafla <1%"), firstOf(null)],
  langs: [d("hindi", "Hindi 94%; Urdu 5%", "Hindi 90%"), d("hindi", "Hindi 97%", "Bhojpuri 92%"), d("hindi", "Hindi 97%", "Awadhi 50%"), d("mizo", "Mizo 91%", "Lushai/Mizo 90%"), d(null, null, null)].map(short),
  rows: [rowsOf(v, hi, "UP"), rowsOf(v, hi, "MP"), rowsOf(v, hi, null), rowsOf(v, gu, "GJ"), rowsOf(v, gu, null)].map((r) => [keys(r.first), keys(r.more), keys(playlist(r))]),
  state: rowsOf(v, hi, null).first[2].state,
  spoken: [...stateLanguages([{ state: "A", language: "x", population: 5 }, { state: "A", language: "y", population: 9 }, { state: "A", language: "x", population: 6 }, { state: "B", language: null, population: 3 }])],
  tour: tourOf(v, "water").map((l) => l.id),
  address: ["hindi", "hindi.UP", "hindi.zz", "klingon", "all", null].map((t) => { const a = readAddress(v, t); return a && [a.lang.id, a.state]; }),
}));
