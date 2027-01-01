// "Where would suit you?": what each district has of the things a visitor asks for, and how well it matches them. No DOM, so
// tests/test_suit_js.py runs it in Node. Religion, caste and language are left out on purpose: they are not a thing to choose neighbours by.
//   A figure becomes points, 0 to 1, by its place among the districts: 1 for the best, 0 for the last, the same for equal figures.
//   The match is the mean of the points, each as heavy as its slider. What has no figure is left out of the mean, never counted as 0.
import { int, pct } from "../../format.js";
import { drawn, pick, placeName } from "../../i18n/index.js";
import { DISTRICT_LENS } from "../advisors/core/provenance.js";
import { districtValues } from "./twoModel.js";

export const LEVELS = [pick("not at all", "बिल्कुल नहीं"), pick("a little", "थोड़ा"), pick("quite", "काफ़ी"), pick("a lot", "बहुत")];
export const HIGH = 1000, BIG = 1e6; // what counts as hills (m above the sea) and as a big city (people, 2011)
export const ENOUGH = 2 / 3; // a district without figures for this much of the weight is not matched: two small ones would top the list
export const START = { summer: 3, literacy: 2, water: 2, city: 2 };
const RAMP = ["#3b1f4f", "#3d4a7d", "#2f7a86", "#4faa74", "#a8cf56", "#fdf08a"];

const deg = (v) => pick(`${Math.round(v)} °C`, `${Math.round(v)} °से`);
const ten = (v) => int(Math.round(v / 10) * 10);
const away = (en, hi, here, hiHere) => (v) => (v === 0 ? pick(here, hiHere) : pick(`${en} ${ten(Math.max(v, 10))} km away`, `${hi} ${ten(Math.max(v, 10))} किमी दूर`));
const events = (one, many, hi) => (v) => pick(`${int(Math.round(v))} ${Math.round(v) === 1 ? one : many}`, `${int(Math.round(v))} ${hi}`);

/* A measure: {id: its name in the address, group, lens: an id of lenses.json, or far: what the distance is to, good: 1 when more is better and -1 when less is,
   name: what is asked for, other: the opposite wish, where people differ, say(value, k): the figure in words, note: what it is and of when} */
