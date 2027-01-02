// What a lens says of every district (or state) as rows: India's own figure or an average, the highest and the lowest places, and a CSV
// (issue 43). The legend and the table on the map show it (ui/lensTable.js). No DOM, so tests/test_lens_table_js.py runs it in Node.
import { int } from "../format.js";
import { drawn, pick } from "../i18n/index.js";
import { DISTRICT_LENS, approxOf, csvOf, yearOf } from "../ext/advisors/core/provenance.js";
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
    return { k, name: d.name.replace(/ \(no district data\)$/, ""), state: d.state, value: got ? got.value : null, approx, year: f ? yearOf(f, row) : "", ends: !borrowed && !bare && !island };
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
  return [...rows].sort((a, b) => (key === "value"
    ? (a.value == null) - (b.value == null) || sign * (typeof text.value(a) === "string" ? by.compare(text.value(a), text.value(b)) : a.value - b.value) || by.compare(text.name(a), text.name(b))
    : sign * by.compare(text[key](a), text[key](b)) || by.compare(text.name(a), text.name(b))));
}
/** The place of each value among all, 1 the highest; equal values share it: Map(value → n). */
export function placesOf(rows, lens = null) {
  const places = new Map();
  rows.map((r) => r.value).filter((v) => v != null).sort((a, b) => topOf(lens) * (b - a)).forEach((v, i) => { if (!places.has(v)) places.set(v, i + 1); });
  return places;
}

/** The table as CSV: names in English, shares from 0 to 1, a year column where the years differ and one that says which values are estimates. */
export function lensCsv(lens, rows, { stateName, code, source, india }) {
  const cat = isCategory(lens), years = new Set(rows.filter((r) => r.value != null).map((r) => r.year).filter(Boolean)), many = years.size > 1, one = [...years][0] || "";
  const cols = [["Code", (r) => code(r)], [lens.states ? "State or union territory" : "District", (r) => r.name], ...(lens.states ? [] : [["State", (r) => stateName(r.state)]]),
    [lens.name, (r) => (cat ? lens.categories[r.value]?.name ?? null : r.value)], ...(many ? [["Year", (r) => (r.value == null ? null : r.year)]] : []), ...(rows.some((r) => r.approx) ? [["Estimate", (r) => r.approx]] : [])];
  const unit = ["pct", "signed", "points"].includes(lens.format) ? `share 0 to 1${lens.unit ? `, ${lens.unit}` : ""}` : lens.unit || "";
  return csvOf(cols.map(([h]) => h), rows.map((r) => cols.map(([, of]) => of(r))), [["Measure", lens.name], ["Unit", unit], ...(many || !one ? [] : [["Year", one]]), ["Source", source],
    ...(india ? [["India", india.value, india.own ? "as published" : `an average: ${india.how}`]] : [])]);
}
/** "734 of 736 districts". */
export const countText = (lens, rows) => {
  const n = rows.filter((r) => r.value != null).length;
  return lens.states ? pick(`${int(n)} of ${rows.length} states and territories`, `${rows.length} में से ${int(n)} राज्य और प्रदेश`) : pick(`${int(n)} of ${rows.length} districts`, `${rows.length} में से ${int(n)} ज़िले`);
};
export const nameOfLens = (lens) => drawn(lens.name);
