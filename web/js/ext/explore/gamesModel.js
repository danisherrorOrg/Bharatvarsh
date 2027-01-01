// The rules of the games (games.js): the battle cards and how the computer plays them, the topics and which wrong answers are fair, the
// figures to guess and their points, and the shortest round trip. No DOM, so tests/test_games_js.py runs it in Node.
import { count3, int, pct } from "../../format.js";
import { pick } from "../../i18n/index.js";
import { unproject } from "../live/model.js";
import { cellsOfAll } from "./mysteryModel.js";
import { EASY, shuffled } from "./quizModel.js";

const share = (v) => pct(v, 1), rupee = (v) => `₹${int(v)}`, metres = (v) => `${int(v)} ${pick("m", "मी")}`;
const km2 = (v) => `≈ ${int(Math.round(v / 100) * 100)} ${pick("km²", "वर्ग किमी")}`;
const CENSUS = ["census of 2011", "2011 की जनगणना"], SEEN = ["satellite, 2021", "उपग्रह, 2021"];

// --- battle cards ---------------------------------------------------------------------------------------------------------
export const ROUNDS = 10; // cards each
const PEOPLE = { key: "people", name: ["People", "लोग"], note: CENSUS, fmt: count3 };
const LITERACY = { key: "literacy", name: ["Can read and write", "पढ़-लिख सकते हैं"], note: CENSUS, fmt: share };
const FEMALES = { key: "females", name: ["Females per 1,000 males", "1,000 पुरुषों पर महिलाएं"], note: CENSUS, fmt: int };
const AREA = { key: "area", name: ["Area", "क्षेत्रफल"], note: ["measured on this map", "इस नक्शे पर मापा गया"], fmt: km2 };
const TREES = { key: "trees", name: ["Tree cover", "पेड़ों से ढकी ज़मीन"], note: SEEN, fmt: share };
/** The decks: six measures each, and on every one the higher figure takes the card. */
export const DECKS = {
  states: [PEOPLE, AREA, LITERACY, { key: "income", name: ["Income per person", "प्रति व्यक्ति आय"], note: ["in a year, 2024-25 or the newest", "साल में, 2024-25 या सबसे नई"], fmt: rupee }, TREES, FEMALES],
  cities: [PEOPLE, LITERACY, FEMALES, { key: "height", name: ["Height of the land", "ज़मीन की ऊंचाई"], note: ["average around the city", "शहर के आसपास का औसत"], fmt: metres },
    { key: "rain", name: ["Rain in a year", "साल की बारिश"], note: ["1961–1990", "1961–1990"], fmt: (v) => `${int(v)} ${pick("mm", "मिमी")}` }, { key: "heat", name: ["Hottest afternoons", "सबसे गर्म दोपहर"], note: ["average of the hottest month, 1961–1990", "सबसे गर्म महीने का औसत, 1961–1990"], fmt: (v) => `${v.toFixed(1)} °C` }],
  districts: [PEOPLE, AREA, LITERACY, TREES, { key: "fields", name: ["Farmland", "खेत"], note: SEEN, fmt: share }, FEMALES],
};
/** All cards of a deck: [{id, name, state, cells, values: {measure: figure}}]. A place that lacks a figure has no card: nothing is made up.
 *  env: {w, states, cities, rows (counties.json as objects), lens(id) → a lens of lenses.json}. */