export const MEASURES = [
  { id: "summer", group: "weather", lens: "hottest", good: -1, name: pick("Cool summers", "ठंडी गर्मियां"), say: (v) => pick(`${deg(v)} in the hot season`, `गर्मियों में ${deg(v)}`),
    note: pick("usual afternoon of the hottest month, 1961–90", "सबसे गर्म महीने की आम दोपहर, 1961–90") },
  { id: "winter", group: "weather", lens: "coldest", good: 1, name: pick("Mild winters", "हल्की सर्दियां"), other: pick("Cold winters", "कड़ाके की सर्दियां"), say: (v) => pick(`${deg(v)} on winter nights`, `सर्दी की रातों में ${deg(v)}`),
    note: pick("usual night of the coldest month, 1961–90", "सबसे ठंडे महीने की आम रात, 1961–90") },
  { id: "rain", group: "weather", lens: "rainfall", good: -1, name: pick("Little rain", "कम बारिश"), other: pick("Much rain", "ज़्यादा बारिश"), say: (v) => pick(`${ten(v)} mm of rain`, `${ten(v)} मिमी बारिश`),
    note: pick("a year, mean of 1961–90", "साल भर की, 1961–90 का औसत") },
  { id: "hills", group: "land", far: "hills", good: -1, name: pick("Near the hills", "पहाड़ों के पास"), say: away("hills", "पहाड़", "hills in the district", "ज़िले में पहाड़"),
    note: pick(`land over ${int(HIGH)} m high, in a straight line from the middle of the district`, `${int(HIGH)} मी से ऊंची ज़मीन, ज़िले के बीच से सीधी दूरी`) },
  { id: "sea", group: "land", far: "sea", good: -1, name: pick("Near the sea", "समुद्र के पास"), say: away("sea", "समुद्र", "on the coast", "समुद्र तट पर"),
    note: pick("in a straight line from the middle of the district", "ज़िले के बीच से सीधी दूरी") },
  { id: "trees", group: "land", lens: "forest", good: 1, name: pick("Many trees", "ज़्यादा पेड़"), say: (v) => pick(`trees on ${pct(v, 0)} of the land`, `${pct(v, 0)} ज़मीन पर पेड़`),
    note: pick("seen by satellite, 2021; orchards and plantations count", "उपग्रह से, 2021; बाग़ान भी शामिल") },
  { id: "literacy", group: "people", lens: "literacy", good: 1, name: pick("Literacy", "साक्षरता"), say: (v) => pick(`${pct(v, 0)} can read and write`, `${pct(v, 0)} लोग पढ़-लिख सकते हैं`),
    note: pick("people aged 7 and over, Census 2011", "7 साल और उससे बड़े लोग, जनगणना 2011") },
  { id: "water", group: "people", lens: "tap_water", good: 1, name: pick("Tap water", "नल का पानी"), say: (v) => pick(`tap water in ${pct(v, 0)} of homes`, `${pct(v, 0)} घरों में नल का पानी`),
    note: pick("homes, census of houses of 2010: an old figure", "घर, 2010 की मकान गणना: पुराना आंकड़ा") },
  { id: "toilets", group: "people", lens: "sanitation", good: 1, name: pick("Good sanitation", "अच्छी स्वच्छता"), say: (v) => pick(`good sanitation for ${pct(v, 0)}`, `${pct(v, 0)} लोगों के लिए अच्छी स्वच्छता`),
    note: pick("people with an improved toilet of their own, survey of 2019–21", "अपने बेहतर शौचालय वाले लोग, 2019–21 का सर्वे") },
  { id: "hospital", group: "people", lens: "institutional_births", good: 1, name: pick("Births in hospital", "अस्पताल में जन्म"), say: (v) => pick(`${pct(v, 0)} of births in hospital`, `${pct(v, 0)} जन्म अस्पताल में`),
    note: pick("a sign of health care within reach, survey of 2019–21", "इलाज की पहुंच का एक संकेत, 2019–21 का सर्वे") },
  { id: "space", group: "people", lens: "density", good: -1, name: pick("Few people around", "कम भीड़"), other: pick("Many people around", "ज़्यादा लोग आसपास"), say: (v) => pick(`${int(v)} people per km²`, `हर वर्ग किमी में ${int(v)} लोग`),
    note: pick("Census 2011", "जनगणना 2011") },
  { id: "city", group: "people", far: "city", good: -1, name: pick("A big city nearby", "पास में बड़ा शहर"),
    note: pick("10 lakh people or more in 2011, in a straight line from the middle of the district", "2011 में 10 लाख या ज़्यादा लोग, ज़िले के बीच से सीधी दूरी") },
  { id: "storms", group: "hazards", lens: "cyclones", good: -1, name: pick("Few cyclones", "कम चक्रवात"), say: events("cyclone", "cyclones", "चक्रवात"), note: pick("passed within 100 km, 1990–2025", "100 किमी के भीतर से गुज़रे, 1990–2025") },
  { id: "quakes", group: "hazards", lens: "earthquakes", good: -1, name: pick("Few earthquakes", "कम भूकंप"), say: events("earthquake", "earthquakes", "भूकंप"),
    note: pick("magnitude 5 or more within 100 km, 1976–2025; not the official zone map", "100 किमी के भीतर 5 या ज़्यादा तीव्रता के, 1976–2025; आधिकारिक ज़ोन का नक्शा नहीं") },
  { id: "floods", group: "hazards", lens: "floods", good: -1, name: pick("Mild floods", "कम बाढ़"), say: (v) => pick(`flood index ${v.toFixed(1)}`, `बाढ़ सूचकांक ${v.toFixed(1)}`),
    note: pick("severity index of 1967–2023", "1967–2023 का गंभीरता सूचकांक") },
];
export const GROUPS = [["weather", pick("Weather", "मौसम")], ["land", pick("Land", "ज़मीन")], ["people", pick("People and homes", "लोग और घर")], ["hazards", pick("Hazards", "आपदाएं")]];
const byId = new Map(MEASURES.map((m) => [m.id, m]));
// The distances are worked out here. As lenses of their own they name their source (app/share.js, app/placeActions.js).
const FAR = { hills: ["Distance to the hills", "etopo"], sea: ["Distance to the sea", "etopo"], city: ["Distance to a big city", "census2011_cities"] };

