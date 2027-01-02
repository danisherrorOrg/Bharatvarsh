// The advisors' data model: three "levels" (states, cities, districts) of rows with typed fields, plus the links
// between rows and the hex map (row → highlight, cell → row). Built once from app.data (counties.json, the district
// file, is optional: the pipeline kept usaciv's file name).
//
//   level = {id, label, noun, rows: [row], fields: [field], field(key), value(row, key),
//            highlight(rows, opts) → app.state.highlight, rowAtCell(cell) → row | null, focus(row), byKey: Map}
//   row   = {key, name, sub, level, ref, v: {fieldKey: value}}
//   field = {key, label, format, unit, higher_is, source, description, lens?, group, derived?}
import { fin, ratio, setStates } from "./util.js";
import { frameBox } from "./frame.js";
import { DISTRICT_LENS } from "./provenance.js";
import { WORK, workFields } from "../../../newer.js";
import { CEA, FUELS, installedIn } from "./installed.js";
import { aliasOf } from "../../../app/aliases.js";
import { yieldCounts } from "../../../format.js";
import { grownOf } from "../../growth/model.js";

// District shares rolled up to states: Σ share × weight ÷ Σ weight. Census shares are weighted by the very count they
// are a share of (2011 households or people), so the state's figure is exact. The surveys' shares (NFHS-5, MPI) are
// weighted by 2011 households or people because the survey-year counts are not published by district: ≈.
const ROLLUP = [
  ...["hindu", "muslim", "christian", "sikh", "buddhist", "jain"].map((k) => [k, "population", false]),
  ...["electricity", "tap_water", "latrine", "banking", "tv", "phone", "computer", "two_wheeler", "car", "no_assets"].map((k) => [k, "households", false]),
  ["clean_fuel", "households", true], ["sanitation", "population", true],
  ["stunting", "population", true], ["stunting_change", "population", true], ["institutional_births", "population", true], ["institutional_births_change", "population", true],
];
// Columns states.json has from the census or the survey itself: no mean of the districts stands in for them.
const OWN = ["tap_water", "latrine", "stunting", "stunting_change", "institutional_births", "institutional_births_change", "clean_fuel", "sanitation"];
// What the four counts of workers are, in words: "Science" alone reads as scientists.
const WORKERS = Object.fromEntries(["food", "production", "science", "culture"].map((k) => [k, yieldCounts(k).replace(/^./, (c) => c.toUpperCase())]));
const LAND_KEYS = ["forest", "crop", "grass", "shrub", "wetland", "developed"];
export const LAND_LABEL = {
  forest: "Tree cover", crop: "Cropland", grass: "Grassland", shrub: "Scrub", wetland: "Wetland", developed: "Built-up",
};
export const LAND_COLOR = {
  forest: "#3f7a3a", crop: "#d2c457", grass: "#b9b06a", shrub: "#c9a874", wetland: "#4f9a86", developed: "#9a8f9e",
};
export { LAND_KEYS };

/** Weighted mean of a district column over rows (null when no row has both numbers). weight: a column key. */
export function weightedMean(rows, key, weight = "population") {
  let a = 0, w = 0;
  for (const r of rows) if (fin(r.v[key]) && fin(r.v[weight])) { a += r.v[key] * r.v[weight]; w += r.v[weight]; }
  return w > 0 ? a / w : null;
}