export function cardsOf(deck, { w, states, cities, rows, lens }) {
  const { owner, counties, states: list, elev } = w.raw;
  let cards;
  if (deck === "cities") {
    const at = (id, c) => lens(id)?.values[c] ?? null;
    cards = cities.slice(0, 60).map((c) => ({ id: c.id, name: c.name, state: null, cells: c.footprint?.length ? c.footprint : [c.cell],
      values: { people: c.population, literacy: c.literacy, females: c.sex_ratio, height: elev[c.cell] ?? null, rain: at("rainfall", c.cell), heat: at("hottest", c.cell) } }));
  } else if (deck === "districts") {
    const cells = cellsOfAll(w), by = new Map(list.map((s) => [s.code, s.name]));
    cards = counties.map((c, k) => ({ id: c.code, name: c.name, state: by.get(c.state), cells: cells[k], r: rows[k] })).filter((c) => c.r && c.cells.length >= 3)
      .map(({ r, ...c }) => ({ ...c, values: { people: r.population, area: r.land_km2, literacy: r.literacy, trees: r.forest, fields: r.crop, females: r.sex_ratio } }));
  } else {
    const area = new Map(), cells = list.map(() => []);
    for (const r of rows) if (r.land_km2 != null) area.set(r.state, (area.get(r.state) || 0) + r.land_km2);
    owner.forEach((o, i) => { if (o >= 0) cells[o].push(i); });
    cards = states.map((s) => ({ id: s.code, name: s.name, state: null, cells: cells[list.findIndex((x) => x.code === s.code)] || [],
      values: { people: s.population, area: area.get(s.abbr) ?? null, literacy: s.literacy, income: s.pc_nsdp, trees: s.land?.forest ?? null, females: s.sex_ratio } }));
  }
  return cards.filter((c) => c.cells.length && DECKS[deck].every((m) => Number.isFinite(c.values[m.key])));
}
/** Two hands of ROUNDS cards. */
export function deal(cards, rnd = Math.random) {
  const l = shuffled(cards, rnd);
  return { mine: l.slice(0, ROUNDS), theirs: l.slice(ROUNDS, 2 * ROUNDS) };
}
/** Who takes the cards: 1 the first, -1 the second, 0 nobody: what reads the same is the same. */
export const duel = (measure, a, b) => (measure.fmt(a.values[measure.key]) === measure.fmt(b.values[measure.key]) ? 0 : a.values[measure.key] > b.values[measure.key] ? 1 : -1);
/** The computer's choice: what its card is best at among all cards, and one time in three its second best, so that it can be beaten. It sees its own card only. */
export function computerPick(deck, card, cards, rnd = Math.random) {
  const beats = (m) => cards.filter((c) => c.values[m.key] < card.values[m.key]).length;
  const l = DECKS[deck].map((m) => [beats(m), m]).sort((a, b) => b[0] - a[0]);
  return l[rnd() < 1 / 3 ? 1 : 0][1];
}

