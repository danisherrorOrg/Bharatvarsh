// What the "My district" poster says and draws: the district's best ranks, a fact, its outline and its address. No DOM, so
// tests/test_picture_js.py runs it in Node.
import { int, pct } from "../../format.js";
import { nthHi } from "../../app/rankWords.js";
import { drawn, lang, pick, placeName, placeOf } from "../../i18n/index.js";
import { approxOf, yearOf } from "../advisors/core/provenance.js";
import { readLines } from "../explore/printModel.js";

// [column, what its best is called, in Hindi, its kind (one of each on a poster), format, 1: the highest is best, -1: the lowest].
// Nothing on religion or caste, and no count that is only bad news.
const MEASURES = [
  ["population", "Most people", "सबसे ज़्यादा लोग", "people", int, 1],
  ["land_km2", "Largest area", "सबसे बड़ा क्षेत्र", "area", (v) => `${int(v)} ${pick("km²", "वर्ग किमी")}`, 1],
  ["forest", "Most land under trees", "पेड़ों से ढकी सबसे ज़्यादा ज़मीन", "land", pct, 1],
  ["literacy", "Highest literacy", "सबसे ज़्यादा साक्षरता", "school", pct, 1],
  ["sex_ratio", "Most females per 1,000 males", "प्रति 1,000 पुरुष सबसे ज़्यादा महिलाएं", "women", int, 1],
  ["electricity", "Most homes with electricity", "बिजली वाले सबसे ज़्यादा घर", "homes", pct, 1],
  ["tap_water", "Most homes with tap water", "नल के पानी वाले सबसे ज़्यादा घर", "homes", pct, 1],
  ["latrine", "Most homes with a latrine", "शौचालय वाले सबसे ज़्यादा घर", "homes", pct, 1],
  ["phone", "Most homes with a phone", "फ़ोन वाले सबसे ज़्यादा घर", "homes", pct, 1],
  ["two_wheeler", "Most homes with a two-wheeler", "दोपहिया वाले सबसे ज़्यादा घर", "homes", pct, 1],
  ["clean_fuel", "Most homes with clean cooking fuel", "रसोई के साफ़ ईंधन वाले सबसे ज़्यादा घर", "homes", pct, 1],
  ["sanitation", "Most people with improved sanitation", "बेहतर स्वच्छता वाले सबसे ज़्यादा लोग", "homes", pct, 1],
  ["institutional_births", "Most births in hospital", "अस्पताल में सबसे ज़्यादा जन्म", "health", pct, 1],
  ["stunting", "Fewest children too short for their age", "उम्र के हिसाब से नाटे बच्चे सबसे कम", "health", pct, -1],
  ["mpi_poor", "Fewest people in poverty (MPI)", "सबसे कम ग़रीब लोग (MPI)", "income", pct, -1],
  ...[["rice", "Rice", "चावल"], ["wheat", "Wheat", "गेहूं"], ["millets", "Millets", "मोटे अनाज"], ["pulses", "Pulses", "दालें"], ["oilseeds", "Oilseeds", "तिलहन"], ["cotton", "Cotton", "कपास"], ["sugarcane", "Sugarcane", "गन्ना"]]
    .map(([id, en, hi]) => [`crop_${id}`, `${en}: largest share of the crops`, `${hi}: फ़सलों में सबसे बड़ा हिस्सा`, "crop", pct, 1]),
];
const FIELDS = 0.1; // the crops of a district of which less than this is sown say little of it (Mumbai)
const FEW = 8; // districts a state must have for a rank in it to say something
const PODIUM = 3; // such a rank is told when it is one of the first three

/**
 * The `n` best ranks of a district, the best first and of as many kinds as there are: [{key, label, value, year, source, approx, n, of, joint, india}].
 * d: a counties.json row object; all: every district's; fields: counties.json's. A figure taken over from the district it was
 * carved from is not its own and gets no rank. A place in the lower half is none of its best: there may be fewer than `n`.
 */
export function bestRanks(d, all, fields, n = 3) {
  const by = new Map(fields.map((f) => [f.key, f])), found = [];
  if (d.method == null) return []; // the census could not count there
  const own = (o, f) => o.method != null && (!f.key.startsWith("crop_") || o.crops_area / 100 >= FIELDS * o.land_km2) && typeof o[f.key] === "number" && !/parent/.test({ nfhs5_districts: o.nfhs_match, nfhs6_districts: o.nfhs6_match, niti_mpi: o.mpi_match, des_apy: o.crops_match }[f.source] || "");
  for (const [key, en, hi, kind, format, best] of MEASURES) {
    const f = by.get(key), v = d[key];
    if (!f || !own(d, f) || (best > 0 && v <= 0)) continue;
    const rank = (list) => {
      const values = list.filter((o) => own(o, f)).map((o) => o[key]);
      return { n: 1 + values.filter((x) => (x - v) * best > 0).length, of: values.length, joint: values.filter((x) => x === v).length > 1 };
    };
    const india = { ...rank(all), india: true }, state = { ...rank(all.filter((o) => o.state === d.state)), india: false };
    const at = state.of >= FEW && state.n / state.of < india.n / india.of && (state.n <= PODIUM || india.n > india.of / 2) ? state : india;
    if (at.n > at.of / 2) continue;
    const row = { level: "districts", v: d };
    found.push({ key, kind, label: pick(en, hi), value: format(v), year: yearOf(f, row), source: f.source, approx: Boolean(approxOf(f, row)), ...at });
  }
  found.sort((a, b) => a.n / a.of - b.n / b.of);
  const seen = new Set(), first = found.filter((r) => !seen.has(r.kind) && seen.add(r.kind));
  return [...first, ...found.filter((r) => !first.includes(r))].slice(0, n);
}