export function buildData(app) {
  const { cities = [], states = [], nation = {}, counties: districtFile, resources, sources = [] } = app.data;
  setStates(app.w.raw.states);
  const w = app.w;
  const grid = w.grid;
  const owner = w.raw.owner;
  const districtOf = w.raw.county || [];
  const n = grid.size;

  // --- cell indexes ---------------------------------------------------------------------------------------------
  const stateCells = new Map();
  const districtCells = new Map();
  for (let i = 0; i < n; i++) {
    const o = owner[i];
    if (!(o >= 0)) continue;
    if (!stateCells.has(o)) stateCells.set(o, []);
    stateCells.get(o).push(i);
    const c = districtOf[i];
    if (c >= 0) {
      if (!districtCells.has(c)) districtCells.set(c, []);
      districtCells.get(c).push(i);
    }
  }
  // cell → city: footprints, smaller cities first so a bigger one wins; then every city's own cell.
  const cellCity = new Map();
  for (let k = cities.length - 1; k >= 0; k--) for (const cell of cities[k].footprint || []) cellCity.set(cell, cities[k]);
  for (const c of cities) if (c.cell != null) cellCity.set(c.cell, c);

  const srcTitle = new Map(sources.map((s) => [s.id, s]));
  const nat = nation.nation || {};
  const vintage = nation.vintage || "Census of India 2011";
  const districtVintage = districtFile?.vintage || vintage;

  // --- fields ---------------------------------------------------------------------------------------------------
  const F = (key, label, format, o = {}) => ({ key, label, format, unit: o.unit || null, higher_is: o.higher_is || "neutral", source: o.source || "", description: o.description || "", lens: o.lens || null, group: o.group || "Economy", derived: !!o.derived });
  const PCA = "census2011_pca";
  const jobYields = (nation.yields || []).filter((y) => y.unit !== "inr");
  // Fields states and cities share. City GSDP and industry counts are estimates; the label says so (≈).
  const commonFields = (city) => [
    F("population", "People (2011)", "int", { unit: "people", source: PCA, group: "People", description: `Residents counted on 1 March 2011 (${vintage}).`, lens: "density" }),
    F("population_2026", city ? "People 2026 if growing as its state ≈" : "People 2026 ≈", "int", { unit: "people, projected", source: "population_projections", group: "People", description: city
      ? "≈ 2011 population × its state's projected growth to 2026 (NCP/MoHFW projections). There is no projection for the city itself, and many cities grow faster than their state."
      : "Projected population on 1 March 2026 (NCP/MoHFW Population Projections 2011–2036)." }),
    F("households", "Households", "int", { unit: "households", source: PCA, group: "People", description: `Households, 2011 (${vintage}).` }),
    F("literacy", "Literacy", "pct", { unit: "of people aged 7+", higher_is: "good", source: PCA, group: "Knowledge", description: "Literates among people aged 7 and over, 2011.", lens: "literacy" }),
    F("sex_ratio", "Sex ratio", "int", { unit: "females per 1,000 males", source: PCA, group: "People", description: "Females per 1,000 males, 2011.", lens: "sex_ratio" }),
    F("sc_share", "Scheduled Castes", "pct", { unit: "of people", source: PCA, group: "People", description: "Scheduled Castes share of people, 2011.", lens: "sc" }),
    F("st_share", "Scheduled Tribes", "pct", { unit: "of people", source: PCA, group: "People", description: "Scheduled Tribes share of people, 2011.", lens: "st" }),
    F("employed", "Main workers", "int", { unit: "main workers", source: PCA, description: "Main workers: worked six months or more in the year before the 2011 census, counted where they live." }),
    F("work_rate", "Main workers ÷ people", "pct", { unit: "of people", source: PCA, description: "Main workers ÷ all residents, children and the old included (2011).", derived: true }),
    F("gdp", city ? "GSDP ≈" : "GSDP", "money", { unit: "₹ per year", source: "rbi_gsdp", description: city
      ? "≈ The state's GSDP × the city's share of the state's people. No GDP is published for cities, so every city of a state has the same figure per person."
      : `Gross State Domestic Product, current prices, ${nat.gdp_year || "latest year"} (${nation.gdp_vintage || "RBI"}). Blank where RBI publishes none.` }),
    ...jobYields.map((y) => F(`y_${y.key}`, `${WORKERS[y.key] || `${y.label} workers`}${city && y.key !== "food" ? " ≈" : ""}`, "int", { unit: "main workers", source: y.key === "food" ? PCA : "census2011_b04", group: "Yields", description: y.description })),
  ];
  const stateOnlyFields = [
    F("growth", "Growth 2011–26 ≈", "signed", { unit: "projected population change", source: "population_projections", group: "People", description: `Projected population change ${(nat.growth_years || []).join("–")} (NCP/MoHFW projections, not a count).` }),
    F("urban_share", "Urban share", "pct", { unit: "of people", source: PCA, group: "People", description: "People living in towns, 2011.", lens: "urban" }),
    F("pc_nsdp", "Income per person", "money", { unit: "₹ per year, NSDP", higher_is: "good", source: "rbi_gsdp", group: "Prosperity", description: `Per capita Net State Domestic Product, current prices, ${nat.gdp_year || "latest year"} (RBI). An average of output, not what a typical person earns.` }),
    F("mpi_poor", "Multidimensionally poor", "pct", { unit: "of people", higher_is: "bad", source: "niti_mpi", group: "Prosperity", lens: "mpi_poor", description: "People whose home is deprived in at least a third of 12 weighted measures of health, schooling and living standards: NITI Aayog's own figure for the state, MPI Progress Review 2023, from the NFHS-5 survey of 2019–21. Not an income measure." }),
    ...workFields(F, app.lensById),
  ];

  // --- districts → states ---------------------------------------------------------------------------------------
  const dCols = districtFile?.columns || [];
  const dRows = (districtFile?.rows || []).map((r, i) => {
    const v = {};
    dCols.forEach((k, j) => (v[k] = r[j]));
    return { i, v };
  });
  const byState = new Map();
  for (const r of dRows) {
    if (!byState.has(r.v.state)) byState.set(r.v.state, []);
    byState.get(r.v.state).push(r);
  }
  const rollup = ROLLUP.filter(([k]) => dCols.includes(k));
  const rollupFields = rollup.map(([k, , approx]) => {
    const f = districtFile.fields.find((x) => x.key === k);
    return F(k, f.label + (approx && !OWN.includes(k) ? " ≈" : ""), f.format, {
      unit: f.unit, higher_is: f.higher_is, source: f.source, group: groupOf(k), lens: DISTRICT_LENS[k], derived: true,
      description: `${f.description} ${approx && !OWN.includes(k) ? "≈ " : ""}${OWN.includes(k) ? "The census's or survey's own figure for the state." : "Mean of the state's districts, weighted by their 2011 people or households."}`,
    });
  });
  const rolled = (abbr) => {
    const rows = byState.get(abbr) || [];
    const out = Object.fromEntries(rollup.map(([k, weight]) => [k, weightedMean(rows, k, weight)]));
    let land = 0, pop = 0;
    for (const r of rows) {
      if (!fin(r.v.population)) continue; // land the Census could not count people on has no density
      if (fin(r.v.land_km2)) { land += r.v.land_km2; pop += r.v.population; }
    }
    out.density = land > 0 ? pop / land : null;
    out.land_km2 = rows.reduce((a, r) => a + (r.v.land_km2 || 0), 0) || null;
    return out;
  };

  const commonValues = (o) => ({
    population: o.population ?? null,
    population_2026: o.population_2026 ?? null,
    households: o.households ?? null,
    literacy: o.literacy ?? null,
    sex_ratio: o.sex_ratio ?? null,
    sc_share: o.sc_share ?? null,
    st_share: o.st_share ?? null,
    employed: o.employed ?? null,
    work_rate: ratio(o.employed, o.population),
    gdp: o.gdp ?? null,
    ...Object.fromEntries(jobYields.map((y) => [`y_${y.key}`, o.yields?.[y.key] ?? null])),
  });

  // --- resources by place ---------------------------------------------------------------------------------------
  const items = resources?.items || [];
  const typeById = new Map((resources?.types || []).map((t) => [t.id, t]));
  const mwByCity = new Map();
  items.forEach((it) => {
    if (typeById.get(it.type)?.unit !== "MW" || !fin(it.value) || !it.cbsa) return;
    mwByCity.set(it.cbsa, (mwByCity.get(it.cbsa) || 0) + it.value);
  });

  const ceaValues = (abbr) => { const c = installedIn(abbr); return Object.fromEntries([["cea_total", c?.total ?? null], ...FUELS.map((f) => [`cea_${f.key}`, c?.parts[f.key] ?? null])]); };

  // --- states ---------------------------------------------------------------------------------------------------
  const stateRows = (Array.isArray(states) ? states : []).map((s, idx) => ({
    key: s.abbr, name: s.name, also: aliasOf(s.name), sub: s.abbr, level: "states", ref: idx, o: s,
    v: {
      name: s.name, abbr: s.abbr, type: s.type === "ut" ? "Union territory" : "State", ...commonValues(s),
      growth: s.growth ?? null, urban_share: s.urban_share ?? null, pc_nsdp: s.pc_nsdp ?? null, mpi_poor: s.mpi_poor ?? null, ...Object.fromEntries(WORK.map((k) => [k, s[k] ?? null])), ...rolled(s.abbr), ...Object.fromEntries(OWN.filter((k) => s[k] != null).map((k) => [k, s[k]])),
      ...Object.fromEntries(LAND_KEYS.map((k) => [`land_${k}`, s.land?.[k] ?? null])),
      energy_mw: s.energy ? s.energy.total : null,
      ...ceaValues(s.abbr),
    },
  }));
  const landFields = LAND_KEYS.map((k) => F(`land_${k}`, LAND_LABEL[k], "pct", { unit: "share of land", source: "worldcover", group: "Land", description: `Share of the land ${k === "forest" ? "under trees as seen by satellite: forest, and also plantations, orchards and gardens" : `in ${LAND_LABEL[k].toLowerCase()}`} (ESA WorldCover 2021, mean over the state's hexes).`, lens: k === "forest" ? "forest" : k === "crop" ? "farmland" : k === "developed" ? "developed" : null }));
  const energyField = F("energy_mw", "Mapped power", "mw", { unit: "MW of mapped sites", source: "wri_gppd", group: "Energy", description: "Capacity of the power sites mapped as resources (each type above its size threshold, as of 2019): not the total generating capacity." });
  // The installed capacity of all plants, beside the mapped sites (core/installed.js).
  const CEA_SAYS = "What the state can draw on: its own and private plants and its share of the central ones, wherever they stand (Central Electricity Authority). Jammu and Kashmir includes Ladakh.";
  const ceaFields = [["total", "Installed capacity"], ...FUELS.map((f) => [f.key, f.label])].map(([k, label]) =>
    F(`cea_${k}`, k === "total" ? label : `Capacity: ${label[0].toLowerCase()}${label.slice(1)}`, "int", { unit: "MW", source: CEA.id, group: "Energy", description: CEA_SAYS }));
  const states_ = makeLevel({
    id: "states", label: "States & UTs", noun: "state",
    rows: stateRows,
    fields: [F("name", "State/UT", "text", { group: "Name" }), F("type", "Type", "text", { group: "Name", description: "State or union territory." }), ...commonFields(false), ...stateOnlyFields,
      ...(districtFile ? [F("density", "Density", "float", { unit: "people / km²", source: PCA, group: "People", description: "2011 residents ÷ area, over the districts where the Census counted people.", lens: "density", derived: true })] : []),
      ...rollupFields,
      ...(districtFile ? [F("land_km2", "Area", "km2", { unit: "km²", source: "india_boundaries", group: "Land", description: "Sum of the districts' areas (geoBoundaries outlines).", derived: true })] : []),
      ...landFields, energyField, ...ceaFields],
    highlight: (rows) => ({ states: new Set(rows.map((r) => r.ref)) }),
    rowAtCell: (cell) => (owner[cell] >= 0 ? stateRows[owner[cell]] || null : null),
    focus: (row) => app.selectState(row.ref, { fly: true }),
    cellsOf: (row) => stateCells.get(row.ref) || [],
  });

  // --- cities ---------------------------------------------------------------------------------------------------
  const cityRows = cities.map((c) => ({
    key: c.id, name: c.name, also: `${aliasOf(c.name)} ${c.full || ""}`, sub: (c.states || []).join("–"), level: "cities", ref: c, o: c,
    v: {
      name: c.name, states: (c.states || []).join("–"), kind: c.kind === "ua" ? "Urban agglomeration" : "Town",
      ...commonValues(c), energy_mw: mwByCity.get(c.id) ?? 0,
    },
  }));
  const rowByCity = new Map(cityRows.map((r) => [r.ref, r]));
  const cities_ = makeLevel({
    id: "cities", label: "Cities", noun: "city",
    rows: cityRows,
    fields: [F("name", "City", "text", { group: "Name" }), F("states", "States", "text", { group: "Name" }), F("kind", "Type", "text", { group: "Name", description: "Urban agglomeration (a city with its joined-up outgrowths and towns) or a single town, as the Census of India 2011 draws them." }), ...commonFields(true), energyField],
    highlight: (rows, o = {}) => {
      const cells = new Set();
      for (const r of rows) for (const c of r.ref.footprint || [r.ref.cell]) cells.add(c);
      return { cells, cities: rows.length <= (o.ringMax ?? 30) ? new Set(rows.map((r) => r.key)) : undefined };
    },
    rowAtCell: (cell) => { const c = cellCity.get(cell); return c ? rowByCity.get(c) : null; },
    focus: (row) => app.selectCity(row.ref, { fly: true }),
    cellsOf: (row) => row.ref.footprint || [row.ref.cell],
  });

  // --- districts ------------------------------------------------------------------------------------------------
  let districts_ = null;
  if (districtFile) {
    const stateNames = new Map((states || []).map((s) => [s.abbr, s.name]));
    const cityName = new Map(cities.map((c) => [c.id, c.name]));
    // counties.json carries the religion's category id; tables and filters read better with its name.
    const religionName = new Map((app.lensById?.get("religion")?.categories || []).map((c) => [c.id, c.name]));
    const cropName = new Map((app.lensById?.get("main_crop")?.categories || []).map((c) => [c.id, c.name]));
    // counties.json rows follow world.json counties; map by code anyway in case they ever diverge.
    const worldIdx = new Map((w.raw.counties || []).map((c, k) => [c.code, k]));
    const rows = dRows.map(({ v, i }) => {
      const o = { ...v, city: v.city ? cityName.get(v.city) || null : null, religion_id: v.religion ?? null };
      if (o.religion != null) o.religion = religionName.get(o.religion) || o.religion;
      // the main language's name is the first of top_languages ("Hindi 93%; Urdu 5%; …")
      if (o.language != null) o.language = (o.top_languages || "").split("; ")[0].replace(/ (<1|\d+)%$/, "") || o.language;
      if (o.main_crop != null) o.main_crop = cropName.get(o.main_crop) || o.main_crop;
      return { key: v.code, name: v.name, also: aliasOf(v.name, stateNames.get(v.state)), sub: v.state, level: "districts", ref: worldIdx.get(v.code) ?? i, v: o };
    });
    const rowByWorld = new Map(rows.map((r) => [r.ref, r]));
    // Districts smaller than a hex own no cell: counties.json `cell` (the hex nearest the district's centre) stands in.
    const cellsOf = (r) => districtCells.get(r.ref) || (Number.isInteger(r.v.cell) ? [r.v.cell] : []);
    const skip = new Set(["code", "cell", "census_2011", "lgd", "people_match", "nfhs_match", "nfhs_district", "nfhs6_match", "mpi_match", "crops_match"]);
    const relabel = { population_2026: "People 2026 if growing as its state ≈", city: "City", crop: "Cropland", gold: "GSDP ≈", ...WORKERS };
    const fields = districtFile.fields.filter((f) => !skip.has(f.key)).map((f) => F(f.key, relabel[f.key] || f.label, f.format, {
      unit: f.unit, higher_is: f.higher_is, source: f.source, lens: DISTRICT_LENS[f.key] || f.lens || null, group: f.group || groupOf(f.key),
      description: f.key === "city" ? "The city that holds most of the district's people, or whose tiles reach it, if it is on the map." : f.description,
    }));
    districts_ = makeLevel({
      id: "districts", label: "Districts", noun: "district",
      rows, fields,
      highlight: (list) => {
        const cells = new Set();
        for (const r of list) for (const c of cellsOf(r)) cells.add(c);
        return { cells };
      },
      rowAtCell: (cell) => (districtOf[cell] >= 0 ? rowByWorld.get(districtOf[cell]) || null : null),
      focus: (row) => {
        const cells = cellsOf(row);
        // The card of the district opens beside the table; the map goes to the district itself.
        app.selectState(row.v.state, { fly: !cells.length, district: row.ref });
        if (!cells.length) return;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const c of cells) {
          const x = grid.cx(c), y = grid.cy(c);
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        }
        const R = grid.R * 6;
        frameBox(app, { x0: x0 - R, y0: y0 - R, x1: x1 + R, y1: y1 + R }, { pad: 24, maxScale: 2.4 });
      },
      cellsOf,
    });
  }

  return {
    app, nation, nat, vintage, districtVintage,
    // Caveats every district chart needs, for the views' "Read with care" lists.
    districtNotes: districts_ ? [
      `${rowsWhere(districts_, (r) => r.v.method === "estimate")} of the ${districts_.rows.length} districts were made or changed after 2011: their people were counted (≈ for ${rowsWhere(districts_, (r) => r.v.people_match === "estimate")}), their other census figures are apportioned from the 2011 districts (≈).`,
      `The number of people is an estimate in ${districts_.rows.filter((r) => r.v.people_match === "estimate").map((r) => r.name).join(", ")}: a sub-district there was divided.`,
      `${rowsWhere(districts_, (r) => r.v.population == null)} districts (Gilgit-Baltistan and PoK) have no figures: the Census of India could not count there.`,
    ] : [],
    levels: { states: states_, cities: cities_, districts: districts_ },
    stateCells, districtCells, cellCity, rowByCity,
    items, typeById,
    source: (id) => srcTitle.get(id) || (id === CEA.id ? CEA : null),
  };
}