// --- guess the topic -------------------------------------------------------------------------------------------------------
export const TOPIC_ROUNDS = 8;
// What the map may show, in words that need no legend. Religion, caste and tribe are left out on purpose, as in "What stands out".
export const TOPICS = {
  density: ["How many people live on each km²", "हर वर्ग किमी में कितने लोग रहते हैं"], decadal_growth: ["How fast the population grew, 2001–11", "आबादी कितनी तेज़ी से बढ़ी, 2001–11"],
  urban: ["How many people live in towns", "कितने लोग शहरों में रहते हैं"], sex_ratio: ["Females for every 1,000 males", "हर 1,000 पुरुषों पर महिलाएं"], literacy: ["How many people can read and write", "कितने लोग पढ़-लिख सकते हैं"],
  other_language: ["How many speak another language than most around them", "कितने लोग आसपास से अलग भाषा बोलते हैं"], stunting: ["Children too short for their age", "उम्र के हिसाब से छोटे क़द के बच्चे"],
  mpi_poor: ["How many people are poor", "कितने लोग ग़रीब हैं"], clean_fuel: ["Homes that cook with gas or electricity", "गैस या बिजली से खाना पकाने वाले घर"], tap_water: ["Homes with tap water", "नल के पानी वाले घर"],
  electricity: ["Homes with electric light", "बिजली की रोशनी वाले घर"], two_wheeler: ["Homes with a scooter or motorcycle", "स्कूटर या मोटरसाइकिल वाले घर"],
  crop_rice: ["Where rice is grown", "धान कहां उगता है"], crop_wheat: ["Where wheat is grown", "गेहूं कहां उगता है"], crop_millets: ["Where millets are grown", "मोटा अनाज कहां उगता है"], crop_pulses: ["Where pulses are grown", "दालें कहां उगती हैं"],
  crop_oilseeds: ["Where oilseeds are grown", "तिलहन कहां उगते हैं"], crop_cotton: ["Where cotton is grown", "कपास कहां उगती है"], crop_sugarcane: ["Where sugarcane is grown", "गन्ना कहां उगता है"],
  rainfall: ["How much rain falls in a year", "साल में कितनी बारिश होती है"], monsoon: ["How much of the rain comes from June to September", "बारिश का कितना हिस्सा जून से सितंबर में आता है"],
  hottest: ["How hot the hottest month is", "सबसे गर्म महीना कितना गर्म है"], coldest: ["How mild the coldest nights are", "सबसे ठंडी रातें कितनी हल्की हैं"], warming: ["How much warmer it has become", "मौसम कितना गर्म हुआ है"],
  forest: ["How much land is under trees", "कितनी ज़मीन पर पेड़ हैं"], farmland: ["How much land is farmed", "कितनी ज़मीन पर खेती है"], developed: ["How much land is built up", "कितनी ज़मीन पर इमारतें और सड़कें हैं"],
  cyclones: ["How many cyclones have passed", "कितने चक्रवात गुज़रे"], earthquakes: ["How many strong earthquakes there were", "कितने तेज़ भूकंप आए"],
};
const ALIKE = 0.6; // two maps that go together more than this look the same: one is never a wrong answer for the other
/** How much two lenses go together over India, -1 to 1, on their own scales. */
export function likeness(w, a, b) {
  const f = (l) => (v) => (l.scale === "log" ? Math.log(Math.max(v, l.domain[0])) : v), fa = f(a), fb = f(b), x = [], y = [];
  for (let i = 0; i < a.values.length; i += 3) if (w.raw.owner[i] >= 0 && a.values[i] != null && b.values[i] != null) { x.push(fa(a.values[i])); y.push(fb(b.values[i])); }
  const mean = (l) => l.reduce((s, v) => s + v, 0) / l.length, mx = mean(x), my = mean(y);
  let xy = 0, xx = 0, yy = 0;
  x.forEach((v, i) => { xy += (v - mx) * (y[i] - my); xx += (v - mx) ** 2; yy += (y[i] - my) ** 2; });
  return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
}
/** A round: [{lens, options: [lens id, …] (four), right}]. used: topics asked on this visit, which wait until the others have had their turn. */
export function topicRound(w, lenses, { n = TOPIC_ROUNDS, rnd = Math.random, used = new Set() } = {}) {
  const all = lenses.filter((l) => TOPICS[l.id]);
  if (all.filter((l) => !used.has(l.id)).length < n) used.clear();
  return shuffled(all.filter((l) => !used.has(l.id)), rnd).slice(0, n).map((lens) => {
    used.add(lens.id);
    // One wrong answer of the same kind where there is one that looks different, then any others.
    const other = shuffled(all.filter((l) => l !== lens && likeness(w, lens, l) < ALIKE), rnd), kin = other.find((l) => l.group === lens.group);
    const wrong = [...new Set([kin, ...other].filter(Boolean))].slice(0, 3), options = shuffled([lens, ...wrong], rnd).map((l) => l.id);
    return { lens, options, right: options.indexOf(lens.id) };
  });
}

