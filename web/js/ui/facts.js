// The figures of a district or a state as rows of {key, label, value, year, approx, source}, for its panel and for the
// one-page brief. A district's come from counties.json, a state's from states.json. No DOM.
import { int, money, pct } from "../format.js";
import { approxOf, yearOf } from "../ext/advisors/core/provenance.js";

const n0 = (v) => (v == null ? "–" : int(v));
const names = (s) => (s ? s.replaceAll("; ", ", ") : null);
// [group, [[column, label, format], …]]
const DISTRICT = [
  ["People", [["population", "People", n0], ["population_2026", "People 2026 (projected)", n0], ["density", "People per km²", n0], ["urban", "Urban share", pct],
    ["sex_ratio", "Females per 1,000 males", n0], ["literacy", "Literacy (age 7+)", pct], ["sc", "Scheduled Castes", pct], ["st", "Scheduled Tribes", pct], ["top_languages", "Languages (census groups)", names], ["mother_tongue", "Biggest single mother tongue", names]]],
  ["Homes and health", [["mpi_poor", "Multidimensionally poor", pct], ["tap_water", "Tap water", pct], ["latrine", "Latrine at home", pct], ["sanitation", "Improved sanitation", pct],
    ["electricity", "Electricity", pct], ["clean_fuel", "Clean cooking fuel", pct], ["two_wheeler", "Two-wheeler", pct], ["phone", "Phone", pct], ["stunting", "Children too short for their age (stunting)", pct], ["institutional_births", "Births in hospital", pct]]],
  ["Work and farming", [["employed", "Main workers", n0], ["food", "Farm workers", n0], ["top_crops", "Biggest crops", names]]],
];
const STATE = [
  ["People", [["population", "People", n0, "2011"], ["population_2026", "People 2026 (projected)", n0, "2026", "projection"], ["urban_share", "Urban share", pct, "2011"], ["sex_ratio", "Females per 1,000 males", n0, "2011"],
    ["literacy", "Literacy (age 7+)", pct, "2011"], ["sc_share", "Scheduled Castes", pct, "2011"], ["st_share", "Scheduled Tribes", pct, "2011"]]],
  ["Homes and health", [["mpi_poor", "Multidimensionally poor", pct, "2019–21"], ["tap_water", "Tap water", pct, "2010"], ["latrine", "Latrine at home", pct, "2010"]]],
  ["Work and income", [["employed", "Main workers", n0, "2011"], ["gdp", "GSDP", money, "gdp"], ["pc_nsdp", "Income per person (NSDP)", money, "gdp"]]],
];
const STATE_SOURCE = { population_2026: "population_projections", mpi_poor: "niti_mpi", tap_water: "census2011_hl", latrine: "census2011_hl", gdp: "rbi_gsdp", pc_nsdp: "rbi_gsdp" };

// A district's column under its name in states.json and nation.json. The counts have no share to compare: only a rank.
const SAME = { urban: "urban_share", sc: "sc_share", st: "st_share" };
const COUNTS = ["population", "employed", "food"];
/** The rows of a state's districts, for the rank in districtFacts. counties: counties.json. */
export function peersOf(counties, abbr) {
  const at = counties?.columns?.indexOf("state");
  return at >= 0 ? counties.rows.filter((r) => r[at] === abbr).map((r) => Object.fromEntries(counties.columns.map((c, j) => [c, r[j]]))) : [];
}
/** Where a value stands among the state's districts that have one: {n, of} (1 = highest), or null. */
export function rankIn(peers, key, v) {
  const all = (peers || []).map((p) => p[key]).filter((x) => typeof x === "number");
  return typeof v !== "number" || all.length < 2 ? null : { n: 1 + all.filter((x) => x > v).length, of: all.length };
}

/** A district (a counties.json row object) → [{group, rows}]; null values are left out. `beside` ({state: its states.json row,
 *  india: nation.json's nation, peers: peersOf()}) adds the state's and India's figure and the rank, each null when there is none. */
export function districtFacts(d, fields, beside = null) {
  const by = new Map((fields || []).map((f) => [f.key, f])), row = { level: "districts", v: d };
  return DISTRICT.map(([group, list]) => ({ group, rows: list.filter(([k]) => d[k] != null && by.has(k)).filter(([k]) => k !== "mother_tongue" || !d.top_languages?.startsWith(d.mother_tongue.replace(/ (<1|\d+)%$/, "") + " "))
    .map(([key, label, fmt]) => {
      const f = by.get(key);
      const other = (o) => { const v = COUNTS.includes(key) || key === "population_2026" ? null : o?.[SAME[key] || key]; return typeof v === "number" ? fmt(v) : null; };
      return { key, label, value: fmt(d[key]), state: other(beside?.state), india: other(beside?.india), rank: key === "population_2026" ? null : rankIn(beside?.peers, key, d[key]), year: yearOf(f, row), approx: key === "population_2026" ? "a projection of its state, shared out" : approxOf(f, row), source: f.source, about: f.description };
    }) })).filter((g) => g.rows.length);
}

export function stateFacts(s, india = null) {
  return STATE.map(([group, list]) => ({ group, rows: list.filter(([k]) => s[k] != null).map(([key, label, fmt, year, approx]) => ({
    key, label, value: fmt(s[key]), india: key === "population" || key === "population_2026" || key === "employed" || key === "gdp" || india?.[key] == null ? null : fmt(india[key]),
    year: year === "gdp" ? s.gdp_year : year, approx: approx || null, source: STATE_SOURCE[key] || "census2011_pca" })) })).filter((g) => g.rows.length);
}

/** The value of a lens in a district: its own figure when the lens draws a district column, else the mean of its hexes
 *  (for a category, the commonest). → {value, own, hexes} or null */
export function lensInDistrict(lens, row, cells, column) {
  if (!lens) return null;
  if (column && row && row[column] != null && lens.format !== "category") return { value: row[column], own: true, hexes: 0 };
  const vals = cells.map((c) => lens.values[c]).filter((v) => v != null);
  if (!vals.length) return null;
  if (lens.format !== "category") return { value: vals.reduce((a, b) => a + b, 0) / vals.length, own: false, hexes: vals.length };
  const n = new Map();
  for (const v of vals) n.set(v, (n.get(v) || 0) + 1);
  return { value: [...n].sort((a, b) => b[1] - a[1])[0][0], own: false, hexes: vals.length };
}