const rowsWhere = (level, f) => level.rows.filter(f).length;

function groupOf(k) {
  if (["name", "state", "city", "method"].includes(k)) return "Name";
  if (["population", "population_2026", "households", "density", "sex_ratio", "urban", "sc", "st", "decadal_growth"].includes(k)) return "People";
  if (k === "literacy") return "Knowledge";
  if (["hindu", "muslim", "christian", "sikh", "buddhist", "jain", "other_religions", "religion_not_stated", "religion"].includes(k)) return "Religion";
  if (["electricity", "tap_water", "latrine", "banking", "tv", "phone", "computer", "two_wheeler", "car", "no_assets", "clean_fuel", "sanitation"].includes(k)) return "Homes";
  if (["stunting", "stunting_change", "institutional_births", "institutional_births_change"].includes(k)) return "Health";
  if (k === "mpi_poor") return "Prosperity";
  if (k === "flood_severity") return "Hazards";
  if (k.startsWith("near_")) return "Distance";
  if (["language", "language_share", "other_language", "top_languages", "mother_tongue"].includes(k)) return "Language";
  if (k === "main_crop" || k === "top_crops" || k.startsWith("crop_") || k === "crops_area" || k === "crops_year") return "Farming";
  if (["employed", "food", "production", "science", "culture", "gold"].includes(k)) return "Economy";
  if (["forest", "crop", "grass", "developed", "land_km2"].includes(k)) return "Land";
  return "Other";
}

