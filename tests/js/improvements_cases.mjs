// Issue 43: titles, best ranks, the lens table, the Explorer's words, the glossary and the sources' status, for tests/test_improvements_js.py.
import { readFileSync } from "node:fs";
import { DISTRICT_LENS } from "../../web/js/ext/advisors/core/provenance.js";
import { firstOf, QUESTIONS } from "../../web/js/ext/advisors/core/questions.js";
import { relation, relationText } from "../../web/js/ext/advisors/core/relation.js";
import { GROUPS } from "../../web/js/app/glossary.js";
import { endsOf, highestState, indiaOf, lensCsv, lensRows, placeOn, placesOf, sorted } from "../../web/js/app/lensTable.js";
import { cityBest, stateBest } from "../../web/js/app/placeBest.js";
import { cityTitle, districtTitle, WRITTEN } from "../../web/js/app/placeTitles.js";
import { coverage, LISTED, statusOf } from "../../web/js/app/sourceStatus.js";
import { withMoreColumns, withMoreLenses } from "../../web/js/moreLenses.js";
import { withNewerNation } from "../../web/js/newer.js";
import { withSurvey6Columns, withSurvey6Lenses, withSurvey6Nation } from "../../web/js/survey6.js";
import { formatLensValue } from "../../web/js/ui/lenses.js";
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const raw = read("world"), s6 = read("nfhs6"), more = read("more_lenses"), newer = read("newer"), cities = read("cities"), states = read("states"), work = read("districts"), sources = read("sources");
const file = withMoreLenses(withMoreLenses({ ...read("lenses"), lenses: withSurvey6Lenses(read("lenses").lenses, s6) }, more, raw), newer, raw), counties = withMoreColumns(withMoreColumns(withSurvey6Columns(read("counties"), s6), more), newer);
const rows = counties.rows.map((r) => Object.fromEntries(counties.columns.map((c, i) => [c, r[i]]))), nation = withNewerNation(withSurvey6Nation(read("nation"), s6), newer).nation;
const cells = rows.map(() => []);
raw.county.forEach((k, i) => k >= 0 && cells[k].push(i));
const people = Object.fromEntries(states.map((s) => [s.abbr, s.population]));
const tables = Object.fromEntries(file.lenses.map((l) => {
  const t = lensRows(l, { districts: rows, fields: counties.fields, cells: (k) => (cells[k].length ? cells[k] : [rows[k].cell]), states: raw.states });
  const india = indiaOf(l, t, { nation, districts: rows, people, owner: raw.owner }), ends = endsOf(l, t, (v) => formatLensValue(l, v)), values = t.filter((r) => r.value != null).map((r) => r.value);
  return [l.id, { n: values.length, of: t.length, india: india && { value: india.value, own: india.own, at: placeOn(l, india.value) }, min: Math.min(...values), max: Math.max(...values),
    high: ends?.high.rows.map((r) => r.name), low: ends?.low.rows.map((r) => r.name), noData: t.filter((r) => /^(Gilgit|Pakistan)/.test(r.name)).map((r) => r.value) }];
}));
const literacy = file.lenses.find((l) => l.id === "literacy"), lit = lensRows(literacy, { districts: rows, fields: counties.fields, cells: (k) => cells[k], states: raw.states });
const names = { name: (r) => r.name, state: (r) => r.state, value: (r) => r.value }, ids = new Set([...file.lenses.map((l) => l.id), ...read("nearest").lenses.map((l) => l.id)]);
const line = (n, f) => Array.from({ length: n }, (_, i) => [i, f(i)]);
console.log(JSON.stringify({
  topState: [highestState(literacy, states), highestState({ ...literacy, states: true }, states), highestState({ id: "rainfall" }, states), highestState(literacy, [{ abbr: "XX", name: "X", literacy: null }])],
  written: Object.entries(WRITTEN).flatMap(([kind, m]) => [...m.keys()].map((n) => [kind, n, (kind === "city" ? cities : rows).filter((x) => x.name === n).length])),
  titles: Object.fromEntries(["Kozhikode", "Surat", "Nagpur", "Jorhat", "Mumbai Suburban"].map((n) => { const k = rows.findIndex((r) => r.name === n); return [n, districtTitle(rows[k], work.counties[raw.counties[k].code]?.districts)]; })),
  titled: rows.filter((d, k) => districtTitle(d, work.counties[raw.counties[k].code]?.districts)).length, untitled: districtTitle(rows.find((r) => r.method == null)),
  city: cityTitle(cities.find((c) => c.name === "Surat")), plain: cityTitle(cities.find((c) => c.name === "Mumbai")),
  cityBest: cities.map((c) => cityBest(c, cities)), stateBest: states.map((s) => stateBest(s, states)),
  tables, order: [sorted(lit, { key: "value", down: true }, names)[0].name, sorted(lit, { key: "value", down: false }, names)[0].name, sorted(lit, { key: "value", down: false }, names).at(-1).value],
  places: [...placesOf([{ value: 3 }, { value: 5 }, { value: 3 }, { value: 1 }, { value: null }])],
  csv: lensCsv(literacy, lit.slice(0, 3), { stateName: (a) => a, code: (r) => rows[r.k].code, source: "Census", india: { value: 0.73, own: true } }),
  relation: [relation(line(20, (i) => i ** 3)), relation(line(20, (i) => -i)), relation(line(20, () => 5)), relation(line(5, (i) => i)), relation([...line(12, (i) => i), [null, 3], [4, null]])],
  words: relationText({ r: -0.64, n: 734 }, "Literacy", "Poverty", "districts"), none: relationText({ r: 0.03, n: 734 }, "A", "B", "districts"), same: relationText({ r: 1, n: 9 }, "A", "A", "districts", true),
  first: firstOf([{ name: "a", v: { x: 2 } }, { name: "b", v: { x: null } }, { name: "c", v: { x: 1 } }], ["x", "asc"]),
  questions: QUESTIONS.map((q) => [q.id, q.level, [q.x, q.y, q.s, q.c, ...(q.cols || [])].filter(Boolean), Boolean(q.x) !== Boolean(q.top)]), districtColumns: counties.columns,
  glossary: GROUPS.flatMap(([, , l]) => l.map(([w, hi, a, b, o]) => ({ w, full: Boolean(hi && a && b), lens: !o?.lens || ids.has(o.lens), src: !o?.src || /^https:/.test(o.src[1]) }))),
  unlisted: LISTED.filter((id) => !sources.some((s) => s.id === id)), missing: sources.filter((s) => !statusOf(s.id, counties)).map((s) => s.id), coverage: coverage(counties), status: [statusOf("census2011_pca", counties), statusOf("census2011_pca"), statusOf("nothing")],
  lensColumns: Object.keys(DISTRICT_LENS).length,
}));
