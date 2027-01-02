// What a lens says of every district (or state) as rows: India's own figure or an average, the highest and the lowest places, and a CSV
// (issue 43). The legend and the table on the map show it (ui/lensTable.js). No DOM, so tests/test_lens_table_js.py runs it in Node.
import { count3, int } from "../format.js";
import { drawn, pick, placeName } from "../i18n/index.js";
import { DISTRICT_LENS, PROVISIONAL, approxOf, csvOf, yearOf } from "../ext/advisors/core/provenance.js";
import { indiaShare, lensInDistrict } from "../ui/facts.js";
import { lensScale } from "../world.js";

// Two columns can share a lens (the people of 2025 and their density): the one named as the lens is the figure it shows.
const COLUMN = new Map(Object.entries(DISTRICT_LENS).filter(([column, id]) => column === id || !(id in DISTRICT_LENS)).map(([column, id]) => [id, column]));
/** A lens that can be a table: not one that fills while the map is open (the weather), nor two in one. */
export const canTable = (lens) => Boolean(lens) && !lens.live && !lens.pair && !lens.legend && (Array.isArray(lens.values) || Boolean(lens.states));
export const isCategory = (lens) => lens.format === "category";

/**
 * The rows of a lens: [{k (district index; of a state its index in `states`), name, state (code), value, approx (why, or null), year, ends (may be named as highest or lowest)}].
 * districts: counties.json rows as objects; fields: its fields; cells(k): the hexes of district k; states: world.json's.
 * A lens with one figure for a state gives the states.
 */
export function lensRows(lens, { districts, fields, cells, states }) {
  if (lens.states) return states.map((s, k) => ({ k, name: s.name, state: s.abbr, value: lens.states[s.abbr] ?? null, approx: null, year: "", ends: true }));
  const key = COLUMN.get(lens.id), f = fields.find((x) => x.key === key);
  return districts.map((d, k) => {
    // Where the lens has a column, a district without a figure has none: the mean of its hexes would be its neighbours'.
    const got = key && !isCategory(lens) && d[key] == null ? null : lensInDistrict(lens, d, cells(k), key), row = { level: "districts", v: d };
    const approx = got == null ? null : got.own ? approxOf(f, row) : isCategory(lens) ? "most of the district's hexes" : "the mean of the district's hexes";
    // A figure taken over from the district it was carved from is not its own, and where little is sown a crop's share says little.
    const borrowed = Boolean(got) && f && /carved/.test(approxOf(f, row) || ""), bare = /^(crop_|main_crop)/.test(lens.id) && !(d.crops_area / 100 >= 0.1 * d.land_km2);
    const island = lens.id === "near_station" && ["AN", "LD"].includes(d.state); // no railway there: the nearest is over the sea
    return { k, name: d.name.replace(/ \(no district data\)$/, ""), state: d.state, value: got ? got.value : null, approx, year: f ? yearOf(f, row) : "", ...(isCrop(lens) ? { amount: hectares(lens, d) } : {}), ends: !borrowed && !bare && !island };
  });
}

// India's own figure in nation.json, where the lens's id is another name.
const NATION = { urban: "urban_share", sc: "sc_share", st: "st_share" };
// The others are an average, and of what. Left out where one would say nothing: counts within 100 km of a place, groundwater.
const HOMES = ["banking", "no_assets", "one_room", "rented", "internet_home", "health_insurance"];
const PEOPLE = ["hindu", "muslim", "christian", "sikh", "buddhist", "other_language", "age_under15", "age_over60"];
const PLAIN = ["women_school10", "women_internet", "vaccinated", "anaemia_women"];
const STATES = ["income_per_person", "women_paid", "life_expectancy"];
const sum = (list, of) => list.reduce((a, x) => a + of(x), 0);
function mean(rows, weight) {
  const l = rows.filter((r) => r.value != null && weight(r) > 0), n = sum(l, weight);
  return n ? sum(l, (r) => r.value * weight(r)) / n : null;
}