const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
/** "3rd of 734 in India", "joint 1st of 33 in Rajasthan". */
export const rankText = (r, state) => pick(`${r.joint ? "joint " : ""}${nth(r.n)} of ${r.of} in ${r.india ? "India" : state}`,
  `${r.india ? "भारत" : placeName(state)} के ${r.of} ज़िलों में ${r.joint ? "संयुक्त रूप से " : ""}${r.n === 1 ? "पहला" : nthHi(r.n)}`);

/** What a farming district's poster leads with: [[what, text], …] of its crops, rain and rivers, or null where most people do other work.
 *  rivers: names, the biggest first. */
export function farmLines(d, rivers = []) {
  if (!(d.employed > 0) || !(d.food / d.employed >= 0.5) || !d.top_crops) return null;
  const crops = d.top_crops.split("; ").map((c) => drawn(c)).join(", ");
  return [[pick("Main crops", "मुख्य फ़सलें"), `${crops}${d.crops_year ? ` (${d.crops_year})` : ""}`],
    d.rainfall_recent != null && [pick("Rain", "बारिश"), pick(`about ${int(Math.round(d.rainfall_recent / 10) * 10)} mm in a year (1991–2020)`, `साल में लगभग ${int(Math.round(d.rainfall_recent / 10) * 10)} मिमी (1991–2020)`)],
    rivers.length > 0 && [pick("Rivers", "नदियां"), rivers.slice(0, 4).map(placeName).join(", ")]].filter(Boolean);
}

/**
 * A fact about the district: of its World Heritage Site, its city, else its best known place, as they are written in place_facts.json;
 * else its languages. → {name (whose fact it is, or null), text, source} or null.
 * entries: the search entries (app/searchIndex.js); facts: place_facts.json `facts`; city: its row of cities.json or null.
 */
export function posterFact(d, { entries = [], facts = {}, city = null, state = "", name = d.name } = {}) {
  const here = entries.filter((e) => e.layer && e.district === name && e.state === state).sort((a, b) => b.weight - a.weight).map((e) => [`${e.layer}:${e.id}`, placeOf(e.id, e.name)]);
  const order = [...here.filter(([k]) => k.startsWith("wonders:")), ...(city ? [[`cities:${city.id}`, city.name]] : []), ...here];
  for (const [key, place] of order) {
    const f = facts[key], list = f && (lang() === "hi" ? f.hi : f.en);
    if (list?.length) return { name: place, text: list.find((t) => t.length <= 150) || list[0], source: /wikipedia/.test(f.url || "") ? pick("Wikipedia", "विकिपीडिया") : null };
  }
  return null;
}

/** Border pieces joined end to end into closed rings: [[[x, y], …], …]. */
export function ringsOf(pieces) {
  const key = ([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`, ends = new Map(), used = new Set(), rings = [];
  pieces.forEach((p, i) => { for (const e of [p[0], p.at(-1)]) ends.has(key(e)) ? ends.get(key(e)).push(i) : ends.set(key(e), [i]); });
  pieces.forEach((p, i) => {
    if (used.has(i)) return;
    used.add(i);
    const ring = [...p];
    while (key(ring[0]) !== key(ring.at(-1))) {
      const next = ends.get(key(ring.at(-1))).find((j) => !used.has(j));
      if (next == null) break;
      used.add(next);
      const q = pieces[next];
      ring.push(...(key(q[0]) === key(ring.at(-1)) ? q : [...q].reverse()).slice(1));
    }
    rings.push(ring);
  });
  return rings;
}

const boxOf = (rings) => rings.flat().reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
/** The outline of India, the lines between its states, and district k's outline, in map km: {india, states, district: rings, box, districtBox}. */
export function shapesOf(w, file, k) {
  const lines = (file.read ??= readLines(file)), stateOf = (j) => (j < 0 ? null : w.raw.counties[j].state);
  const india = ringsOf(lines.filter((l) => l.a < 0 !== l.b < 0).map((l) => l.points));
  const district = ringsOf(lines.filter((l) => (l.a === k) !== (l.b === k)).map((l) => l.points));
  const states = lines.filter((l) => l.a >= 0 && l.b >= 0 && stateOf(l.a) !== stateOf(l.b)).map((l) => l.points);
  return { india, states, district, box: boxOf(india), districtBox: boxOf(district) };
}

/** The address of the district on the map, in the language of the poster. `site`: without https://. */
export const districtUrl = (site, c) => `https://${site}/${lang() === "hi" ? "?lang=hi" : ""}#state=${c.state}&district=${c.code}`;
