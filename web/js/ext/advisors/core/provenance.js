// Where a number is from: the year it describes, whether it is an estimate and why, and a table as CSV with both.
// Used by the Explorer, Compare and the briefs. No DOM, so Node can test it.

import { CLIMATE_YEARS } from "../../../climateColumns.js";
import { MORE_COLUMNS, MORE_YEARS } from "../../../moreLenses.js";
import { NEWER_COLUMNS, NEWER_YEARS, NOT_TOGETHER } from "../../../newer.js";

// counties.json column → the lenses.json lens that maps it (pipeline/build/lenses.py: most lenses share their column's key).
export const DISTRICT_LENS = {
  density: "density", decadal_growth: "decadal_growth", urban: "urban", sex_ratio: "sex_ratio", sc: "sc", st: "st",
  literacy: "literacy", religion: "religion", hindu: "hindu", muslim: "muslim", christian: "christian", sikh: "sikh",
  buddhist: "buddhist", stunting: "stunting", stunting_change: "stunting_change", institutional_births_change: "institutional_births_change", institutional_births: "institutional_births", clean_fuel: "clean_fuel",
  sanitation: "sanitation", electricity: "electricity", tap_water: "tap_water", latrine: "latrine", banking: "banking",
  phone: "phone", two_wheeler: "two_wheeler", no_assets: "no_assets", mpi_poor: "mpi_poor", flood_severity: "floods", landslide_rank: "landslides",
  forest: "forest", crop: "farmland", developed: "developed", language: "language", other_language: "other_language", main_crop: "main_crop", crop_rice: "crop_rice",
  crop_wheat: "crop_wheat", crop_millets: "crop_millets", crop_pulses: "crop_pulses", crop_oilseeds: "crop_oilseeds",
  near_hospital: "near_hospital", near_station: "near_station", near_airport: "near_airport", near_port: "near_port",
  crop_cotton: "crop_cotton", crop_sugarcane: "crop_sugarcane", ...MORE_COLUMNS, ...NEWER_COLUMNS,
};

const YEAR = {
  census2011_pca: "2011", census2011_b04: "2011", census2011_c01: "2011", census2011_c16: "2011", census2011_cities: "2011",
  census2011_hl: "2010", census2011_a02: "2001–11", city_growth: "2001–11", nfhs5_districts: "2019–21", nfhs6_districts: "2023–24", niti_mpi: "2019–21", worldcover: "2021",
  india_boundaries: "2021", wri_gppd: "2019", flood_severity: "1967–2023", cea_installed: "2026", ...MORE_YEARS, ...NEWER_YEARS,
  wikidata_all_stations: "2027", flight_airports: "2026", osm_transport: "2026", osm_hospitals: "2026",
};

/** The newest health survey's results are provisional, and every note and CSV says so. */
export const PROVISIONAL = (source) => (/^nfhs6/.test(source || "") ? " (provisional)" : "");

/** The year(s) a field describes, "" when it has none (names). `row` gives the year of figures that differ by district. */
export function yearOf(field, row = null, gdpYear = null) {
  if (!field || field.group === "Name") return "";
  if (CLIMATE_YEARS[field.key]) return CLIMATE_YEARS[field.key];
  if (field.source === "des_apy") return row ? row.v.crops_year || "" : "2017–23";
  if (field.source === "rbi_gsdp") return row?.o?.gdp_year || gdpYear || "";
  if (field.source === "population_projections") return field.key === "growth" ? "2011–26" : "2026";
  return YEAR[field.source] || "";
}

/** " (2023-24)" when this row's figure is of another year than the column's, else "". */
export function otherYear(field, row, gdpYear) {
  const y = field?.source === "rbi_gsdp" && gdpYear && row?.v?.[field.key] != null ? yearOf(field, row, gdpYear) : "";
  return y && y !== gdpYear ? ` (${y})` : "";
}