/** India's figure for a lens: {value, own: true} as published, {value, own: false, how} for an average made here, or null. nation: nation.json's;
 *  people: {state code: how many}; owner: the state of each hex (world.json). */
export function indiaOf(lens, rows, { nation, districts, people = {}, owner = [] }) {
  if (isCategory(lens) || lens.id === "landslides") return null; // an average of ranks would say nothing
  const made = (value, how) => (value == null ? null : { value, own: false, how });
  const own = nation?.[NATION[lens.id] || lens.id] ?? (lens.source === "nfhs6_districts" ? null : indiaShare(lens.id));
  if (own != null) return { value: own, own: true };
  const d = (r) => districts[r.k] || {}, all = districts.filter((x) => x.population != null);
  if (lens.id === "density") { const l = all.filter((x) => x.land_km2); return made(sum(l, (x) => x.population) / sum(l, (x) => x.land_km2), pick("all its counted people ÷ its land", "गिने गए सभी लोग ÷ ज़मीन")); }
  if (lens.id === "density_2025") { const l = districts.filter((x) => x.land_km2 && x.population_2025 != null); return made(sum(l, (x) => x.population_2025) / sum(l, (x) => x.land_km2), pick("all its estimated people ÷ its land", "अनुमानित सभी लोग ÷ ज़मीन")); }
  if (lens.id === "household_size") { const l = all.filter((x) => x.households); return made(sum(l, (x) => x.population) / sum(l, (x) => x.households), pick("all its people ÷ all its homes", "सभी लोग ÷ सभी घर")); }
  // The people of 2001 follow from those of 2011 and the growth between them.
  if (lens.id === "decadal_growth") { const l = all.filter((x) => x.decadal_growth != null); return made(sum(l, (x) => x.population) / sum(l, (x) => x.population / (1 + x.decadal_growth)) - 1, pick("all the districts together", "सभी ज़िले मिलाकर")); }
  if (lens.states) return STATES.includes(lens.id) ? made(mean(rows, (r) => people[r.state] || 0), pick("mean of the states, by their people", "राज्यों का औसत, लोगों के हिसाब से")) : null;
  if (lens.id === "night_lights") return made(mean(rows, (r) => d(r).land_km2 || 0), pick("mean of the districts, by their land", "ज़िलों का औसत, ज़मीन के हिसाब से"));
  if (HOMES.includes(lens.id)) return made(mean(rows, (r) => d(r).households || 0), pick("mean of the districts, by their homes", "ज़िलों का औसत, घरों के हिसाब से"));
  if (PEOPLE.includes(lens.id) || PLAIN.includes(lens.id)) return made(mean(rows, (r) => d(r).population || 0), pick("mean of the districts, by their people", "ज़िलों का औसत, लोगों के हिसाब से"));
  if (lens.id.startsWith("crop_")) return made(mean(rows, (r) => d(r).crops_area || 0), pick("mean of the districts, by their crop area", "ज़िलों का औसत, फ़सलों की ज़मीन के हिसाब से"));
  if (!["climate", "land"].includes(lens.group) && !lens.id.startsWith("near_")) return null;
  if (!Array.isArray(lens.values) || lens.states) return null;
  const v = lens.values.filter((x, i) => x != null && owner[i] >= 0);
  return made(v.length ? sum(v, (x) => x) / v.length : null, pick("mean of the map's hexes, all of one size", "नक्शे के बराबर आकार के षट्भुजों का औसत"));
}
/** Where a value stands on the lens's colours, 0 to 1. */
export const placeOn = (lens, v) => Math.max(0, Math.min(1, lensScale(lens)(v)));

// The lenses whose measure states.json has for whole states, too, of the same year: [lens id → field].
const STATE_FIELD = { literacy: "literacy", sex_ratio: "sex_ratio", urban: "urban_share", sc: "sc_share", st: "st_share", tap_water: "tap_water", latrine: "latrine", mpi_poor: "mpi_poor",
  stunting: "stunting", institutional_births: "institutional_births", clean_fuel: "clean_fuel", sanitation: "sanitation" };
