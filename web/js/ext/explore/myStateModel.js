// A state's place on every measure, without the panel (myState.js). No DOM, so tests/test_my_state_js.py runs it in Node.
import { stateFromDistricts } from "./compareModel.js";

export const GROUPS = ["People", "Economy", "Prosperity", "Knowledge", "Homes", "Health", "Farming", "Land", "Energy", "Religion"];
// Left out: the power plants drawn on the map are only the big ones, so a rank by them would mislead. The installed capacity is there.
const SKIP = ["energy_mw"];
// Of the districts' columns, what states.json lacks, added up by compareModel.js as Compare does.
const FROM_DISTRICTS = ["decadal_growth", "crops_area", "crop_rice", "crop_wheat", "crop_millets", "crop_pulses", "crop_oilseeds", "crop_cotton", "crop_sugarcane"];

/**
 * Every measure of the states with all its places. levels: the advisors' (ext/advisors/core/data.js).
 * → {rows: the states, all: [{key, f (the field), group, list: [{row, value, n, tied}] from the highest down, none: [row] (no figure), mean}], years: Map(code → crop years)}
 * n: 1 + how many states have more, so that equal figures share a place; tied: how many others have the same one.
 * mean: of the states' own figures, each counted once. It is not India's figure, in which a big state counts for more.
 */
export function standings({ states, districts }) {
  const extra = new Map(states.rows.map((s) => [s.key, stateFromDistricts((districts?.rows || []).filter((d) => d.v.state === s.key).map((d) => d.v))]));
  const fields = [
    ...states.fields.filter((f) => f.format !== "text" && f.group !== "Name" && !SKIP.includes(f.key)),
    ...FROM_DISTRICTS.map((k) => districts?.field(k)).filter(Boolean).map((f) => ({ ...f, group: f.key === "decadal_growth" ? "People" : f.group, added: true, lens: null })),
  ].map((f) => (f.group === "Yields" ? { ...f, group: "Economy" } : f));
  const place = (f) => GROUPS.indexOf(f.group) + 1 || GROUPS.length + 1;
  const all = fields.map((f) => {
    const of = states.rows.map((row) => ({ row, value: (f.added ? extra.get(row.key)?.values[f.key] : row.v[f.key]) ?? null }));
    const list = of.filter((x) => Number.isFinite(x.value)).sort((a, b) => b.value - a.value || a.row.name.localeCompare(b.row.name));
    for (const x of list) {
      x.n = 1 + list.filter((y) => y.value > x.value).length;
      x.tied = list.filter((y) => y.value === x.value).length - 1;
    }
    return { key: f.key, f, group: f.group, list, none: of.filter((x) => !Number.isFinite(x.value)).map((x) => x.row), mean: list.reduce((a, x) => a + x.value, 0) / list.length };
  }).filter((m) => m.list.length > 1).sort((a, b) => place(a.f) - place(b.f)); // stable: the fields keep their order in a group
  return { rows: states.rows, all, years: new Map([...extra].map(([k, x]) => [k, x.cropYears])) };
}

/** Where a state stands on a measure: {row, value, n, tied}, or null when it has no figure. */
export const standing = (m, abbr) => m.list.find((x) => x.row.key === abbr) || null;
/** Has it the lowest figure, alone or with others? */
export const isLast = (m, x) => x.value === m.list.at(-1).value;
/** The states with the highest (or lowest) figure of a measure. */
export const ends = (m, low = false) => m.list.filter((x) => x.value === (low ? m.list.at(-1) : m.list[0]).value);

/** The measures in order: "topic", "high" (where the state stands highest first) or "low". Measures without its figure come last. */
export function ordered(all, abbr, by) {
  if (by === "topic") return all;
  // How many states stand above it, or below it: the last of 34 and the last of 36 are both last.
  const key = (m) => { const x = standing(m, abbr); return !x ? Infinity : by === "high" ? x.n + x.tied / 100 : m.list.length - x.n - x.tied + x.tied / 100; };
  return [...all].sort((a, b) => key(a) - key(b) || 0);
}

/** The measures in which a state is alone at the top, and alone at the bottom, for the sentence above the table: religion and caste are in the table
 *  but are no headline, as on the districts' cards (app/standoutModel.js). */
export const extremes = (all, abbr) => {
  const mine = all.filter((m) => m.group !== "Religion" && !["sc_share", "st_share"].includes(m.key)).map((m) => [m, standing(m, abbr)]).filter(([, x]) => x && !x.tied);
  return { first: mine.filter(([, x]) => x.n === 1).map(([m]) => m), last: mine.filter(([m, x]) => isLast(m, x)).map(([m]) => m) };
};
