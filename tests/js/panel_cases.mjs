// The district card, "near this place", CSV and "cite this" over the built web/data. Prints JSON for tests/test_panels_js.py.
import { readFileSync } from "node:fs";
import { entriesFrom } from "../../web/js/app/searchIndex.js";
import { GROUPS, inDistrict, kmText, mapsUrl, nearby } from "../../web/js/app/around.js";
import { citation } from "../../web/js/app/cite.js";
import { districtFacts, lensInDistrict, stateFacts } from "../../web/js/ui/facts.js";
import { approxOf, toCsv, yearOf } from "../../web/js/ext/advisors/core/provenance.js";
import { toHindi, addNames, addTexts } from "../../web/js/i18n/index.js";
import { LENS_TEXTS_HI } from "../../web/js/i18n/lenses.hi.js";
import { NOTES_HI, SOURCES_HI } from "../../web/js/i18n/notes.hi.js";
import { TOWNS_HI, SITES_HI } from "../../web/js/i18n/places.hi.js";

for (const texts of [LENS_TEXTS_HI, NOTES_HI, SOURCES_HI, TOWNS_HI, SITES_HI]) addTexts(texts);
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
const resources = load("resources"), infra = load("infrastructure");
const noHindi = [
  ...load("sources").flatMap((s) => missing(`source ${s.id}`, [s.title, s.description, s.publisher, s.vintage].filter((t) => !NAMES_ONLY.test(t)))),
  ...missing("district column", counties.fields.filter((x) => !NOT_SHOWN.has(x.key)).map((x) => x.description)),
  ...missing("resource type", resources.types.map((t) => t.description)),
  ...missing("resource", resources.items.map((r) => r.name)),
  ...cities.flatMap((c) => missing(`town of ${c.name}`, (c.towns?.length > 1 ? c.towns : []).slice(0, 12))),
  ...missing("port", infra.ports.map((p) => p.name)), ...missing("airport's city", infra.airports.map((a) => a.city)),
];

console.log(JSON.stringify({
  unknownKinds: GROUPS.flatMap(([, ks]) => ks).filter((k) => !kinds.has(k)),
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
  hindiFacts: ["Begun or built 1631 · Islamic architecture, Mughal architecture · founded by Shah Jahan", "commissioned 2015; generated 5,562 GWh in 2018", "Population 2026 ≈", "Unknown sentence. Each storm counts once per hex."].map(toHindi),
  hindi: ["≈ Marathi 82%, Hindi 10%, Urdu 7%", "Soybean 47%, Chickpea (gram) 30%", "793 mm a year", "Rank the districts of Rajasthan", "Females per 1,000 males"].map(toHindi),
  noHindi, hindiNotes: ["Paradip Port: 15 करोड़ t", "Ranchi UA", "178 of the 736 districts were made or changed after 2011: their people were counted (≈ for 32), their other census figures are apportioned from the 2011 districts (≈).",
    ". Data licences:", "Open Nowhere", "Nowhere and 3 more", "Literacy, 2011"].map(toHindi),
  repeatNotes: [NOTES_HI, SOURCES_HI, TOWNS_HI, SITES_HI].flatMap((o) => Object.values(o)).filter((v) => { const t = toHindi(v); return t && t !== v; }),
  hindiMissing: [...new Set(lenses.flatMap((l) => [l.name, l.unit, l.note, l.description, ...(l.categories || []).map((c) => c.name)]).filter((t) => t && /[A-Za-z]{3}/.test(t) && !toHindi(t)))],
}));
