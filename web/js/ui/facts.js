// The figures of a district or a state as rows of {key, label, value, year, approx, source}, for its panel and for the
// one-page brief. A district's come from counties.json, a state's from states.json. No DOM.
import { int, money, pct, points } from "../format.js";
import { pick } from "../i18n/index.js";
import { rankWords } from "../app/rankWords.js";
import { km } from "../nearest.js";
import { WORK_ROWS } from "../newer.js";
import { approxOf, yearOf } from "../ext/advisors/core/provenance.js";

import { AS_ON, CEA, FUELS, INDIA, installedIn } from "../ext/advisors/core/installed.js";

const n0 = (v) => (v == null ? "–" : int(v));
const names = (s) => (s ? s.replaceAll("; ", ", ") : null);
// [group, [[column, label, format], …]]
// One figure for the people of today, not two: the official projections' (population_2026). The gridded estimate for 2025 (GHS-POP) is made another
// way and often lies above it, so that a place would seem to shrink in a year. The projections are also what the states' cards show, so that one stays;
// the 2025 estimate is in its lens, the Explorer and the CSV, with a note (newer.js NOT_TOGETHER).
const DISTRICT = [
  ["People", [["population", "People", n0], ["population_2026", "People, if it grew as its state", n0], ["density", "People per km², by the map's area", n0], ["urban", "Urban share", pct],
    ["sex_ratio", "Females per 1,000 males", n0], ["literacy", "Literacy (age 7+)", pct], ["sc", "Scheduled Castes", pct], ["st", "Scheduled Tribes", pct], ["top_languages", "Languages (census groups)", names], ["mother_tongue", "Biggest single mother tongue", names]]],
  ["Homes and health", [["mpi_poor", "Multidimensionally poor", pct], ["tap_water", "Tap water", pct], ["sanitation", "Improved toilet, not shared", pct], ["latrine", "Latrine at home", pct],
    ["electricity", "Electricity", pct], ["clean_fuel", "Clean cooking fuel", pct], ["two_wheeler", "Two-wheeler", pct], ["phone", "Phone", pct], ["stunting", "Children too short for their age (stunting)", pct], ["stunting_change", "Stunting since 2019–21", points], ["institutional_births", "Births in hospital", pct], ["institutional_births_change", "Births in hospital since 2019–21", points]]],
  ["Work and farming", [["employed", "Main workers", n0], ["food", "Farm workers", n0], ["top_crops", "Biggest crops", names]]],
  ["How far to the nearest", [["near_hospital", "Hospital", km], ["near_station", "Railway station", km], ["near_airport", "Airport", km], ["near_port", "Seaport", km]]], // straight lines, on average
];
const STATE = [
  ["People", [["population", "People", n0, "2011"], ["population_2026", "People 2026 (projected)", n0, "2026", "projection"], ["urban_share", "Urban share", pct, "2011"], ["sex_ratio", "Females per 1,000 males", n0, "2011"],
    ["literacy", "Literacy (age 7+)", pct, "2011"], ["sc_share", "Scheduled Castes", pct, "2011"], ["st_share", "Scheduled Tribes", pct, "2011"]]],
  ["Homes and health", [["mpi_poor", "Multidimensionally poor", pct, "2019–21"], ["tap_water", "Tap water", pct, "2010"], ["sanitation", "Improved toilet, not shared", pct, "2019–21"], ["latrine", "Latrine at home", pct, "2010"],
    ["clean_fuel", "Clean cooking fuel", pct, "2019–21"], ["stunting", "Children too short for their age (stunting)", pct, "health"], ["stunting_change", "Stunting since 2019–21", points, "health"],
    ["institutional_births", "Births in hospital", pct, "health"], ["institutional_births_change", "Births in hospital since 2019–21", points, "health"]]],
  ["Work and income", [["employed", "Main workers", n0, "2011"], ...WORK_ROWS.map(([key, label, year]) => [key, label, pct, year]), ["gdp", "GSDP", money, "gdp"], ["pc_nsdp", "Income per person (NSDP)", money, "gdp"]]],
];
const STATE_SOURCE = { population_2026: "population_projections", mpi_poor: "niti_mpi", tap_water: "census2011_hl", latrine: "census2011_hl", gdp: "rbi_gsdp", pc_nsdp: "rbi_gsdp",
  sanitation: "nfhs5_districts", clean_fuel: "nfhs5_districts", ...Object.fromEntries(WORK_ROWS.map(([key]) => [key, "plfs_2025"])) };
// The health figures are NFHS-6's where nfhs6.json has loaded (survey6.js), else NFHS-5's.
const healthSource = (s) => (s.health_year ? "nfhs6_districts" : "nfhs5_districts");

