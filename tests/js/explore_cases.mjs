// The stories, the quiz, the Hindi texts and the city landmarks, for tests/test_explore_js.py.
import { readFileSync } from "node:fs";
import { GROUPS, STORIES, helpers } from "../../web/js/ext/explore/storyData.js";
import { boxOfStops, stopsOf } from "../../web/js/ext/explore/route.js";
import { project } from "../../web/js/ext/live/model.js";
import { voiceFor } from "../../web/js/ui/voice.js";
import { FACTS, STATUS } from "../../web/js/ext/explore/animalFacts.js";
import { bars, beside, compareCsv, findPlaces, known as knownRefs, neighbour, rowsOf, startFrom, stateFromDistricts, twice } from "../../web/js/ext/explore/compareModel.js";
import { citySources, shortCitation, districtSources, stateSources } from "../../web/js/app/cite.js";
import { MARK, outlineMap, printable, riverMap } from "../../web/js/ext/explore/printModel.js";
import { article, bigRivers, dailyQuestions, EASY, judge, NEEDS, questions, spotsNear, way } from "../../web/js/ext/explore/quizModel.js";
import { again, CHOICES, clue, filesFor, LOGGED, logKind, round } from "../../web/js/ext/explore/choiceModel.js";
import { mergeParks } from "../../web/js/ext/explore/animalParks.js";
import { toHindi } from "../../web/js/i18n/index.js";
import { HI_NAMES } from "../../web/js/i18n/names.hi.js";
import { UI_HI } from "../../web/js/i18n/ui.hi.js";
import { makeGrid } from "../../web/js/hex.js";
import { LANDMARKS, drawLandmark, landmarkOf } from "../../web/js/render/art/landmarks.js";

import { MORE_REGIONS } from "../../web/js/app/regionMore.js";
import { slug } from "../../web/js/app/regionCards.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const raw = read("world"), cities = read("cities"), states = read("states"), search = read("search");
const lensFile = read("lenses"), lenses = lensFile.lenses || lensFile;
const w = { raw, grid: makeGrid(raw.grid) };
const h = helpers({ w, data: { states }, lensById: new Map(lenses.map((l) => [l.id, l])) });

const bad = [];
for (const s of STORIES) for (const st of s.steps) {
  const at = `${s.id}: ${st.t[0]}`;
  if (st.site) {
    const more = st.site[0] === "regions" && MORE_REGIONS.find((r) => slug(r[0]) === st.site[1]), to = more && project(raw.projection, more[2], more[3]);
    const row = more ? [, , , , , to.x, to.y] : search.rows.find((r) => r[1] === st.site[1]);
    if (!row) bad.push(`${at}: no site ${st.site[1]}`);
    else if (Math.hypot(row[5] - st.at[0], row[6] - st.at[1]) > 5) bad.push(`${at}: the map goes elsewhere`);
  }
  for (const l of [st.lens, st.lens2]) if (l && !lenses.some((x) => x.id === l)) bad.push(`${at}: no lens ${l}`);
  const text = typeof st.text === "function" ? st.text(h) : st.text;
  if (text.length !== 2 || text.some((t) => !t || /NaN|undefined|null|Infinity/.test(t))) bad.push(`${at}: ${text}`);
  if (st.site?.[0] === "peaks" && !text.every((t) => t.includes(search.rows.find((r) => r[1] === st.site[1])[4].toLocaleString("en-US")))) bad.push(`${at}: the height is not the map's`);
  const figures = (t) => (t.match(/\d[\d,.–]*\d|\d/g) || []).sort().join(" ");
  if (figures(text[0]) !== figures(text[1])) bad.push(`${at}: the two languages give different figures: ${figures(text[0])} | ${figures(text[1])}`);
}

// The way of a story: a stop without a card stands where its name is written; every story has a group and a question with three different answers.
for (const s of STORIES) {
  if (!GROUPS[s.group]) bad.push(`${s.id}: no group`);
  if (s.ask?.a.length !== 3 || [0, 1].some((l) => new Set(s.ask.a.map((x) => x[l])).size !== 3)) bad.push(`${s.id}: its question`);
  for (const stop of stopsOf(s)) {
    const st = s.steps[stop.k], n = st.names?.[0], at = n && project(raw.projection, n[2], n[3]);
    if (!st.site && (!at || Math.hypot(at.x - stop.x, at.y - stop.y) > 5)) bad.push(`${s.id}: ${st.t[0]} stands elsewhere`);
  }
}
const voices = [{ lang: "en-IN", localService: false }, { lang: "en-US", localService: true }, { lang: "en_IN", localService: true }, { lang: "hi-IN", localService: false }];
const storyWay = { ganga: stopsOf(STORIES[0]).map((s) => s.k), none: boxOfStops(stopsOf(STORIES.find((s) => s.id === "monsoon"))), voices: ["en", "hi"].map((l) => voices.indexOf(voiceFor(voices, l))) };

