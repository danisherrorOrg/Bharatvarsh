// The mystery district of a day: which one it is, how far a guess is from it, the clues, and the line of squares to share.
// No DOM, so tests/test_mystery_js.py runs it in Node. The game itself: mystery.js.
import { compact, int, pct } from "../../format.js";
import { aliasOf, hindiAliasOf } from "../../app/aliases.js";
import { fuzzyDistance } from "../../app/fuzzy.js";
import { pick, placeName, placeOf, toHindi } from "../../i18n/index.js";
import { plainName } from "../../ui/placesHere.js";
import { seeded, shuffled } from "./quizModel.js";

export const TRIES = 6;
const FIRST_DAY = "2027-01-01"; // number 1
const MIN_CELLS = 3; // as in the quiz: a smaller district is hard to see on the map, so it is never the answer

// How near a guess is, the nearest first: [up to km, square, colour on the map, name].
const HEAT = [[0, "🟩", "#5fd068", ["found", "मिल गया"]], [150, "🟨", "#ffd84d", ["under 150 km", "150 किमी से कम"]], [400, "🟧", "#ff9a3d", ["under 400 km", "400 किमी से कम"]],
  [900, "🟥", "#ef5350", ["under 900 km", "900 किमी से कम"]], [Infinity, "🟫", "#9a6a4f", ["farther", "और दूर"]]].map(([km, square, color, name]) => ({ km, square, color, name }));
export const heats = () => HEAT;
export const heatOf = (guess) => HEAT.find((h) => (h.km === 0 ? guess.ok : guess.km < h.km || h.km === Infinity));

/** The hexes of every district: [[hex, …] by index into world.json counties]. */
export function cellsOfAll(w) {
  const all = w.raw.counties.map(() => []);
  w.raw.county.forEach((k, i) => { if (k >= 0 && w.raw.owner[i] >= 0) all[k].push(i); });
  return all;
}
const known = (c) => !/no district data/.test(c.name);

/** The number of a day ("2027-01-01" is 1). */
export const numberOf = (day) => Math.round((Date.parse(day) - Date.parse(FIRST_DAY)) / 864e5) + 1;
/** The district of a day, an index into world.json counties: the same for everybody, and none comes twice before all have had their day. */
export function districtOf(w, day, cells = cellsOfAll(w)) {
  const { counties } = w.raw, pool = counties.map((_, k) => k).filter((k) => cells[k].length >= MIN_CELLS && known(counties[k]));
  pool.sort((a, b) => (counties[a].code < counties[b].code ? -1 : 1));
  const n = numberOf(day) - 1, round = Math.floor(n / pool.length);
  return shuffled(pool, seeded(`mystery district ${round}`))[n - round * pool.length];
}

/** The middle of a district, [x, y] in map km; one too small for a hex of its own has the hex of counties.json. */
export function middleOf(w, cells, k, rows = null) {
  const l = cells[k].length ? cells[k] : rows?.[k]?.cell != null ? [rows[k].cell] : [];
  return l.length ? [l.reduce((s, c) => s + w.grid.cx(c), 0) / l.length, l.reduce((s, c) => s + w.grid.cy(c), 0) / l.length] : null;
}
/** A guess: {k, ok, km (between the two middles, to the nearest 10), angle (of the way to the answer, radians, y to the south)}. */
export function judgeGuess(w, cells, rows, k, answer) {
  const a = middleOf(w, cells, k, rows), b = middleOf(w, cells, answer, rows), dx = b[0] - a[0], dy = b[1] - a[1];
  return { k, ok: k === answer, km: k === answer ? 0 : Math.max(10, Math.round(Math.hypot(dx, dy) / 10) * 10), angle: Math.atan2(dy, dx) };
}

