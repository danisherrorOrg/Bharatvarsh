// Prints what web/js/newer.js makes of the built data, for tests/test_newer.py.
import { readFileSync } from "node:fs";
import { approxOf, DISTRICT_LENS, yearOf } from "../../web/js/ext/advisors/core/provenance.js";
import { WORDS } from "../../web/js/ext/explore/twoWords.js";
import { addTexts, toHindi } from "../../web/js/i18n/index.js";
import { LENS_TEXTS_HI } from "../../web/js/i18n/lenses.hi.js";
import { MORE_LENSES_HI } from "../../web/js/i18n/moreLenses.hi.js";
import { NEWER_HI } from "../../web/js/i18n/newer.hi.js";
import { hasIcon } from "../../web/js/icons.js";
import { withMoreColumns, withMoreLenses } from "../../web/js/moreLenses.js";
import { NEWER_COLUMNS, NEWER_CREDITS, NEWER_SHORT, WORK, WORK_ROWS, withNewerNation, withNewerStates } from "../../web/js/newer.js";
import { lensInDistrict } from "../../web/js/ui/facts.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const newer = load("newer"), more = load("more_lenses"), file = load("lenses"), world = load("world"), counties = load("counties"), sources = load("sources"), states = load("states"), nation = load("nation");
const all = withMoreLenses(withMoreLenses(file, more, world), newer, world), alone = withMoreLenses(file, newer, world), c = withMoreColumns(counties, newer);
const mine = newer.lenses.map((l) => all.lenses.find((x) => x.id === l.id)), st = withNewerStates(states, newer), kl = st.find((s) => s.abbr === "KL");
const row = Object.fromEntries(c.columns.map((k, i) => [k, c.rows.find((r) => r[c.columns.indexOf("name")] === "Jodhpur")[i]]));
const used = ["ghs_pop", "plfs_2025"].map((id) => sources.find((s) => s.id === id));
for (const t of [LENS_TEXTS_HI, MORE_LENSES_HI, NEWER_HI]) addTexts(t);
console.log(JSON.stringify({
  ids: mine.map((l) => l.id), work: [all, alone].map((f) => f.groups.filter((g) => g.id === "work").length),
  without: withMoreLenses(file, null, world) === file && withNewerStates(states, null) === states && withNewerNation(nation, null) === nation,
  columns: newer.columns.every((k) => DISTRICT_LENS[k] === NEWER_COLUMNS[k]), years: newer.fields.map((f) => yearOf(f)),
  state: WORK.map((k) => kl[k]), nation: withNewerNation(nation, newer).nation.unemployment, rows: WORK_ROWS.map((r) => r[0]).sort().join() === [...WORK].sort().join(),
  says: [lensInDistrict(mine[0], row, [], "density_2025")?.own, row.population_2025 > 1e6, approxOf(c.fields.at(-1), { level: "districts", v: row })],
  noIcon: mine.filter((l) => !hasIcon(l.icon)).map((l) => l.id), noWords: mine.filter((l) => !WORDS[l.id] || !NEWER_SHORT[l.id]).map((l) => l.id),
  noCredit: mine.filter((l) => !NEWER_CREDITS[l.source]).map((l) => l.id),
  noHindi: mine.flatMap((l) => [l.name, l.unit, l.note, l.description]).concat(newer.fields.flatMap((f) => [f.label, f.unit, f.description]), WORK_ROWS.map((r) => r[1]),
    used.flatMap((s) => [s.title, s.publisher, s.description, s.vintage, ...s.used_for])).filter((t) => !toHindi(t)),
}));