const PARENT = "the figure of the district it was carved from";
/** Why this value is an estimate or not the place's own figure, or null. */
export function approxOf(field, row) {
  if (!field || row?.v?.[field.key] == null || field.group === "Name") return null;
  if (row.level === "districts") {
    const v = row.v, s = field.source || "";
    if (s.startsWith("nfhs5_") && v.nfhs_match === "parent") return PARENT;
    if (s.startsWith("nfhs6_") && v.nfhs6_match === "parent") return PARENT;
    if (s === "niti_mpi" && v.mpi_match === "parent") return PARENT;
    if (s === "des_apy" && v.crops_match === "parent") return PARENT;
    if (field.key === "population" || field.key === "density") return v.people_match === "estimate" ? "a sub-district of 2011 was divided: the count is an estimate" : null;
    if (s.startsWith("census2011") && v.method === "estimate") return "apportioned from the 2011 districts, whose borders were others";
    if (s === "rbi_gsdp") return "its share, by people, of the state's GSDP";
  }
  return / ≈$/.test(field.label) ? "an estimate or projection" : null;
}

export { cell as csvCell };
const cell = (v) => {
  let s = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = `'${s}`; // a spreadsheet must not run a name as a formula
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

/** A CSV of plain rows (arrays) under short headings. notes: rows that explain the columns, below the table and an empty line, where
 *  a spreadsheet's filter and sort do not reach. */
export const csvOf = (heads, rows, notes = []) => `\ufeff${[heads, ...rows, ...(notes.length ? [[], ...notes] : [])].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;

/**
 * Rows of a level as CSV: code, name, state; then for each field its value, its year where the years differ, and a column that
 * says which values are estimates and why (left out when none is). The unit, year and source of each column stand below the table.
 * opts: {gdpYear, stateName(code), sourceTitle(id)}
 */
export function toCsv(level, rows, keys, { gdpYear = null, stateName = (s) => s, sourceTitle = (s) => s } = {}) {
  const about = [];
  const cols = [
    { head: "Code", of: (r) => r.key },
    { head: level.id === "states" ? "State or union territory" : level.id === "cities" ? "City" : "District", of: (r) => r.name },
  ];
  if (level.id !== "states") cols.push({ head: "State", of: (r) => String(r.sub || "").split("–").map(stateName).join(", ") });
  if (level.id === "districts") cols.push({ head: "LGD district code", of: (r) => r.v.lgd }, { head: "Census 2011 district code(s)", of: (r) => r.v.census_2011 });
  for (const k of keys) {
    const f = level.field(k);
    if (!f || ["name", "state", "states"].includes(k)) continue;
    const unit = f.format === "pct" || f.format === "signed" ? `share 0 to 1${f.unit ? `, ${f.unit}` : ""}` : f.unit;
    const years = new Set(rows.map((r) => yearOf(f, r, gdpYear)).filter(Boolean));
    const one = years.size <= 1 ? [...years][0] : null;
    cols.push({ head: f.label, of: (r) => level.value(r, k) });
    about.push([f.label, unit || "", one || (years.size ? "see the year column" : ""), f.source ? `${sourceTitle(f.source)}${PROVISIONAL(f.source)}` : ""]);
    // No year where there is no figure: it would read as a year without data.
    if (!one && years.size) cols.push({ head: `${f.label}: year`, of: (r) => (level.value(r, k) == null ? null : yearOf(f, r, gdpYear)) });
    if (rows.some((r) => approxOf(f, r))) cols.push({ head: `${f.label}: estimate`, of: (r) => approxOf(f, r) });
  }
  return csvOf(cols.map((c) => c.head), rows.map((r) => cols.map((c) => c.of(r))), about.length ? [["Column", "Unit", "Year", "Source"], ...about, ...(keys.some((k) => NOT_TOGETHER.keys.includes(k)) ? [["Note", NOT_TOGETHER.text()]] : [])] : []);
}