function makeLevel(def) {
  const fieldByKey = new Map(def.fields.map((f) => [f.key, f]));
  const byKey = new Map(def.rows.map((r) => [r.key, r]));
  return {
    ...def,
    byKey,
    field: (k) => fieldByKey.get(k) || null,
    value: (row, k) => row.v[k] ?? null,
    numericFields: () => def.fields.filter((f) => f.format !== "text"),
    /** Add fields after the fact (optional files that load on demand); a key already present is skipped. */
    addFields(list) {
      for (const f of list) {
        if (fieldByKey.has(f.key)) continue;
        def.fields.push(f);
        fieldByKey.set(f.key, f);
      }
    },
  };
}

// --- fields from files that load on demand ------------------------------------------------------------------------
// extendData(data, names) loads the named files (districts, citizens) through app.loadData and adds their
// columns to the levels once per data model. Missing files (null) add nothing. Returns the loaded files by name.
const F4 = (key, label, format, o = {}) => ({ key, label, format, unit: o.unit || null, higher_is: o.higher_is || "neutral", source: o.source || "", description: o.description || "", lens: o.lens || null, group: o.group || "Other", derived: !!o.derived });

export async function extendData(data, names) {
  const app = data.app;
  const files = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await app.loadData(n).catch(() => null)])));
  data.extended ??= new Set();
  for (const n of names) {
    if (data.extended.has(n) || !files[n]) continue;
    data.extended.add(n);
    try {
      if (n === "districts") extendDistricts(data, files[n]);
      if (n === "citizens") extendCitizens(data, files[n]);
      if (n === "city_growth") extendGrowth(data, files[n]);
    } catch (err) {
      console.error(`advisors: could not add the ${n} columns`, err);
    }
  }
  return files;
}