// India's own figures where nation.json has none, in whole per cents as published. The survey (NFHS-5, 2019–21):
// https://pib.gov.in/PressReleasePage.aspx?PRID=1823047 ; the census of houses (2011):
// https://www.domain-b.com/economy/infrastructure/hsg/20120313_houselisting.html
const INDIA_SAYS = { stunting: 0.36, institutional_births: 0.89, clean_fuel: 0.59, sanitation: 0.7, electricity: 0.67, phone: 0.63, two_wheeler: 0.21 };
/** One of them as a fraction, or null (app/standoutModel.js). */
export const indiaShare = (key) => INDIA_SAYS[key] ?? null;
const indiaSays = (key) => (INDIA_SAYS[key] == null ? null : pct(INDIA_SAYS[key], 0));
// The same columns of a state, when states.json has none: the mean of its districts, by their households (≈).
const BY_HOMES = ["electricity", "phone", "two_wheeler"];
const homesMean = (rows, key) => {
  let a = 0, n = 0;
  for (const r of rows || []) if (r[key] != null && r.households != null) { a += r[key] * r.households; n += r.households; }
  return n ? `≈ ${pct(a / n)}` : null;
};
const densityOf = (rows) => {
  const l = (rows || []).filter((r) => r.population != null && r.land_km2 != null), km = l.reduce((a, r) => a + r.land_km2, 0);
  return km ? int(l.reduce((a, r) => a + r.population, 0) / km) : null;
};

// A district's column under its name in states.json and nation.json. The counts have no share to compare: only a rank.
const SAME = { urban: "urban_share", sc: "sc_share", st: "st_share" };
const COUNTS = ["population", "employed", "food"];
/** The rows of a state's districts, for the rank in districtFacts (abbr null: of all districts). counties: counties.json. */
export function peersOf(counties, abbr) {
  const at = counties?.columns?.indexOf("state");
  return at >= 0 ? counties.rows.filter((r) => abbr == null || r[at] === abbr).map((r) => Object.fromEntries(counties.columns.map((c, j) => [c, r[j]]))) : [];
}
/** Where a value stands among the state's districts that have one: {n, of (1 = highest), words (app/rankWords.js)}, or null. better: the field's higher_is. */
export function rankIn(peers, key, v, better = null) {
  const all = (peers || []).map((p) => p[key]).filter((x) => typeof x === "number");
  return typeof v !== "number" || all.length < 2 ? null : { n: 1 + all.filter((x) => x > v).length, of: all.length, words: rankWords(v, all, { better, change: key.endsWith("_change") }) };
}

/** A district (a counties.json row object) → [{group, rows}]; null values are left out. `beside` ({state: its states.json row,
 *  india: nation.json's nation, peers: peersOf(), all: every district}) adds the state's and India's figure and the rank, each null when there is none. */
export function districtFacts(d, fields, beside = null) {
  const by = new Map((fields || []).map((f) => [f.key, f])), row = { level: "districts", v: d };
  return DISTRICT.map(([group, list]) => ({ group, rows: list.filter(([k]) => d[k] != null && by.has(k)).filter(([k]) => k !== "mother_tongue" || !d.top_languages?.startsWith(d.mother_tongue.replace(/ (<1|\d+)%$/, "") + " "))
    .map(([key, label, fmt]) => {
      const f = by.get(key);
      const other = (o) => { const v = COUNTS.includes(key) || key === "population_2026" ? null : o?.[SAME[key] || key]; return typeof v === "number" ? fmt(v) : null; };
      return { key, label, value: fmt(d[key]), state: other(beside?.state) ?? (key === "density" ? densityOf(beside?.peers) : BY_HOMES.includes(key) ? homesMean(beside?.peers, key) : null),
        india: other(beside?.india) ?? (beside?.india ? (key === "density" ? densityOf(beside.all) : indiaSays(key)) : null), rank: key === "population_2026" ? null : rankIn(beside?.peers, key, d[key], f.higher_is), year: yearOf(f, row), approx: key === "population_2026" ? "the official projection is for the state: this is the district's count of 2011 with its state's growth" : approxOf(f, row), source: f.source, from: key === "density" ? "census_by_area" : null, about: f.description };
    }) })).filter((g) => g.rows.length);
}

export function stateFacts(s, india = null) {
  return STATE.map(([group, list]) => ({ group, rows: list.filter(([k]) => s[k] != null).map(([key, label, fmt, year, approx]) => ({
    key, label, value: fmt(s[key]), india: key === "population" || key === "population_2026" || key === "employed" || key === "gdp" || !india ? null : india[key] == null ? indiaSays(key) : fmt(india[key]),
    year: year === "gdp" ? s.gdp_year : year === "health" ? s.health_year || "2019–21" : year, approx: approx || null, source: year === "health" ? healthSource(s) : STATE_SOURCE[key] || "census2011_pca" })) })).concat({ group: "Power stations it can draw on", rows: powerRows(s.abbr, india) }).filter((g) => g.rows.length);
}