// --- guess the number ------------------------------------------------------------------------------------------------------
export const NUMBER_ROUNDS = 8;
const two = (v) => { const p = 10 ** (Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; }; // two figures: 1,20,00,000
/** A slider: {steps, at(step) → figure, of(figure) → its place, 0..1}. */
const linear = (lo, hi, step) => ({ steps: Math.round((hi - lo) / step), at: (k) => lo + k * step, of: (v) => (v - lo) / (hi - lo) });
const tenfold = (lo, hi, steps) => ({ steps, at: (k) => two(lo * (hi / lo) ** (k / steps)), of: (v) => Math.log(v / lo) / Math.log(hi / lo) });
const whole = (v) => pct(v, 0), PART = linear(0, 1, 0.01);
// [what it is asked of, its question for a place, slider, how the figure reads (the guess, then the answer), where from, get(row), India's own]
const ASK = {
  s_people: { of: "states", ask: (p) => pick(`How many people lived in ${p} in 2011?`, `2011 में ${p} में कितने लोग रहते थे?`), slider: tenfold(5e4, 3e8, 200), fmt: count3, note: CENSUS, get: (s) => s.population },
  s_literacy: { of: "states", ask: (p) => pick(`What share of the people in ${p} could read and write?`, `${p} में कितने प्रतिशत लोग पढ़-लिख सकते थे?`), slider: PART, fmt: whole, full: share, note: ["people aged 7 and over, census of 2011", "7 साल और उससे बड़े, 2011 की जनगणना"], get: (s) => s.literacy, india: (n) => n.literacy },
  s_urban: { of: "states", ask: (p) => pick(`What share of the people in ${p} lived in towns?`, `${p} के कितने प्रतिशत लोग शहरों में रहते थे?`), slider: PART, fmt: whole, full: share, note: CENSUS, get: (s) => s.urban_share, india: (n) => n.urban_share },
  s_tap: { of: "states", ask: (p) => pick(`What share of the homes in ${p} drank tap water in 2010?`, `2010 में ${p} के कितने प्रतिशत घर नल का पानी पीते थे?`), slider: PART, fmt: whole, full: share, note: ["houselisting census of 2010", "2010 की मकान-सूची जनगणना"], get: (s) => s.tap_water, india: (n) => n.tap_water },
  s_trees: { of: "states", ask: (p) => pick(`How much of ${p} is under trees?`, `${p} की कितनी ज़मीन पर पेड़ हैं?`), slider: PART, fmt: whole, full: whole, note: ["forests, plantations and orchards, by satellite, 2021", "जंगल, बाग़ान और बग़ीचे, उपग्रह से, 2021"], get: (s) => s.land?.forest },
  s_females: { of: "states", ask: (p) => pick(`How many females were there for every 1,000 males in ${p}?`, `${p} में हर 1,000 पुरुषों पर कितनी महिलाएं थीं?`), slider: linear(600, 1200, 5), fmt: int, note: CENSUS, get: (s) => s.sex_ratio, india: (n) => n.sex_ratio },
  s_income: { of: "states", ask: (p) => pick(`What is the yearly income per person in ${p}?`, `${p} में प्रति व्यक्ति सालाना आय कितनी है?`), slider: linear(0, 7e5, 5000), fmt: rupee, note: ["net state domestic product per person, 2024-25 or the newest", "प्रति व्यक्ति शुद्ध राज्य घरेलू उत्पाद, 2024-25 या सबसे नया"], get: (s) => s.pc_nsdp },
  c_people: { of: "cities", ask: (p) => pick(`How many people lived in the city of ${p} in 2011?`, `2011 में ${p} शहर में कितने लोग रहते थे?`), slider: tenfold(2e5, 4e7, 200), fmt: count3, note: ["with its suburbs, census of 2011", "उपनगरों के साथ, 2011 की जनगणना"], get: (c) => c.population },
  p_height: { of: "peaks", ask: (p) => pick(`How high is the peak ${p}?`, `${p} चोटी कितनी ऊंची है?`), slider: linear(0, 9000, 50), fmt: metres, note: ["from Wikidata, December 2026", "विकिडेटा से, दिसंबर 2026"], get: (p) => p.elev_m },
};
export const askOf = (kind) => ASK[kind];
/** A round: [{kind, name, cells, at ([x, y], a peak), value, rank, of, india}], every kind once before any comes again and no place twice. env: {w, states, cities, peaks, nation}. */
export function numberRound({ w, states, cities, peaks, nation }, { n = NUMBER_ROUNDS, rnd = Math.random } = {}) {
  const cells = new Map(w.raw.states.map((s) => [s.code, []]));
  w.raw.owner.forEach((o, i) => { if (o >= 0) cells.get(w.raw.states[o].code).push(i); });
  const pools = { states: states.map((s) => ({ row: s, name: s.name, cells: cells.get(s.code) || [] })), cities: cities.slice(0, 40).map((c) => ({ row: c, name: c.name, cells: c.footprint?.length ? c.footprint : [c.cell] })),
    peaks: EASY.peaks.map((t) => peaks?.find((p) => p.name === t)).filter(Boolean).map((p) => ({ row: p, name: p.name, id: p.id, cells: [w.grid.cellAt(p.x, p.y)], at: [p.x, p.y] })) };
  const taken = new Set(), out = [];
  for (const kind of shuffled(Object.keys(ASK), rnd)) {
    if (out.length === n) break;
    const a = ASK[kind], all = pools[a.of].filter((p) => Number.isFinite(a.get(p.row)) && p.cells.length), p = shuffled(all.filter((x) => !taken.has(x.name)), rnd)[0];
    if (!p) continue;
    taken.add(p.name);
    const value = a.get(p.row);
    out.push({ kind, name: p.name, id: p.id ?? null, cells: p.cells, at: p.at || null, value, rank: all.filter((x) => a.get(x.row) > value).length + 1, of: all.length, india: a.india?.(nation) ?? null });
  }
  return out;
}
/** 0 to 100: a guess that reads as the answer does has 100, and every hundredth of the slider it is off costs 3. */
export function points(kind, guess, value) {
  const { slider, fmt } = ASK[kind];
  return fmt(guess) === fmt(value) ? 100 : Math.max(0, Math.round(100 - 300 * Math.abs(slider.of(guess) - slider.of(value))));
}

// --- the shortest round trip --------------------------------------------------------------------------------------------------
export const STOPS = 8;
const APART = 230; // km: nearer cities would lie on each other on a phone
/** Kilometres between two cities over the round earth. */
export function kmBetween(p, a, b) {
  const [u, v] = [a, b].map((c) => unproject(p, c.x, c.y)), R = Math.PI / 180;
  const h = Math.sin(((v.lat - u.lat) * R) / 2) ** 2 + Math.cos(u.lat * R) * Math.cos(v.lat * R) * Math.sin(((v.lon - u.lon) * R) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
/** Eight of the sixty biggest cities, none near another. */
export function tripCities(cities, rnd = Math.random) {
  for (;;) {
    const out = [];
    for (const c of shuffled(cities.slice(0, 60), rnd)) if (out.every((o) => Math.hypot(o.x - c.x, o.y - c.y) >= APART)) { out.push(c); if (out.length === STOPS) return out; }
  }
}
/** The table of distances between cities, by index. */
export const distances = (p, cities) => cities.map((a) => cities.map((b) => (a === b ? 0 : kmBetween(p, a, b))));
/** The length of a way through the cities of `order`; closed: and back to the first. */
export const lengthOf = (d, order, closed = true) => order.reduce((s, c, i) => s + (i ? d[order[i - 1]][c] : 0), 0) + (closed && order.length > 1 ? d[order.at(-1)][order[0]] : 0);
/** The shortest round trip: {order, km}. All 2,520 of eight cities are tried. */
export function shortest(d) {
  let best = { order: null, km: Infinity };
  const go = (order, km, left) => {
    if (km >= best.km) return;
    if (!left.length) { const all = km + d[order.at(-1)][0]; if (all < best.km) best = { order, km: all }; return; }
    for (const c of left) go([...order, c], km + d[order.at(-1)][c], left.filter((x) => x !== c));
  };
  go([0], 0, d.map((_, i) => i).slice(1));
  return best;
}
/** How much longer than the shortest a trip is, in whole per cent; 0 only for the shortest itself. */
export const over = (km, best) => (km <= best + 0.01 ? 0 : Math.max(1, Math.round((km / best - 1) * 100)));

// --- what is kept -----------------------------------------------------------------------------------------------------------
const whole0 = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
/** The results on this device, from the text in the browser's storage; a broken one begins anew. */
export function readResults(text) {
  let d = null;
  try { d = JSON.parse(text || "null"); } catch { /* broken: begin again */ }
  return Object.fromEntries(["cardsPlayed", "cardsWon", "topic", "number", "tripPlayed", "tripFound"].map((k) => [k, whole0(d?.[k])]));
}