// Every question of a kind can be answered right by clicking the place, and wrong by clicking the sea.
const sea = raw.owner.findIndex((o) => o < 0), quiz = {};
for (const kind of ["rivers_easy", "cities_easy", "states", "districts", "cities", "rivers", "peaks", "passes", "parks", "ports", "steel", "animals", "minerals", `districts:${raw.states.findIndex((s) => s.abbr === "MP")}`]) {
  const file = NEEDS[kind] ? read(NEEDS[kind]) : null;
  const all = questions(w, cities, kind, 1e4, () => 0.5, file);
  quiz[kind] = {
    n: all.length, names: new Set(all.map((q) => `${q.name}|${q.state}`)).size, ten: questions(w, cities, kind, 10, Math.random, file).length,
    unsolvable: all.filter((q) => !judge(w, q, q.cell ?? q.cells[0]).ok).map((q) => q.name),
    sea: all.some((q) => judge(w, q, sea).ok),
  };
}
const kerala = questions(w, cities, "states", 1e4).find((q) => q.name === "Keralam");
const inPunjab = raw.owner.indexOf(raw.states.findIndex((s) => s.name === "Punjab"));
const miss = judge(w, kerala, inPunjab);

// Mines: every one has a name and a state of the map; the ways of the compass; "a uranium mine".
const mines = questions(w, cities, "minerals", 99, () => 0.5, read("resources")), gold = mines.find((q) => q.name === "Gold mine"), hutti = gold.spots[0];
const mineCheck = { nameless: mines.filter((q) => !q.spots?.length || q.spots.some((s) => !s.name || !raw.states.some((x) => x.abbr === s.state))).map((q) => q.name),
  nearest: spotsNear(gold, [hutti.x, hutti.y])[0].name === hutti.name, three: spotsNear(mines.find((q) => q.name === "Coalfield"), null, 3).length,
  ways: [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]].map((d) => way(...d)[0]), articles: ["Uranium mine", "Oil field", "Iron ore mine", "Gold mine"].map(article) };

const known = new Set(["India", ...states.flatMap((s) => [s.name, ...s.capitals.map((c) => c.name)]), ...read("waters").seas.map((x) => x.name),
  ...cities.map((c) => c.name), ...search.rows.map((r) => r[2]), ...raw.counties.map((c) => c.name)]);