// How each city grew between two censuses: under the districts' key, so that Compare puts both in one row.
function extendGrowth(data, file) {
  const { cities } = data.levels;
  cities.addFields([F4("decadal_growth", "Growth 2001–11", "signed", { unit: "change in people", source: "city_growth", group: "People",
    description: "People counted in the city in 2011 against 2001. Each census counted the city within its borders of that year, so a big change can also be new borders. Blank where the two counts are of different areas." })]);
  for (const r of cities.rows) r.v.decadal_growth = grownOf(file, r.ref);
}

function extendDistricts(data, d) {
  const { cities, districts } = data.levels;
  const cat = new Map((d.catalog || []).map((c) => [c.id, c]));
  const vint = d.vintage || "Census of India 2011, table B-04";
  const src = "census2011_b04";
  cities.addFields([
    F4("city_type", "City type", "text", { source: src, group: "Districts", description: `The city's badge: named after its strongest district, by its speciality when one is at least 3× India's urban share of main workers (${vint}). Blank: no district passes (a diversified economy).` }),
    F4("districts", "Industry districts", "text", { source: src, group: "Districts", description: `Industry districts the city qualifies for, strongest first. ${d.rule?.text || ""}` }),
    F4("n_districts", "Industry districts (n)", "int", { source: src, group: "Districts", description: "How many districts pass the rule (up to 5)." }),
    F4("b04_workers", "Main workers (B-04)", "int", { unit: "main workers, where they live", source: src, group: "Districts", description: `The city's main workers (Census 2011 PCA), split by industry like the urban workers of its 2011 district(s) (${vint}).` }),
    F4("top_industry", "Most specialised industry", "text", { source: src, group: "Districts", description: "The B-04 industry group with the highest location quotient and at least 1,000 main workers (farm groups left out)." }),
    F4("top_lq", "Its location quotient", "lq", { unit: "× India's urban share", source: src, group: "Districts", description: "Location quotient of the most specialised industry group: its share of the city's main workers ÷ its share of urban India's." }),
  ]);
  for (const r of cities.rows) {
    const c = d.cities?.[r.key];
    const top = c?.top?.[0];
    Object.assign(r.v, {
      city_type: c?.badge?.label ?? null,
      districts: c ? (c.districts || []).map((x) => cat.get(x.id)?.name || x.id).join(", ") || null : null,
      n_districts: c ? (c.districts || []).length : null,
      b04_workers: c?.emp ?? null,
      top_industry: top ? d.industries?.[top.group]?.title || top.group : null,
      top_lq: top?.lq ?? null,
    });
  }
  if (districts && d.counties) {
    districts.addFields([
      F4("districts", "Industry districts", "text", { source: src, group: "Districts", description: `Industry districts the district qualifies for, strongest first (${vint}). ${d.rule?.county_note || ""}` }),
      F4("b04_workers", "Main workers (B-04)", "int", { unit: "main workers, where they live", source: src, group: "Districts", description: `Rural and urban main workers (${vint}), carried onto today's districts.` }),
    ]);
    for (const r of districts.rows) {
      const c = d.counties[r.key];
      r.v.districts = c ? (c.districts || []).map((x) => cat.get(x[0])?.name || x[0]).join(", ") || null : null;
      r.v.b04_workers = c?.emp ?? null;
    }
  }
}