/** The state or territory that stands highest on a lens of districts, {abbr, name, value}, or null where there is no figure for states. */
export function highestState(lens, states = []) {
  const key = !lens.states && STATE_FIELD[lens.id], list = key ? states.filter((s) => s[key] != null) : [];
  if (!list.length) return null;
  const top = list.reduce((m, s) => (s[key] > m[key] ? s : m));
  return { abbr: top.abbr, name: top.name, value: top[key] };
}

/** A lens of ranks: 1 is the top, so the smallest figure counts as the highest. */
const topOf = (lens) => (lens?.id === "landslides" ? -1 : 1);
/** The `n` highest and the `n` lowest places: {high, low}, each {rows, more}: where more than `n` share the same figure as it is shown, `rows` is
 *  the first of them and `more` how many others there are. say(value): the figure as text. null for a lens of kinds. */
export function endsOf(lens, rows, say, n = 3) {
  if (isCategory(lens)) return null;
  const up = rows.filter((r) => r.value != null && r.ends).sort((a, b) => topOf(lens) * (a.value - b.value));
  const cut = (list) => {
    const same = list.filter((r) => say(r.value) === say(list[0].value)).length;
    return same > n ? { rows: [list[0]], more: same - 1 } : { rows: list.slice(0, n), more: 0 };
  };
  return up.length < 2 * n ? null : { high: cut([...up].reverse()), low: cut(up) };
}

/** The rows in the order of a column ("name", "state", "value"), down: the other way round. Places without a figure are always last. */
export function sorted(rows, { key, down }, text, lang = "en") {
  const sign = down ? -1 : 1, by = new Intl.Collator(lang);
  if (key === "amount") return [...rows].sort((a, b) => (a.amount == null) - (b.amount == null) || sign * (a.amount - b.amount) || by.compare(text.name(a), text.name(b)));
  return [...rows].sort((a, b) => (key === "value"
    ? (a.value == null) - (b.value == null) || sign * (typeof text.value(a) === "string" ? by.compare(text.value(a), text.value(b)) : a.value - b.value) || by.compare(text.name(a), text.name(b))
    : sign * by.compare(text[key](a), text[key](b)) || by.compare(text.name(a), text.name(b))));
}
/** The place of each value among all, 1 the highest; equal values share it: Map(value → n). */
export function placesOf(rows, lens = null, key = "value") {
  const places = new Map();
  rows.map((r) => r[key]).filter((v) => v != null).sort((a, b) => topOf(lens) * (b - a)).forEach((v, i) => { if (!places.has(v)) places.set(v, i + 1); });
  return places;
}

// ---- the states of a lens of districts ----------------------------------------------------------------------------
const isCrop = (lens) => lens.id.startsWith("crop_");
export { isCrop };
/** Hectares of a crop in a district: its share of the reported crop area × that area. null where the statistics have no area of its own. */
export const hectares = (lens, d) => (isCrop(lens) && d?.[lens.id] != null && d.crops_area != null ? d[lens.id] * d.crops_area : null);
// A state's own published figure, in states.json, where its name is another.
const OWN = { urban: "urban_share", sc: "sc_share", st: "st_share", literacy: "literacy", sex_ratio: "sex_ratio", mpi_poor: "mpi_poor", tap_water: "tap_water", latrine: "latrine", sanitation: "sanitation", clean_fuel: "clean_fuel",
  stunting: "stunting", stunting_change: "stunting_change", institutional_births: "institutional_births", institutional_births_change: "institutional_births_change" };
const COUNTED = ["electricity", "phone", "two_wheeler"]; // of 2010's homes: the mean by homes is exact
/**
 * The states of a lens of districts: rows like lensRows' with {k: the index in `states`}, and for a crop `amount` (hectares), `share` (of India's hectares).
 * For a crop a state is ranked by the area grown. Else its value is its own published figure, or else the mean of its districts (approx says by what).
 * null where a state's figure would say nothing (a rank).
 */