// The CEA's installed capacity: the whole, then the fuels that the state has, the biggest first.
function powerRows(abbr, india) {
  const c = installedIn(abbr), mw = (v) => `${int(v)} MW`;
  if (!c) return [];
  const row = (key, label, v, all) => ({ key, label, value: mw(v), india: india ? mw(all) : null, year: AS_ON, approx: null, source: CEA.id });
  return [row("cea_total", c.withLadakh ? "All fuels, with Ladakh" : "All fuels", c.total, INDIA.total), ...FUELS.filter((f) => c.parts[f.key]).sort((a, b) => c.parts[b.key] - c.parts[a.key]).map((f) => row(`cea_${f.key}`, f.label, c.parts[f.key], INDIA.parts[f.key]))];
}

/** How the two figures on toilets differ, where a card has both. What the survey counts is in the footnote of its district sheets:
 *  https://www.dhsprogram.com/pubs/pdf/OF43/RJ_Ajmer.pdf */
export const toiletNote = (rows) => (["sanitation", "latrine"].every((k) => rows.some((r) => r.key === k))
  ? `<p class="muted">${pick("Toilets, asked in two ways. 2019–21: people in a home with an improved toilet that no other home shares. 2010: homes with any latrine. So the two do not show the change.",
    "शौचालय, दो तरह से पूछे गए। 2019–21: उन घरों के लोग जिनमें बेहतर शौचालय है और किसी दूसरे घर के साथ साझा नहीं। 2010: वे घर जिनमें कोई भी शौचालय है। इसलिए दोनों से बदलाव का पता नहीं चलता।")}</p>` : "");

/** Why a projection stands out, or "". The report projected the smallest union territories by carrying on the growth of 1981–2011, not by births,
 *  deaths and moves (chapter 2 and table 8: 344 + 243 thousand in 2011, 836 + 705 in 2026): https://nhm.gov.in/New_Updates_2018/Report_Population_Projection_2019.pdf */
export const projectionNote = (abbr) => (abbr === "DH" ? pick("The projection for 2026 is the official report's own. For this small territory it only carries on the fast growth of 1981–2011, so read it with care.",
  "2026 का अनुमान सरकारी रिपोर्ट का ही है। इस छोटे प्रदेश के लिए उसमें बस 1981–2011 की तेज़ वृद्धि को आगे बढ़ाया गया है, इसलिए इसे सावधानी से पढ़ें।") : "");

/** The two states whose people are counted on other borders than the map's outlines (pipeline/build/states.py, PEOPLE_2011), or "". */
export const borderNote = (abbr) => (abbr === "TS" || abbr === "AP" ? pick("The number of people is the official one for today's borders: Telangana 3,50,03,674, Andhra Pradesh 4,95,77,103. The map still draws in Telangana the mandals that went to Andhra Pradesh in 2014, with 1,90,304 people, so the districts, shares and workers count them in Telangana.",
  "लोगों की संख्या आज की सीमाओं की सरकारी संख्या है: तेलंगाना 3,50,03,674, आंध्र प्रदेश 4,95,77,103। 2014 में आंध्र प्रदेश को मिले मंडल (1,90,304 लोग) नक्शे में अब भी तेलंगाना में हैं, इसलिए ज़िलों, हिस्सों और कामगारों के आंकड़े उन्हें तेलंगाना में गिनते हैं।") : "");

/** The value of a lens in a district: its own figure when the lens draws a district column, else the mean of its hexes
 *  (for a category, the commonest). → {value, own, hexes} or null */
export function lensInDistrict(lens, row, cells, column) {
  if (!lens) return null;
  if (lens.states && row) return lens.states[row.state] == null ? null : { value: lens.states[row.state], own: false, hexes: 0 }; // one figure for the whole state
  if (column && row && row[column] != null && lens.format !== "category") return { value: row[column], own: true, hexes: 0 };
  const vals = cells.map((c) => lens.values[c]).filter((v) => v != null);
  if (!vals.length) return null;
  if (lens.format !== "category") return { value: vals.reduce((a, b) => a + b, 0) / vals.length, own: false, hexes: vals.length };
  const n = new Map();
  for (const v of vals) n.set(v, (n.get(v) || 0) + 1);
  return { value: [...n].sort((a, b) => b[1] - a[1])[0][0], own: false, hexes: vals.length };
}
