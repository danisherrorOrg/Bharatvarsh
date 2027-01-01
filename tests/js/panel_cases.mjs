// The district card, "near this place", CSV and "cite this" over the built web/data. Prints JSON for tests/test_panels_js.py.
import { readFileSync } from "node:fs";
import { entriesFrom } from "../../web/js/app/searchIndex.js";
import { GROUPS, inDistrict, kmText, mapsUrl, nearby } from "../../web/js/app/around.js";
import { citation } from "../../web/js/app/cite.js";
import { districtFacts, lensInDistrict, peersOf, projectionNote, rankIn, stateFacts } from "../../web/js/ui/facts.js";
import { approxOf, otherYear, toCsv, yearOf } from "../../web/js/ext/advisors/core/provenance.js";
import { setStates, statesMatching } from "../../web/js/ext/advisors/core/util.js";
import { readFilter, writeFilter } from "../../web/js/ext/advisors/views/energy.js";
import { FUELS, INDIA, installedIn } from "../../web/js/ext/advisors/core/installed.js";
import { toHindi, addNames, addPatterns, addTexts } from "../../web/js/i18n/index.js";
import { LENS_TEXTS_HI } from "../../web/js/i18n/lenses.hi.js";
import { NEWER_HI } from "../../web/js/i18n/newer.hi.js";
import { NEAREST_HI } from "../../web/js/i18n/nearest.hi.js";
import { MORE_LENSES_HI } from "../../web/js/i18n/moreLenses.hi.js";
import { SURVEY6_HI } from "../../web/js/i18n/survey6.hi.js";
import { ADVISORS_HI, ADVISORS_PATTERNS_HI } from "../../web/js/i18n/advisors.hi.js";
import { CITYVIEW_HI, CITYVIEW_PATTERNS_HI } from "../../web/js/i18n/cityview.hi.js";
import { NOTES_HI, SOURCES_HI } from "../../web/js/i18n/notes.hi.js";
import { TOWNS_HI, SITES_HI } from "../../web/js/i18n/places.hi.js";

for (const texts of [LENS_TEXTS_HI, SURVEY6_HI, MORE_LENSES_HI, NEAREST_HI, NEWER_HI, NOTES_HI, SOURCES_HI, ADVISORS_HI, CITYVIEW_HI, TOWNS_HI, SITES_HI]) addTexts(texts);
for (const list of [ADVISORS_PATTERNS_HI, CITYVIEW_PATTERNS_HI]) addPatterns(list);
const NAMES_ONLY = /^(Natural Earth|GeoNames|OurAirports|HydroLAKES|India Flood Inventory|USGS|Geo\w+ cities)[^,]*$/; // names that Hindi keeps in Latin letters
// The columns the Explorer leaves out or describes itself (ext/advisors/core/data.js), and the name.
const NOT_SHOWN = new Set(["name", "city", "code", "cell", "census_2011", "lgd", "people_match", "nfhs_match", "nfhs_district", "mpi_match", "crops_match"]);
const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const world = load("world"), counties = load("counties"), states = load("states"), nation = load("nation"), lenses = load("lenses").lenses;
const names = new Map(world.states.map((s) => [s.abbr, s.name]));
const all = entriesFrom(load("search"), { stateName: (a) => names.get(a) || a, resourceType: () => null, districtName: (k) => world.counties[k]?.name || "" });
const row = (name) => Object.fromEntries(counties.columns.map((c, i) => [c, counties.rows.find((r) => r[counties.columns.indexOf("name")] === name)[i]]));
const taj = all.find((e) => e.name === "Taj Mahal");
const near = nearby(all, taj.x, taj.y, { self: taj.id });
const agra = inDistrict(all, "Agra", "Uttar Pradesh");
const flat = (g) => Object.fromEntries(g.flatMap((x) => x.rows.map((r) => [r.key, [r.value, r.year, !!r.approx, r.india ?? null]])));
const kinds = new Set(all.map((e) => e.kind));

const f = (key) => counties.fields.find((x) => x.key === key);
const level = { id: "districts", field: f, value: (r, k) => r.v[k] };
const rows = ["Jaipur", "Palghar"].map((n) => { const v = row(n); return { key: v.code, name: n, sub: v.state, level: "districts", v }; });
const csv = toCsv(level, [...rows, { ...rows[0], name: '=SUM(A1), "x"' }], ["literacy", "main_crop", "top_crops"], { stateName: (a) => names.get(a), sourceTitle: (s) => s });