export function stateRows(lens, rows, { districts, states, file = [] }) {
  if (lens.states || lens.id === "landslides") return null;
  const of = new Map(states.map((s) => [s.abbr, []]));
  for (const r of rows) of.get(r.state)?.push(r);
  const d = (r) => districts[r.k] || {}, total = isCrop(lens) ? sum(rows, (r) => hectares(lens, d(r)) || 0) : 0;
  const land = ["climate", "land", "hazards"].includes(lens.group) || lens.id.startsWith("near_") || lens.id === "night_lights";
  const homes = HOMES.includes(lens.id) || COUNTED.includes(lens.id);
  const ratio = (l, a, b) => { const m = l.filter((r) => a(d(r)) != null && b(d(r)) > 0), n = sum(m, (r) => b(d(r))); return n ? sum(m, (r) => a(d(r))) / n : null; };
  return states.map((s, k) => {
    const l = of.get(s.abbr), row = { k, name: s.name, state: s.abbr, value: null, approx: null, year: "", ends: true };
    if (isCrop(lens)) {
      const own = l.filter((r) => hectares(lens, d(r)) != null), all = sum(own, (r) => d(r).crops_area), ha = sum(own, (r) => hectares(lens, d(r)));
      return own.length ? { ...row, value: all ? ha / all : null, amount: ha, share: total ? ha / total : null } : { ...row, amount: null, share: null };
    }
    if (isCategory(lens)) {
      const n = new Map();
      for (const r of l) if (r.value != null) n.set(r.value, (n.get(r.value) || 0) + 1);
      const [top] = [...n].sort((a, b) => b[1] - a[1]);
      return top ? { ...row, value: top[0], approx: `in ${top[1]} of its ${l.length} districts` } : row;
    }
    const own = file[k]?.[OWN[lens.id]];
    if (own != null) return { ...row, value: own };
    if (lens.id === "density") return { ...row, value: ratio(l, (x) => x.population, (x) => (x.population == null ? 0 : x.land_km2)) };
    if (lens.id === "density_2025") return { ...row, value: ratio(l, (x) => x.population_2025, (x) => x.land_km2) };
    if (lens.id === "household_size") return { ...row, value: ratio(l, (x) => x.population, (x) => x.households) };
    if (lens.id === "decadal_growth") { const v = ratio(l, (x) => x.population, (x) => (x.decadal_growth == null ? 0 : x.population / (1 + x.decadal_growth))); return { ...row, value: v == null ? null : v - 1 }; }
    const [weight, how] = land ? [(r) => d(r).land_km2 || 0, "the mean of its districts, by their land"] : homes ? [(r) => d(r).households || 0, "the mean of its districts, by their homes"] : [(r) => d(r).population || 0, "the mean of its districts, by their people"];
    const value = mean(l, weight);
    return { ...row, value, approx: value == null || (homes && !HOMES.includes(lens.id)) ? null : how };
  });
}
/** The first five as one sentence to copy. say(value): the figure as text. null for a lens of kinds. */
export function topSentence(lens, rows, say, year = "") {
  if (isCategory(lens)) return null;
  const key = isCrop(lens) ? "amount" : "value", top = rows.filter((r) => r[key] != null).sort((a, b) => b[key] - a[key]).slice(0, 5), name = nameOfLens(lens);
  if (top.length < 5) return null;
  const list = top.map((r) => `${placeName(r.name)} (${isCrop(lens) ? areaText(r.amount) : say(r.value)})`), joined = pick(`${list.slice(0, 4).join(", ")} and ${list[4]}`, `${list.slice(0, 4).join(", ")} और ${list[4]}`);
  return isCrop(lens) ? pick(`States that grow ${name.toLowerCase()} on the most land: ${joined}. Area sown, all seasons added up, in the newest full year of each district, 2017–23 (DES district crop statistics).`,
    `सबसे ज़्यादा ज़मीन पर ${name} उगाने वाले राज्य: ${joined}। बोया गया क्षेत्र, सभी मौसम मिलाकर, हर ज़िले के सबसे नए पूरे साल में, 2017–23 (DES के ज़िला फ़सल आंकड़े)।`)
    : pick(`${name}${lens.unit ? ` (${lens.unit})` : ""}, the five highest states: ${joined}${year ? `, ${year}` : ""}.`, `${name}${lens.unit ? ` (${drawn(lens.unit)})` : ""}, सबसे ऊपर के पांच राज्य: ${joined}${year ? `, ${year}` : ""}।`);
}
export const areaText = (ha) => (ha == null ? "–" : `${count3(ha)} ${pick("hectares", "हेक्टेयर")}`);