// ---- the address: #suit=summer3,rain-2 (a minus: the opposite wish), "none" when every slider is at 0 ----
export const formatWants = (wants) => MEASURES.filter((m) => wants[m.id]).map((m) => m.id + wants[m.id]).join(",") || "none";
/** → {id: 1..3, or -1..-3 for the opposite}, or null when the text names nothing that is here. */
export function parseWants(text) {
  const out = {};
  for (const part of String(text || "").split(",")) {
    const [, id, minus, n] = /^([a-z]+)(-?)([1-3])$/.exec(part) || [];
    if (byId.has(id) && !(minus && !byId.get(id).other)) out[id] = minus ? -n : +n;
  }
  return Object.keys(out).length || text === "none" ? out : null;
}
export const wishOf = (m, want) => (want < 0 ? m.other : m.name);

/** Each value's place among the others, 0 (lowest) to 1 (highest); equal values share one, null stays null. */
export function places(values) {
  const sorted = values.filter((v) => v != null).sort((a, b) => a - b), at = new Map();
  for (let i = 0, j; i < sorted.length; i = j) {
    for (j = i; sorted[j] === sorted[i]; j++);
    at.set(sorted[i], (i + j - 1) / 2);
  }
  const all = [...at.values()], low = all[0], span = all.at(-1) - low;
  return values.map((v) => (v == null ? null : span ? (at.get(v) - low) / span : 1));
}

/**
 * lenses: id → lens; counties: counties.json; world: world.json; grid: hex.js makeGrid(world.grid); cities: cities.json.
 * → {has(m), middles: [[x, y] of each district], match(wants), say(m, k)}
 */