// Citizens: a few telling shares of each Census row (the City View draws the whole mix as person icons).
const CZ = [
  // "share of workers": the counts of the same workers are columns of their own (y_production, y_science …)
  ["workforce", "maker", "Industry, share of workers"], ["workforce", "trader", "Trade, share of workers"], ["workforce", "office", "IT & finance, share of workers"],
  ["workforce", "official", "Government, share of workers"], ["workforce", "teacher", "Education & health, share of workers"], ["workforce", "farmer", "Farming, share of workers"],
  ["age", "child", "Children (under 15)"], ["age", "young", "Young adults (15–29)"], ["age", "elder", "60 and older"],
  ["education", "no_schooling", "Cannot read and write (25+)"], // graduates: cz_degree below
];
function extendCitizens(data, cz) {
  const { cities } = data.levels;
  const vint = cz.vintage || "Census of India 2011";
  const src = { workforce: "census2011_b04", age: "census2011_cities", education: "census2011_cities" };
  const label = new Map(Object.entries(cz.groups || {}).flatMap(([row, list]) => list.map((g) => [`${row}.${g.key}`, g.label])));
  const rowDesc = cz.rows || {};
  const grp = { workforce: "Citizens: work", age: "Citizens: age", education: "Citizens: education" };
  cities.addFields([
    ...CZ.map(([row, key, lbl]) => F4(`cz_${key}`, lbl, "pct", {
      unit: `share of ${(rowDesc[row] || row).toLowerCase()}`, source: src[row], group: grp[row],
      description: `${label.get(`${row}.${key}`) || lbl}: share of ${(rowDesc[row] || row).toLowerCase()} (${vint}). Blank where the Census has no table for the city.`,
    })),
    F4("cz_median_age", "Median age (city table)", "years", { unit: "years", source: "census2011_cities", group: grp.age, description: `Median age, interpolated within five-year groups of Census 2011 C-14 City (towns of 1 lakh or more).` }),
    F4("cz_degree", "Graduates (25+)", "pct", { unit: "of people 25+", source: "census2011_cities", group: grp.education, description: `People 25 and over who are graduates or more (Census 2011 C-08 City).` }),
    F4("cz_specialist", "Most over-represented citizen", "text", { source: "census2011_cities", group: "Citizens", description: `The category most over-represented against urban India's share (at least 1.5×). ${cz.rule?.text || ""}` }),
  ]);
  for (const r of cities.rows) {
    const c = cz.cities?.[r.key];
    for (const [row, key] of CZ) r.v[`cz_${key}`] = c?.[row]?.shares?.[key] ?? null;
    r.v.cz_median_age = c?.age?.median ?? null;
    r.v.cz_degree = c?.education?.graduates ?? null;
    const sp = (c?.specialists || []).find((s) => s.ratio >= 1);
    r.v.cz_specialist = sp ? `${label.get(`${sp.row}.${sp.key}`) || sp.key} ×${sp.ratio.toFixed(1)}` : null;
  }
}

/** The highlight for a set of rows of one level, with defaults (gold outline, other land dimmed when asked). */
export function rowsHighlight(level, rows, opts = {}) {
  if (!level || !rows || !rows.length) return null;
  const one = rows.length === 1 ? rows[0] : null;
  const label = opts.label ?? (one ? (one.level === "states" ? one.name : `${one.full || one.name}${one.sub ? `, ${one.sub}` : ""}`) : "");
  return { ...level.highlight(rows, opts), dimOthers: !!opts.dim, color: opts.color, label };
}