const cities = load("cities"), namesHi = load("names_hi");
addNames([...world.counties.map((c, i) => [c.name, namesHi.districts[i]]), ...cities.map((c) => [c.name, namesHi.cities[c.id]])]);
// Texts of the data with no Hindi, each named by where it is. The names from names_hi.json are added as main.js does; a city card lists 12 towns.
const missing = (what, texts) => [...new Set(texts)].filter((t) => t && /[A-Za-z]{3}/.test(t) && !toHindi(t)).map((t) => `${what}: ${t}`);
const cityTypes = load("districts"), citizens = load("citizens");
setStates(world.states);
const resources = load("resources"), infra = load("infrastructure");
const noHindi = [
  ...load("sources").flatMap((s) => missing(`source ${s.id}`, [s.title, s.description, s.publisher, s.vintage].filter((t) => !NAMES_ONLY.test(t)))),
  ...missing("district column", counties.fields.filter((x) => !NOT_SHOWN.has(x.key)).map((x) => x.description)),
  ...missing("industry district", cityTypes.catalog.flatMap((c) => [c.name, c.description, c.caveat])), ...missing("industry", Object.values(cityTypes.industries).map((i) => i.title)),
  ...missing("city type", Object.values(cityTypes.cities).flatMap((c) => (c.badge ? [c.badge.label, `${c.badge.text}.`] : []))), ...missing("rule", [cityTypes.rule.text]),
  ...missing("citizens", Object.values(citizens.groups).flat().map((g) => g.label)),
  ...missing("resource type", resources.types.map((t) => t.description)),
  ...missing("resource", resources.items.map((r) => r.name)),
  ...cities.flatMap((c) => missing(`town of ${c.name}`, (c.towns?.length > 1 ? c.towns : []).slice(0, 12))),
  ...missing("port", infra.ports.map((p) => p.name)), ...missing("airport's city", infra.airports.map((a) => a.city)),
];

