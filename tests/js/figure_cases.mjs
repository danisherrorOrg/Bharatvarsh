// Figures in words and in tables: ranks, states ranked by a crop's area, plain questions, the combined rank, millions; for tests/test_figures_js.py.
import { readFileSync } from "node:fs";
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
const web = (f) => new URL(`../../web/js/${f}`, import.meta.url).href;
const { rankWords } = await import(web("app/rankWords.js"));
const { lensCsv, lensRows, stateRows, topSentence } = await import(web("app/lensTable.js"));
const { hintOn, noDataOn } = await import(web("app/topics.js"));
const { addStrength, BIG_METROS, bigMetros, QUESTIONS } = await import(web("ext/advisors/core/questions.js"));
const { readSetup, writeSetup } = await import(web("ext/advisors/views/explorer.js"));
const { statesNote } = await import(web("ext/explore/twoModel.js"));
const { formatLensValue } = await import(web("ui/lenses.js"));
const { compact, int, millionsShown, setMillions } = await import(web("format.js"));
const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));

const counties = read("counties"), raw = read("world"), lenses = read("lenses").lenses, cities = read("cities"), file = read("states");
const districts = counties.rows.map((r) => Object.fromEntries(counties.columns.map((c, i) => [c, r[i]])));
const cells = districts.map(() => []);
raw.county.forEach((k, i) => k >= 0 && cells[k].push(i));
const rice = lenses.find((l) => l.id === "crop_rice"), rows = lensRows(rice, { districts, fields: counties.fields, cells: (k) => (cells[k].length ? cells[k] : [districts[k].cell]), states: raw.states });
const states = stateRows(rice, rows, { districts, states: raw.states, file }).filter((r) => r.value != null);
const places = new Map(rows.map((r, i) => [r, i + 1]));

const level = (() => {
  const fields = [...counties.fields], rowsOf = districts.map((v) => ({ key: v.code, name: v.name, v: { ...v } }));
  return { rows: rowsOf, field: (k) => fields.find((f) => f.key === k) || null, addFields: (l) => fields.push(...l) };
})();
addStrength({ districts: level });
const setup = { level: "districts", cols: ["city"], filters: [{ key: "city", op: "≠", value: BIG_METROS }], sort: null, query: "" };
setMillions(true);
const again = await import(`${web("format.js")}?again`); // the units are chosen as the page loads
console.log(JSON.stringify({
  words: [rankWords(-0.05, [-0.1, -0.07, -0.05, 0.02], { change: true, what: "states" }), rankWords(0.5, [0.1, 0.2, 0.5], { better: "bad" }), rankWords(0.1, [0.1, 0.2, 0.5], { better: "bad" }),
    rankWords(0.2, [0.1, 0.2, 0.5], { better: "good" }), rankWords(3, [3], {}), rankWords(null, [1, 2], {})],
  states: states.map((r) => [r.name, r.amount, r.value]), paddy: districts.filter((d) => d.state === "UP").reduce((a, d) => a + (d.crop_rice ?? 0) * (d.crops_area ?? 0), 0),
  top: topSentence(rice, states, (v) => formatLensValue(rice, v)),
  csv: lensCsv(rice, rows.filter((r) => r.state === "BR" && r.value != null).slice(0, 2), { stateName: (a) => a, code: (r) => r.k, source: "s", india: null, places, within: new Map(rows.filter((r) => r.state === "BR").map((r, i) => [r, i + 1])) }).split("\r\n").slice(0, 2),
  hints: Object.fromEntries(["hospital", "hospitals", "doctor", "wasting", "underweight"].map((q) => [q, [Boolean(hintOn(q)), Boolean(noDataOn(q))]])),
  strength: level.rows.filter((r) => r.v.strength != null).sort((a, b) => a.v.strength - b.v.strength).slice(0, 3).map((r) => r.name), strengthNone: level.rows.filter((r) => r.v.strength != null && r.v.car == null).length,
  metros: bigMetros(cities.map((c) => ({ name: c.name, v: c }))), setup: readSetup(writeSetup(setup), ["districts"], () => true, () => false).filters, business: QUESTIONS.find((q) => q.id === "business").filters.length,
  note: [statesNote({ name: "A" }, { name: "B" }), statesNote({ name: "A" }, { name: "B", states: {} }), statesNote({ name: "A", states: {} }, { name: "B", states: {} })].map((s) => s.length > 0),
  millions: [compact(3.3e7), int(3300000), again.compact(3.3e7), again.int(3300000), again.compact(1.2e9), millionsShown(), again.millionsShown()],
}));