// A canvas that accepts everything, and counts the unbalanced save()s.
let depth = 0;
const g = new Proxy({}, { get: (_, k) => (k === "save" ? () => depth++ : k === "restore" ? () => depth-- : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
const drawn = LANDMARKS.map((id) => drawLandmark(g, id, 0, 0, 20, { detail: 2 }));
const withArt = cities.filter((c) => landmarkOf(c));

const outline = outlineMap(w, read("outlines"));
// A state's own page, with the rivers: every district once, and every river's number on that state's land.
const rj = raw.states.findIndex((s) => s.name === "Rajasthan"), page = outlineMap(w, read("outlines"), rj);
const delhi = outlineMap(w, read("outlines"), raw.states.findIndex((s) => s.name === "Delhi"));
const water = riverMap(bigRivers(read("waters")), page.inside, { taken: page.places, gap: 60, min: 40 });

// Compare: a name of both a city and a district, the bars, the refs of a link, the CSV.
const place = (id, kind, rank, pop, ...names) => ({ id, kind, rank, pop, names, n: names.map((x) => ` ${x}`).join("") });
const pool = [place("city", "c", 1, 1, "vidisha"), place("district", "d", 2, 9, "vidisha"), place("other", "d", 2, 99, "east vidisha")];
const pct = { format: "pct", source: "census2011_pca" }, gsdp = { format: "inr", source: "rbi_gsdp" }, C = { level: "cities" }, S = { level: "states" };
const compare = {
  find: ["c", "d", null].map((k) => findPlaces(pool, "vidisha", k).map((p) => p.id)), none: findPlaces(pool, ""),
  bars: [bars(pct, [10, 20, null, 5], [C, C, C, C]), bars(gsdp, [10, 20], [S, S]), bars(gsdp, [10, 20], [S, C]), bars(gsdp, [10, 20, 40], [S, C, S]), bars(pct, [10, null], [C, C])],
  refs: knownRefs(["a", "b", "a", "x", "c", "d", "e"], (r) => r !== "x"),
  csv: compareCsv([{ group: "People", label: "Growth, total", unit: "%", source: "Census", cells: [{ value: 0, year: "2011", why: "" }, { value: null, year: "2011", why: "" }] }], ["Delhi", "Pune"]),
};
compare.twice = twice(["c:1", "c:2", "c:1", "x", "x"], (r) => r !== "x");
compare.beside = beside(cities.find((c) => c.name === "Chandigarh"), cities).map((c) => c.name).sort();
const gaya = raw.counties.findIndex((c) => c.name === "Gaya"), next = neighbour(w.grid, raw.county, gaya, (j) => raw.counties[j].state === raw.counties[gaya].state);
compare.next = [next !== gaya, raw.counties[next].state === raw.counties[gaya].state, neighbour(w.grid, raw.county, -5)];
// A district beside a state: every figure of either, the same one in one row; and what the districts of a state add up to.
const lvl = (...keys) => ({ fields: keys.map((key) => ({ key, group: key === "name" ? "Name" : "People" })), value: (r, k) => r[k] ?? null });
compare.rows = rowsOf([{ level: lvl("name", "st", "crop_rice"), row: { name: "Dhar", st: 0, crop_rice: 0.1 } }, { level: lvl("name", "st_share", "gdp"), row: { st_share: 0.2, gdp: 5 }, more: { crop_rice: 0.3 } }])
  .map((r) => [r.key, ...r.values]);
compare.added = stateFromDistricts([{ population: 110, decadal_growth: 0.1, crops_area: 10, crop_rice: 0.5, crops_year: "2022-23" }, { population: 200, decadal_growth: 0, crops_area: 30, crop_rice: 0.1, crops_year: "2019-20" }]);
compare.start = [startFrom("d:1", ["d:1", "c:9", "d:2", "d:3"]), startFrom(null, ["c:1", "s:2", "c:3"]), startFrom("s:1", ["c:1"]), startFrom(null, [])];
const counties = read("counties"), at = Object.fromEntries((counties.columns || []).map((c, i) => [c, i]));
const drow = (counties.counties || counties.districts || counties.rows || []).find((d) => (Array.isArray(d) ? d[at.name] : d.name) === "Patna");
const patna = Array.isArray(drow) ? Object.fromEntries(Object.entries(at).map(([k, i]) => [k, drow[i]])) : drow;
const cited = { state: stateSources(states.find((s) => s.name === "Bihar")), district: patna ? districtSources(patna, counties.fields) : null, city: citySources(cities.find((c) => c.name === "Patna")), empty: citySources({}) };
const sourceIds = new Set(read("sources").map((s) => s.id));
// The questions with answers to choose from: four (or two) different ones, one of them right, and the same question again from the log.
const files = Object.fromEntries(["waters", "mountains", "nature", "counties", "resources", "infrastructure"].map((f) => [f, read(f)])), env = { w, cities, states, files };
const choices = Object.fromEntries(Object.keys(CHOICES).map((kind) => {
  const used = new Set(), a = round(kind, env, 10, { used }), b = round(kind, env, 10, { used }), all = [...a, ...b];
  return [kind, { n: [a.length, b.length], options: [...new Set(all.map((q) => new Set(q.options.map((o) => o.name)).size))],
    right: all.every((q) => (q.type === "more" ? q.options[q.right].value > q.options[1 - q.right].value : q.options[q.right].name === q.name)),
    repeats: kind === "name_rivers" ? 0 : a.filter((q) => b.some((x) => x.ref === q.ref)).length, lost: all.filter((q) => again({ kind, key: q.ref }, env)?.ref !== q.ref).length }];
}));
const lostFinds = LOGGED.filter((k) => !CHOICES[k]).flatMap((kind) => round(kind, env, 10).filter((q) => logKind(q.kind) !== kind || again({ kind, key: q.ref }, env)?.name !== q.name).map((q) => `${kind}: ${q.name}`));
const telltale = Object.keys(FACTS).filter((id) => { const a = files.nature.animals.find((x) => x.id === id); return clue(id).some((t) => !t) || new RegExp(`\\b${a.name.replace(/ *\(.*/, "").split(" ").at(-1)}`, "i").test(clue(id)[0]); });
const near = round("name_states", env, 99).find((q) => q.name === "Keralam").options.map((o) => o.name);
const park = (id, name, kind, x = 0, state = "AS") => ({ id, name, kind, state, x, y: 0 });
const parks = mergeParks([park(1, "Manas Tiger Reserve", "tiger_reserve", 10), park(2, "Lawkhowa WLS", "wildlife_sanctuary"), park(3, "Manas National Park", "national_park"), park(4, "Kaziranga National Park", "national_park"),
  park(5, "Pench National Park", "national_park", 0, "MH"), park(6, "Pench WLS", "wildlife_sanctuary", 5, "MP"), park(7, "Corbett Tiger Reserve", "tiger_reserve", 0, "UK"), park(8, "Jim Corbett National Park", "national_park", 9, "UK")], [park(4, "Kaziranga National Park")]).map((p) => p.id);
console.log(JSON.stringify({
  choices, lostFinds, telltale, near, parks, files: [filesFor("area_states"), filesFor("name_rivers"), filesFor("states")],
  print: { names: outline.places.length, numbered: outline.places.filter((p) => p.number != null).length, closed: (outline.outline.match(/M/g) || []).length > 300,
    onLand: outline.places.every((p) => outline.inside(...(p.at ?? [p.x, p.y]))) && !outline.inside(...outline.box), noNaN: !/NaN|undefined/.test(outline.outline + outline.borders + outline.box) },
  statePage: { districts: page.places.length, apart: [page, delhi].every((m) => m.places.every((p, i) => m.places.slice(i + 1).every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 2 * MARK * m.k))), delhi: Math.round(Math.max(...delhi.box.slice(2))), all: raw.counties.filter((c) => c.state === raw.states[rj].code).length, numbered: page.places.every((p, i) => p.number === i + 1),
    rivers: water.marks.map((m) => m.name), onLand: water.marks.every((m) => page.inside(m.x, m.y)), printable: printable(w).length },
  mineCheck, compare, cited, short: shortCitation({ what: "Pune", url: "u", date: new Date(2026, 11, 23) }),
  shortData: shortCitation({ what: "Literacy, of people", url: "u", date: new Date(2026, 11, 23), sources: ["census2011_pca", "census2011_c01", "niti_mpi", "rbi_gsdp"].map((id) => read("sources").find((s) => s.id === id)) }), notASource: Object.values(cited).flat().filter((id) => id !== "cea_installed" && !sourceIds.has(id)) /* the CEA is a source of its own, core/installed.js */,
  easyMissing: [["rivers_easy", bigRivers(read("waters"))], ["cities_easy", cities], ["peaks", read("mountains").peaks], ["passes", read("mountains").passes]]
    .flatMap(([k, list]) => EASY[k].filter((n) => !list.some((x) => x.name === n))),
  animals: { noFacts: read("nature").animals.map((a) => a.id).filter((id) => !FACTS[id]), bad: Object.entries(FACTS).filter(([, f]) => !f.wiki || !STATUS[f.iucn] || f.fact.length !== 2 || !/[\u0900-\u097F]/.test(f.fact[1])).map(([id]) => id) },
  when: STORIES.filter((s) => s.when).map((s) => s.id), whenBad: STORIES.filter((s) => s.when && (s.when.length !== 2 || !/[\u0900-\u097F]/.test(s.when[1]))).map((s) => s.id),
  bad, storyWay, steps: STORIES.map((s) => s.steps.length), quiz, miss: { ok: miss.ok, far: miss.km > 1500, clicked: miss.clicked },
  daily: ["2026-12-23", "2026-12-23", "2026-12-24"].map((d) => dailyQuestions(w, cities, 10, d).map((q) => `${q.kind}:${q.name}`)),
  strange: Object.keys(HI_NAMES).filter((n) => !known.has(n)), statesWithout: states.filter((s) => !HI_NAMES[s.name]).map((s) => s.name),
  untranslated: Object.entries({ ...UI_HI, ...HI_NAMES }).filter(([, v]) => !/[\u0900-\u097F]/.test(v)).map(([k]) => k),
  hindi: ["Share", " Keralam ", "≈ Keralam", "Keralam, Punjab", "Keralam, nowhere known", "123", "केरल"].map(toHindi),
  repeat: [...Object.values(UI_HI), ...Object.values(HI_NAMES)].filter((v) => { const t = toHindi(v); return t && t !== v; }),
  landmarks: { drawn: drawn.every(Boolean), depth, cities: withArt.map((c) => c.name).sort(), used: new Set(withArt.map(landmarkOf)).size, all: LANDMARKS.length, spill: landmarkOf({ name: "Delhi", of: {} }) },
}));