const beside = districtFacts(row("Vidisha"), counties.fields, { state: states.find((s) => s.abbr === "MP"), india: nation.nation, peers: peersOf(counties, "MP") }).flatMap((g) => g.rows);
const T = ["wind", "solar"], S = ["RJ"], back = readFilter("solar|500|RJ", T, S), bad = readFilter("xyz|-4|ZZ", T, S);
const site = (name, weight) => ({ name, weight, kind: "monument", district: "D", state: "S", x: 1 });
const all736 = districtFacts(row("Vidisha"), counties.fields, { state: states.find((s) => s.abbr === "MP"), india: nation.nation, peers: peersOf(counties, "MP"), all: peersOf(counties, null) }).flatMap((g) => g.rows);
const blank = toCsv({ id: "states", field: () => ({ label: "Main crop", source: "des_apy" }), value: () => null }, [{ v: { crops_year: "2021" } }, { v: { crops_year: "2022" } }], ["x"]).split("\r\n");
console.log(JSON.stringify({
  csvBlank: [blank[0].split(",").slice(2).join(","), blank[1].split(",").slice(2).join(",")],
  besideAll: Object.fromEntries(all736.map((r) => [r.key, [r.value, r.state, r.india]])),
  power: flat(stateFacts(states.find((s) => s.abbr === "RJ"), nation.nation)), ceaSum: [Object.values(INDIA.parts).reduce((a, b) => a + b, 0), INDIA.total],
  atWork: inDistrict([{ ...site("Panchpatmali bauxite mines", 0.4), kind: "r:bauxite" }, { ...site("Bhilai", 0.4), kind: "r:steel" }], "D", "S").map((g) => [g.group, g.total]),
  official: ["TS", "AP"].map((a) => states.find((s) => s.abbr === a)).map((s) => [s.population, Math.abs(s.population_2026 / s.population - 1 - s.growth) < 0.0005]),
  codeWords: counties.fields.filter((x) => /\((crops|nfhs|people|mpi)_\w+|\(method "/.test(`${x.description} ${toHindi(x.description)}`)).map((x) => x.key),
  noted: ["DH", "GJ"].map((a) => !!projectionNote(a)),
  filter: [writeFilter({ on: new Set(T), min: 0, state: null }, T), writeFilter(back, T), writeFilter({ on: new Set(), min: 0, state: null }, T)],
  filterBack: [[...bad.on], [...back.on], back.min, back.state, bad.min, bad.state, [...readFilter("none", T, S).on]],
  nameless: (([g], [h]) => [g.total, g.items.map((e) => e.name), h.items.map((e) => e.name)])(inDistrict([site("Ancient site remains", 0.9), site("Red Fort", 0.1), site("Ancient Mound", 0.8)], "D", "S"), inDistrict([site("Ancient Mound", 0.8)], "D", "S")),
  beside: Object.fromEntries(beside.map((r) => [r.key, [r.value, r.state, r.india, r.rank && `${r.rank.n}/${r.rank.of}`]])),
  rank: [rankIn([{ a: 3 }, { a: 5 }, { a: null }, { a: 3 }], "a", 3), rankIn([{ a: 3 }], "a", 3), rankIn([{ a: 3 }, { a: 5 }], "a", null)],
  gdpYear: ["2023-24", "2024-25", null].map((y) => otherYear({ key: "gdp", source: "rbi_gsdp" }, { v: { gdp: 1 }, o: { gdp_year: y } }, "2024-25")),
  installed: { states: world.states.filter((s) => !installedIn(s.abbr)).map((s) => s.abbr), off: world.states.map((s) => installedIn(s.abbr)).filter((x) => x && Math.abs(Object.values(x.parts).reduce((a, b) => a + (b || 0), 0) - x.total) > 1).length, fuels: FUELS.length },
  find: ["मध्य", "MP", "kera", "म"].map(statesMatching),
  colours: resources.types.filter((t) => t.unit === "MW").map((t) => t.color),
  cityHindi: ["1 in 7 workers in Mumbai works in trade or repair (urban India: 1 in 6)", "Literacy: 5 of 10 Unknown", "about the same as India (943)", "rank 3 of 52 districts", "of people. An unknown note."].map(toHindi),
  unknownKinds: GROUPS.flatMap(([, ks]) => ks).filter((k) => k !== "city" && !kinds.has(k)),
  near: near.map((g) => [g.group, g.items.map((e) => [e.name, Math.round(e.km)])]), sorted: near.every((g) => g.items.every((e, i, a) => !i || a[i - 1].km <= e.km)),
  agra: agra.map((g) => [g.group, g.total, g.items.map((e) => e.name)]),
  km: [kmText(0.4), kmText(3.14159), kmText(41.6)], maps: mapsUrl(world.projection, taj.x, taj.y),
  jaipur: flat(districtFacts(row("Jaipur"), counties.fields)), palghar: flat(districtFacts(row("Palghar"), counties.fields)),
  rajasthan: flat(stateFacts(states.find((s) => s.abbr === "RJ"), nation.nation)),
  lens: [lensInDistrict(lenses.find((l) => l.id === "literacy"), row("Jaipur"), [], "literacy"), lensInDistrict({ format: "float", values: [1, 3, null] }, null, [0, 1, 2], null),
    lensInDistrict({ format: "category", values: [2, 1, 1] }, null, [0, 1, 2], null), lensInDistrict({ format: "float", values: [null] }, null, [0], null)],
  years: [yearOf(f("tap_water")), yearOf(f("mpi_poor"))], parent: approxOf(f("mpi_poor"), { level: "districts", v: { mpi_poor: 0.1, mpi_match: "parent" } }), own: approxOf(f("mpi_poor"), { level: "districts", v: { mpi_poor: 0.1, mpi_match: "district" } }),
  jangaon: flat(districtFacts(row("Jangaon"), counties.fields)),
  csv: csv.split("\r\n"), cite: citation({ what: "Literacy", sources: [{ publisher: "P", title: "T", vintage: "2011" }], url: "https://x.example/#lens=literacy", date: new Date(2026, 11, 23) }),
  hindiFacts: ["Begun or built 1631 · Islamic architecture, Mughal architecture · founded by Shah Jahan", "started 2015 (average year of its units); generated 5,562 GWh in 2018", "Population 2026 ≈", "Unknown sentence. Each storm counts once per hex."].map(toHindi),
  hindi: ["≈ Marathi 82%, Hindi 10%, Urdu 7%", "Soybean 47%, Chickpea (gram) 30%", "793 mm a year", "Rank the districts of Rajasthan", "Females per 1,000 males"].map(toHindi),
  noHindi, hindiNotes: ["Paradip Port: 15 करोड़ t", "Ranchi UA", "178 of the 736 districts were made or changed after 2011: their people were counted (≈ for 32), their other census figures are apportioned from the 2011 districts (≈).",
    ". Data licences:", "Open Nowhere", "Nowhere and 3 more", "Literacy, 2011"].map(toHindi),
  repeatNotes: [NOTES_HI, SOURCES_HI, TOWNS_HI, SITES_HI].flatMap((o) => Object.values(o)).filter((v) => { const t = toHindi(v); return t && t !== v; }),
  hindiMissing: [...new Set(lenses.flatMap((l) => [l.name, l.unit, l.note, l.description, ...(l.categories || []).map((c) => c.name)]).filter((t) => t && /[A-Za-z]{3}/.test(t) && !toHindi(t)))],
}));