export function suitModel({ lenses, counties, world, grid, cities }) {
  const rows = counties.rows.map((r) => Object.fromEntries(counties.columns.map((c, j) => [c, r[j]])));
  const hexes = rows.map(() => []);
  world.county.forEach((d, i) => { if (d >= 0) hexes[d].push(i); });
  const small = rows.map((_, k) => !hexes[k].length);
  rows.forEach((r, k) => { if (small[k] && Number.isInteger(r.cell)) hexes[k].push(r.cell); }); // smaller than a hex: the one it lies in
  const real = rows.map((r) => r.method != null); // not the two areas that no census of districts covers
  const middles = hexes.map((h) => (h.length ? [grid.cx, grid.cy].map((f) => h.reduce((s, i) => s + f(i), 0) / h.length) : null));
  const nearCity = new Map(); // district → its nearest big city

  const isSea = (i) => i >= 0 && (world.water[i] === 1 || world.water[i] === 2);
  const near = (at, list) => list.reduce((best, p) => { const d = Math.hypot(p[0] - at[0], p[1] - at[1]); return d < best[0] ? [d, p[2]] : best; }, [Infinity, null]);
  const cells = (test) => world.owner.flatMap((_, i) => (test(i) ? [[grid.cx(i), grid.cy(i), i]] : []));
  const distance = {
    hills() {
      const high = (i) => world.owner[i] >= 0 && world.elev_max[i] >= HIGH, all = cells(high);
      return rows.map((_, k) => (!middles[k] ? null : hexes[k].some(high) ? 0 : near(middles[k], all)[0]));
    },
    sea() {
      const coast = (i) => [0, 1, 2, 3, 4, 5].some((d) => isSea(grid.neighbour(i, d))), all = cells(isSea);
      return rows.map((_, k) => (!middles[k] ? null : hexes[k].some(coast) ? 0 : near(middles[k], all)[0]));
    },
    city() {
      const big = cities.filter((c) => c.population >= BIG), all = big.map((c) => [c.x, c.y, c]);
      return rows.map((r, k) => {
        const own = big.find((c) => c.counties?.includes(r.code)), [d, c] = own ? [0, own] : middles[k] ? near(middles[k], all) : [null, null];
        nearCity.set(k, c);
        return Number.isFinite(d) ? (d < grid.R ? 0 : d) : null; // in the next hex or nearer: it is the city's own
      });
    },
  };
  const has = (m) => Boolean(m.far ? m.far !== "city" || cities?.length : lenses.get(m.lens));
  const figures = new Map();
  // A district's own figure where the lens has one for districts (none is none: what the hexes around it say is not its own), else the mean of its hexes.
  const column = new Map(Object.entries(DISTRICT_LENS).map(([c, id]) => [id, c]));
  const ofLens = (id) => (counties.columns.includes(column.get(id)) ? rows.map((r) => r[column.get(id)] ?? null) : districtValues(lenses.get(id), rows, (k) => hexes[k]));
  /** {values, places} of a measure: what it says of each district. */
  function of(m) {
    if (!figures.has(m.id)) {
      const values = (m.far ? distance[m.far]() : ofLens(m.lens)).map((v, k) => (real[k] ? v : null));
      figures.set(m.id, { values, places: places(values) });
    }
    return figures.get(m.id);
  }
  /** What measure m says of district k, in words; null without a figure. */
  function say(m, k) {
    const v = of(m).values[k];
    if (v == null) return null;
    if (m.id !== "city") return m.say(v);
    const name = placeName(nearCity.get(k).name);
    return v === 0 ? pick(`${name} is here`, `${name} यहीं है`) : pick(`${name} ${ten(Math.max(v, 10))} km away`, `${name} ${ten(Math.max(v, 10))} किमी दूर`);
  }

  /** wants: parseWants(). → {of: the match of each district, 0..1 or null, asked: [measures], known: how many of them each district has, top: the ten best} */
  function match(wants) {
    const asked = MEASURES.filter((m) => wants[m.id] && has(m)).sort((a, b) => Math.abs(wants[b.id]) - Math.abs(wants[a.id])), total = asked.reduce((s, m) => s + Math.abs(wants[m.id]), 0);
    const known = rows.map(() => 0);
    const result = rows.map((_, k) => {
      let sum = 0, weight = 0;
      for (const m of asked) {
        const p = of(m).places[k], n = wants[m.id];
        if (p == null) continue;
        known[k]++;
        weight += Math.abs(n);
        sum += Math.abs(n) * (m.good * Math.sign(n) > 0 ? p : 1 - p);
      }
      return total && weight >= ENOUGH * total - 1e-9 ? sum / weight : null;
    });
    const top = result.flatMap((v, k) => (v == null ? [] : [k])).sort((a, b) => result[b] - result[a] || known[b] - known[a] || a - b).slice(0, 10);
    return { of: result, asked, known, top };
  }
  return { has, match, middles, say, rows };
}

/** The match as a lens: its colours run from the lowest to the highest match, in steps of 5%. `pair` gives the lenses behind it (their sources), and keeps it out of `lens=`. */
export function suitLens(wants, result, lenses, county) {
  const all = result.of.filter((v) => v != null), low = Math.floor(Math.min(...all, 1) * 20) / 20, high = Math.ceil(Math.max(...all, 0) * 20) / 20;
  return {
    id: `suit-${formatWants(wants).replaceAll(",", "_")}`, name: pick("Where would suit you", "आपके लिए कौन सी जगह"), icon: "sliders", emoji: "🎚️", format: "pct", scale: "linear",
    domain: all.length ? [low, high > low ? high : low + 0.05] : [0, 1], higher_is: "neutral", unit: pick("match with what you chose", "आपकी पसंद से मेल"), description: "", ramp: RAMP,
    pair: result.asked.map((m) => lenses.get(m.lens) || { id: `suit-${m.id}`, name: drawn(FAR[m.far][0]), unit: "km", source: FAR[m.far][1] }),
    ofDistrict: result.of, values: county.map((d) => (d >= 0 ? result.of[d] : null)),
  };
}