/** The districts that can be guessed: [{k, name, state, words}]. */
export function guessable(w, rows) {
  const states = new Map(w.raw.states.map((s) => [s.code, s]));
  return w.raw.counties.map((c, k) => {
    const s = states.get(c.state), name = placeName(c.name);
    const words = [c.name, name, aliasOf(c.name, s.name), hindiAliasOf(c.name, s.name)].filter(Boolean).map(plainName);
    return { k, name, state: placeName(s.name), words: [...new Set(words)] };
  }).filter((d) => known(w.raw.counties[d.k]) && (w.raw.county.includes(d.k) || rows?.[d.k]?.cell != null));
}
/** Those a text may mean, the best first; spelling mistakes are forgiven when nothing matches as typed. */
export function findDistricts(list, text, n = 6) {
  const q = plainName(text);
  if (!q) return [];
  const rank = (d) => Math.min(...d.words.map((t) => (t === q ? 0 : t.startsWith(q) ? 1 : t.includes(` ${q}`) ? 2 : q.length > 2 && t.includes(q) ? 3 : 9)));
  const sorted = (l) => l.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).slice(0, n).map(([, d]) => d);
  const hits = list.map((d) => [rank(d), d]).filter(([r]) => r < 9);
  return sorted(hits.length ? hits : list.map((d) => [fuzzyDistance(q, d.words), d]).filter(([r]) => r >= 0));
}

// --- the clues ---------------------------------------------------------------------------------------------------------
/** Does a name give the district away? "Jaisalmer Fort" does for Jaisalmer, and so does a near spelling of it. */
export function tells(name, district, state = null) {
  const its = [district, aliasOf(district, state), placeName(district), hindiAliasOf(district, state)].filter(Boolean).flatMap((t) => plainName(t).split(" "))
    .filter((t) => t.length > 3 && !/^(north|south|east|west|central|district|nagar|city|purba|paschim|pashchim|dakshin|uttar)$/.test(t));
  const said = plainName(name);
  return its.some((t) => said.includes(t) || fuzzyDistance(t, [said]) >= 0);
}
const hiOr = (t) => pick(t, toHindi(t) || t);
const shares = (text) => text.split("; ").filter((t, i) => !i || !/<1%$/.test(t)).map(hiOr).join(", ");
const part = (x) => (x > 0 && x < 0.005 ? pick("under 1%", "1% से कम") : pct(x, 0));
const list = (rows, columns) => rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i]])));

/** What the district is known for: the names of up to three sights, parks or peaks in it that do not tell its name. files: {wonders, heritage, nature, mountains, towns}. */
export function sightsOf(files, k, name, state = null) {
  const { wonders, heritage, nature, mountains, towns } = files, here = (x) => x.district === k;
  const most = (l, key) => l.filter(here).sort((a, b) => (b[key] || 0) - (a[key] || 0));
  const all = [...(wonders?.wonders || []).filter(here), ...most(heritage ? list(heritage.sites, heritage.columns) : [], "sitelinks").slice(0, 12),
    ...most(nature ? list(nature.areas, nature.area_columns) : [], "area_km2").slice(0, 4), ...most(mountains?.peaks || [], "elev_m").slice(0, 2)];
  const named = (l) => { const seen = []; for (const s of l) { const t = placeOf(s.id, s.name), p = plainName(s.name); if (!tells(s.name, name, state) && !tells(t, name, state) && !seen.some((x) => x.p.includes(p) || p.includes(x.p))) seen.push({ p, t }); } return seen.slice(0, 3).map((x) => x.t); };
  const sights = named(all);
  return sights.length ? { sights, towns: [] } : { sights, towns: named(most(towns ? list(towns.towns, towns.columns) : [], "population").slice(0, 6)) };
}