const PERCENT = ["pct", "signed", "points"];
/** The table as CSV, its rows as they are shown: names in English; shares as per cent, as in the table, and from 0 to 1 beside it; a year column where the
 *  years differ and one that says which values are estimates. places: value → the rank in India (or among the states); within: value → the rank in the one state shown. */
export function lensCsv(lens, rows, { stateName, code, source, india, states = Boolean(lens.states), places = null, within = null }) {
  const cat = isCategory(lens), years = new Set(rows.filter((r) => r.value != null).map((r) => r.year).filter(Boolean)), many = years.size > 1, one = [...years][0] || "";
  const part = PERCENT.includes(lens.format), crop = isCrop(lens) && rows.some((r) => r.amount != null), rank = (m) => (r) => m.get(crop && states ? r.amount : r.value) ?? null;
  const cols = [...(within ? [["Rank in the state", rank(within)]] : []), ...(places && !cat ? [[states ? "Rank" : "Rank in India", rank(places)]] : []),
    ["Code", (r) => code(r)], [states ? "State or union territory" : "District", (r) => r.name], ...(states ? [] : [["State", (r) => stateName(r.state)]]),
    ...(crop ? [["Area grown, hectares", (r) => (r.amount == null ? null : Math.round(r.amount))]] : []), ...(crop && states ? [["Share of India's area of it, %", (r) => (r.share == null ? null : +(r.share * 100).toFixed(1))]] : []),
    ...(part ? [[`${lens.name}, %`, (r) => (r.value == null ? null : +(r.value * 100).toFixed(1))]] : []),
    [part ? `${lens.name}, share 0 to 1` : lens.name, (r) => (cat ? lens.categories[r.value]?.name ?? null : typeof r.value === "number" ? +r.value.toFixed(6) : r.value)], ...(many ? [["Year", (r) => (r.value == null ? null : r.year)]] : []), ...(rows.some((r) => r.approx) ? [["Estimate", (r) => r.approx]] : [])];
  return csvOf(cols.map(([h]) => h), rows.map((r) => cols.map(([, of]) => of(r))), [["Measure", lens.name], ["Unit", `${part ? "per cent, and the same as a share 0 to 1" : ""}${part && lens.unit ? ", " : ""}${lens.unit || ""}`], ...(many || !one ? [] : [["Year", one]]), ["Source", `${source}${PROVISIONAL(lens.source)}`],
    ...(crop ? [["Note", "The share is of the crop area each district reports; the area grown is that share of it. Newest full year of each district, 2017-18 to 2022-23. Area is not harvest."]] : []),
    ...(india ? [["India", india.value, india.own ? "as published" : `an average: ${india.how}`]] : [])]);
}
/** "734 of 736 districts". */
export const countText = (lens, rows, states = Boolean(lens.states)) => {
  const n = rows.filter((r) => r.value != null).length;
  return states ? pick(`${int(n)} of ${rows.length} states and territories`, `${rows.length} में से ${int(n)} राज्य और प्रदेश`) : pick(`${int(n)} of ${rows.length} districts`, `${rows.length} में से ${int(n)} ज़िले`);
};
export const nameOfLens = (lens) => drawn(lens.name);
