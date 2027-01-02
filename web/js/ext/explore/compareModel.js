// The comparison without its panel: which places a name finds, how long the bars are, and the table as CSV. No DOM, so
// tests/test_explore_js.py runs it in Node.
import { csvCell } from "../advisors/core/provenance.js";

export const MAX = 4;

// The same figure under the key each level gives it (ext/advisors/core/data.js): a district's and a state's stand in one row.
const SAME = { urban: "urban_share", sc: "sc_share", st: "st_share", gold: "gdp", food: "y_food", production: "y_production", science: "y_science", culture: "y_culture",
  forest: "land_forest", crop: "land_crop", grass: "land_grass", developed: "land_developed" };
export const rowKey = (key) => SAME[key] || key;

/**
 * Every figure that at least one of the places has, a row each: [{key, f (the field of the first place that has it), fields (each place's own
 * field, or null), values (null: this place has none)}]. list: [{level: {fields, value(row, key)}, row, more: {rowKey: value}}]: `more`
 * are figures worked out beside the level's own, by the row's key.
 */
export function rowsOf(list) {
  const rows = new Map();
  for (const f of list.flatMap((p) => p.level.fields)) if (f.group !== "Name" && !rows.has(rowKey(f.key))) rows.set(rowKey(f.key), f);
  return [...rows].map(([key, f]) => {
    const fields = list.map((p) => p.level.fields.find((x) => rowKey(x.key) === key) || null);
    const values = list.map((p, k) => { const v = fields[k] ? p.level.value(p.row, fields[k].key) : p.more?.[key]; return v === "" ? null : v ?? null; });
    return { key, f, fields, values };
  }).filter((r) => r.values.some((v) => v != null));
}

const mean = (rows, key, weight) => {
  const of = rows.filter((d) => d[key] != null && d[weight] > 0), sum = of.reduce((a, d) => a + d[weight], 0);
  return sum ? of.reduce((a, d) => a + d[key] * d[weight], 0) / sum : null;
};
/** What a state's own file lacks, added up from its districts' rows: {values by rowKey, years of the crops}. rows: [counties.json rows as objects]. */
export function stateFromDistricts(rows) {
  const out = {}, crops = rows.filter((d) => d.crops_area > 0);
  for (const k of ["rice", "wheat", "millets", "pulses", "oilseeds", "cotton", "sugarcane"]) out[`crop_${k}`] = mean(crops, `crop_${k}`, "crops_area");
  out.crops_area = crops.reduce((a, d) => a + d.crops_area, 0) || null;
  for (const k of ["other_religions", "religion_not_stated"]) out[k] = mean(rows, k, "population");
  const counted = rows.filter((d) => d.population > 0);
  if (counted.length && counted.every((d) => d.decadal_growth != null)) {
    out.decadal_growth = counted.reduce((a, d) => a + d.population, 0) / counted.reduce((a, d) => a + d.population / (1 + d.decadal_growth), 0) - 1;
  }
  const years = [...new Set(crops.map((d) => d.crops_year).filter(Boolean))].sort();
  return { values: out, cropYears: years.length > 1 ? `${years[0]} – ${years.at(-1)}` : years[0] || "" };
}

/** Is this figure its state's, standing in for a city or a district? The length of a bar would say nothing about the place. */
export const sharedOut = (field, row) => row.level !== "states" && field.source === "rbi_gsdp";

/** The length of each place's bar, 0..1, or null: a bar needs another to be compared with, and a figure of the place's own. */
export function bars(field, values, rows) {
  const ok = values.map((v, i) => field.format !== "text" && Number.isFinite(v) && !sharedOut(field, rows[i]));
  const max = Math.max(0, ...values.filter((_, i) => ok[i]).map(Math.abs));
  return values.map((v, i) => (ok[i] && max > 0 && ok.filter(Boolean).length > 1 ? Math.abs(v) / max : null));
}

/**
 * The places a typed text finds, best first. places: [{names: [normalised names], n (all of them in one text), kind, pop, rank}];
 * t: the normalised text; prefer: the kind of the other places ("s", "d" or "c"), which wins where a name is both a city's and a district's.
 */
export function findPlaces(places, t, prefer = null, max = 7) {
  if (!t) return [];
  const score = (p) => (p.names.includes(t) ? 0 : p.names.some((n) => n.startsWith(t)) ? 1 : p.n.includes(` ${t}`) ? 2 : 3);
  return places.filter((p) => p.n.includes(t)).map((p) => [score(p), p.kind === prefer ? 0 : 1, p])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].rank - b[2].rank || b[2].pop - a[2].pop).slice(0, max).map((x) => x[2]);
}

/** The links' refs ("c:27-501400000") that name a place, each once, at most four. */
export const known = (refs, has) => [...new Set(refs)].filter(has).slice(0, MAX);

/** The refs of a link that name one place a second time, each once: the panel says so instead of choosing another place. */
export const twice = (refs, has) => [...new Set(refs.filter((r, i) => refs.indexOf(r) !== i && has(r)))];

/** The other cities of the map within `km` of a city: their people are not in its figures. Nearest first. */
export const beside = (city, cities, km = 20) => cities.filter((c) => c !== city && !(city.towns || []).includes(c.name))
  .map((c) => [Math.hypot(c.x - city.x, c.y - city.y), c]).filter(([d]) => d <= km).sort((a, b) => a[0] - b[0]).map(([, c]) => c);

/** The district (index) that shares the longest border with district k, one of its own state first; -1: it touches none. owner: the district of each hex. */
export function neighbour(grid, owner, k, sameState = () => true) {
  const touch = new Map();
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== k) continue;
    for (let e = 0; e < 6; e++) { const j = grid.neighbour(i, e), o = j >= 0 ? owner[j] : -1; if (o >= 0 && o !== k) touch.set(o, (touch.get(o) || 0) + 1); }
  }
  const [best] = [...touch].sort((a, b) => sameState(b[0]) - sameState(a[0]) || b[1] - a[1]);
  return best ? best[0] : -1;
}

/** All districts (indexes) that share a border with district k, the longest border first. */
export function neighbours(grid, owner, k) {
  const touch = new Map();
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== k) continue;
    for (let e = 0; e < 6; e++) { const j = grid.neighbour(i, e), o = j >= 0 ? owner[j] : -1; if (o >= 0 && o !== k) touch.set(o, (touch.get(o) || 0) + 1); }
  }
  return [...touch].sort((a, b) => b[1] - a[1]).map(([o]) => o);
}

/** Is most of the table dashes: more than half of its rows lack a figure of one of the places. rows: [{values}]. */
export const mostlyEmpty = (rows) => rows.length > 0 && rows.filter((r) => r.values.some((v) => v == null)).length > rows.length / 2;

/** What the panel starts with: the open place (or null), beside those looked at last (newest first), of the same kind. refs → at most two. */
export function startFrom(open, recent) {
  const first = open || recent[0];
  if (!first) return [];
  return [first, ...recent.filter((r) => r !== first && r[0] === first[0])].slice(0, 2);
}

/** rows: [{group, label, unit, source, cells: [{value, year, why (it is an estimate), shared}]}]; places: their names. A row a figure. */
export function compareCsv(rows, places) {
  const head = ["Group", "Figure", "Unit", ...places.flatMap((p) => [p, `${p}: year`, `${p}: estimate`]), "Source"];
  const line = (r) => [r.group, r.label, r.unit, ...r.cells.flatMap((c) => (c.value == null ? [null, null, null] : [c.value, c.year, c.why])), r.source];
  return `\ufeff${[head, ...rows.map(line)].map((l) => l.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