/** The five clues, one for each miss, from the lie of the land to the first letter: [{title, text}]. rows: counties.json as objects. */
export function cluesFor(w, cells, rows, files, k) {
  const { owner, water, elev, county, counties, states } = w.raw, d = rows[k] || {}, state = states.find((s) => s.code === counties[k].state);
  let sea = false, abroad = false;
  const beside = new Set();
  for (const c of cells[k]) for (let e = 0; e < 6; e++) {
    const n = w.grid.neighbour(c, e);
    if (n < 0) continue;
    if (owner[n] === -2) abroad = true;
    else if (owner[n] === -1 && water[n] !== 3) sea = true;
    else if (county[n] >= 0 && county[n] !== k) beside.add(county[n]);
  }
  const where = sea && abroad ? pick("It lies by the sea and on the border with another country.", "यह समुद्र के किनारे और दूसरे देश की सीमा पर है।") : sea ? pick("It lies by the sea.", "यह समुद्र के किनारे है।")
    : abroad ? pick("It lies on the border with another country.", "यह दूसरे देश की सीमा पर है।") : pick("It touches neither the sea nor another country.", "यह न समुद्र को छूता है, न किसी दूसरे देश को।");
  const heights = cells[k].map((c) => elev[c]).filter((v) => v != null), high = heights.length ? heights.reduce((s, v) => s + v, 0) / heights.length : null;
  const round = high == null ? 0 : Math.max(10, Math.round(high / (high > 500 ? 100 : 10)) * (high > 500 ? 100 : 10));
  const near = beside.size ? ` ${beside.size === 1 ? pick("It borders one other district.", "इसकी सीमा एक और ज़िले से लगती है।") : pick(`It borders ${beside.size} other districts.`, `इसकी सीमा ${beside.size} और ज़िलों से लगती है।`)}` : "";
  const land = [d.land_km2 != null && pick(`About ${int(Math.round(d.land_km2 / 100) * 100)} km².`, `लगभग ${int(Math.round(d.land_km2 / 100) * 100)} वर्ग किमी।`),
    d.crop != null && d.forest != null && pick(`Fields cover ${part(d.crop)} of it, trees ${part(d.forest)}.`, `${part(d.crop)} पर खेत हैं, ${part(d.forest)} पर पेड़।`),
    d.top_crops && pick(`Main crops: ${shares(d.top_crops)}.`, `मुख्य फसलें: ${shares(d.top_crops)}।`)].filter(Boolean);
  const speak = (d.top_languages || "").split("; ").filter((t) => t && !tells(t.replace(/ \S+%$/, ""), counties[k].name, state.name)).join("; "); // not "Kinnauri" for Kinnaur
  const people = [d.population != null && pick(`${compact(d.population)} people lived here in 2011${d.urban != null ? `, ${pct(d.urban, 0)} of them in towns and cities` : ""}.`, `2011 में यहां ${compact(d.population)} लोग रहते थे${d.urban != null ? `, ${pct(d.urban, 0)} शहरों और क़स्बों में` : ""}।`),
    speak && pick(`At home they speak ${shares(speak)}.`, `मातृभाषाएं: ${shares(speak)}।`)].filter(Boolean);
  const { sights, towns } = sightsOf(files, k, counties[k].name, state.name), none = pick("This map has no data on it.", "इस नक्शे में इसका आंकड़ा नहीं है।");
  const name = placeName(counties[k].name), letter = [...name][0];
  return [
    { title: pick("Where it lies", "कहां है"), text: `${where}${round ? ` ${pick(`On average the land is about ${int(round)} m high.`, `ज़मीन की औसत ऊंचाई लगभग ${int(round)} मी है।`)}` : ""}${near}` },
    { title: pick("Its land", "इसकी ज़मीन"), text: land.join(" ") || none },
    { title: pick("Its people", "इसके लोग"), text: people.join(" ") || none },
    { title: pick("What is there", "वहां क्या है"), text: sights.length ? `${sights.join(" · ")}` : towns.length ? pick(`No well-known sight of this map. A town in it: ${towns[0]}.`, `इस नक्शे की कोई जानी-मानी जगह नहीं। इसका एक क़स्बा: ${towns[0]}।`) : pick("No sight of this map can be named without giving it away.", "इस नक्शे की कोई जगह ऐसी नहीं, जिसका नाम लेने से जवाब न खुल जाए।") },
    { title: pick("State and first letter", "राज्य और पहला अक्षर"), text: pick(`${state.name}, and the name begins with ${letter}.`, `${placeName(state.name)}, और नाम “${letter}” से शुरू होता है।`) },
  ];
}

/** The text to share: the day's number, the tries and the squares; no name, no arrow. */
export function shareText(guesses, day, url) {
  const won = guesses.some((g) => g.ok);
  return `${pick("Bharatvarsh mystery district", "भारतवर्ष का रहस्यमय ज़िला")} #${numberOf(day)} · ${won ? guesses.length : "X"}/${TRIES}\n${guesses.map((g) => heatOf(g).square).join("")}\n${url}`;
}

/** What is kept of a day, from the text in the browser's storage: {day, codes, gaveUp}; another day's or a broken one begins anew. */
export function readDay(text, day) {
  let d = null;
  try { d = JSON.parse(text || "null"); } catch { /* broken: begin again */ }
  return d?.day === day && Array.isArray(d.codes) ? { day, codes: d.codes.filter((c) => typeof c === "string").slice(0, TRIES), gaveUp: d.gaveUp === true } : { day, codes: [], gaveUp: false };
}
