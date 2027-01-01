// "Hear the languages": which language a place speaks, what is played for it, and where a word is written on the map.
// No DOM, so tests/test_language_voices.py runs it in Node. File: voices.json. The districts are rows of counties.json.
const FIRST = ["hello", "water"]; // with the name of the state: what a press on the map plays

/** "Lushai/Mizo 73%; Bengali 9%" or "Bhojpuri 62%" → ["Lushai/Mizo", "73%"], the first of them. */
export const firstOf = (text) => /^(.+?) (<?[\d.]+%)/.exec(text || "")?.slice(1, 3) || null;

/** voices.json with what the page looks up: byId (a language), and each language's own list of state names. */
export function readVoices(file) {
  return { ...file, byId: new Map(file.languages.map((l) => [l.id, l])), wordById: new Map(file.words.map((w) => [w.id, w])) };
}

/**
 * The language of a district: {id, name, share, tongue, voice}. voice is its entry in voices.json, or null when nobody has recorded it.
 * tongue: the mother tongue most people gave, when the Census counts it under another language; a recorded one (Bhojpuri) takes the place
 * of Hindi. null where the Census has no figures.
 */
export function languageOf(voices, d) {
  const main = firstOf(d?.top_languages);
  if (!main || !d.language) return null;
  const [name, share] = main, tongue = firstOf(d.mother_tongue)?.[0] || null;
  const own = tongue && tongue !== name ? voices.languages.find((l) => l.en === tongue) : null;
  if (own) return { id: own.id, name: own.en, share: firstOf(d.mother_tongue)[1], tongue: null, under: name, voice: own };
  return { id: d.language, name, share, tongue: tongue && tongue !== name ? tongue : null, under: null, voice: voices.byId.get(d.language) || null };
}

/** What is listed for a language: first hello, water and the state's name, with item null where there is no recording; then the rest. */
export function rowsOf(voices, lang, state) {
  const w = (k) => ({ key: k, en: voices.wordById.get(k).en, hi: voices.wordById.get(k).hi, item: lang.words[k] || null });
  const at = state || Object.keys(lang.states)[0]; // no place was pressed: the first state whose name is recorded
  const names = at ? [{ key: "state", state: at, item: lang.states[at] || null }] : [];
  return { first: [...FIRST.map(w), ...names], more: Object.keys(lang.words).filter((k) => !FIRST.includes(k)).map(w) };
}

/** The recordings a press plays, one after the other: those of `first`, or the first two words there are when it has none. */
export function playlist({ first, more }) {
  const have = first.filter((r) => r.item);
  return have.length > 1 ? have : [...have, ...more].slice(0, 3);
}

/** The language most people of each state speak, by its districts: Map(state code → language slug). rows: [{state, language, population}] */
export function stateLanguages(rows) {
  const sum = new Map();
  for (const d of rows) {
    if (!d.language || !d.population) continue;
    const s = sum.get(d.state) || sum.set(d.state, new Map()).get(d.state);
    s.set(d.language, (s.get(d.language) || 0) + d.population);
  }
  return new Map([...sum].map(([state, m]) => [state, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
}

/** The languages that have the word, in the order of voices.json, for playing it all over India. */
export const tourOf = (voices, word) => voices.languages.filter((l) => l.words[word]);

/** #hear=telugu, telugu.TS, or "all" (nothing chosen yet) → {lang, state}; null for what is not in the file. */
export function readAddress(voices, text) {
  const [id, state = null] = String(text || "").split("."), lang = voices.byId.get(id);
  return lang ? { lang, state: state && /^[A-Z]{2}$/.test(state) ? state : null } : null;
}
