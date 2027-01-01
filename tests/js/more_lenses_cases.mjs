// Prints what web/js/moreLenses.js makes of the built data, for tests/test_more_lenses.py.
import { readFileSync } from "node:fs";
import { approxOf, DISTRICT_LENS, yearOf } from "../../web/js/ext/advisors/core/provenance.js";
import { WORDS } from "../../web/js/ext/explore/twoWords.js";
import { addTexts, toHindi } from "../../web/js/i18n/index.js";
import { LENS_TEXTS_HI } from "../../web/js/i18n/lenses.hi.js";
import { MORE_LENSES_HI } from "../../web/js/i18n/moreLenses.hi.js";
import { NOTES_HI, SOURCES_HI } from "../../web/js/i18n/notes.hi.js";
import { SURVEY6_HI } from "../../web/js/i18n/survey6.hi.js";
import { UI_HI } from "../../web/js/i18n/ui.hi.js";
import { hasIcon } from "../../web/js/icons.js";
import { MORE_COLUMNS, MORE_CREDITS, withMoreColumns, withMoreLenses } from "../../web/js/moreLenses.js";
import { lensInDistrict } from "../../web/js/ui/facts.js";
import { formatLensTick, formatLensValue } from "../../web/js/ui/lenses.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const more = load("more_lenses"), file = load("lenses"), world = load("world"), counties = load("counties"), sources = load("sources");
const all = withMoreLenses(file, more, world), c = withMoreColumns(counties, more), lens = (id) => all.lenses.find((l) => l.id === id);
const row = (name) => Object.fromEntries(c.columns.map((k, i) => [k, c.rows.find((r) => r[c.columns.indexOf("name")] === name)[i]]));
const mine = more.lenses.map((l) => lens(l.id)), at = (abbr) => world.states.findIndex((s) => s.abbr === abbr);
const hexesOf = (l, abbr) => [...new Set(l.values.filter((_, i) => world.owner[i] === at(abbr)))];
const says = (id, name) => { const r = row(name), v = lensInDistrict(lens(id), r, [], MORE_COLUMNS[id]); return v && [formatLensValue(lens(id), v.value), v.own]; };
const field = (k) => c.fields[c.columns.indexOf(k)], used = new Set(mine.map((l) => l.source));
for (const t of [LENS_TEXTS_HI, SURVEY6_HI, NOTES_HI, SOURCES_HI, UI_HI, MORE_LENSES_HI]) addTexts(t);
console.log(JSON.stringify({
  ids: mine.map((l) => l.id), groups: all.groups.map((g) => g.id), lengths: [...new Set(mine.map((l) => l.values.length))], hexes: world.owner.length,
  sea: mine.some((l) => l.values.some((v, i) => v != null && world.owner[i] < 0)), land: more.lenses.filter((l) => l.land).every((l) => JSON.stringify(l.land) === JSON.stringify(lens(l.id).values.filter((_, i) => world.owner[i] >= 0))),
  without: withMoreLenses(file, null, world) === file && withMoreColumns(counties, null) === counties, twice: withMoreLenses(all, more, world) === all && withMoreColumns(c, more) === c,
  columns: c.columns.length === new Set(c.columns).size && c.columns.length === c.fields.length && c.rows.every((r) => r.length === c.columns.length),
  columnsKnown: Object.keys(MORE_COLUMNS).join() === more.columns.join() && more.columns.every((k) => DISTRICT_LENS[k] === k),
  years: Object.fromEntries(more.columns.map((k) => [k, yearOf(field(k))])), noIcon: mine.filter((l) => !hasIcon(l.icon)).map((l) => l.id), noWords: mine.filter((l) => !WORDS[l.id]).map((l) => l.id),
  noSource: [...used].filter((s) => !sources.some((x) => x.id === s)), noCredit: [...used].filter((s) => !MORE_CREDITS[s] && s !== "census2011_pca"),
  kerala: hexesOf(lens("infant_deaths"), "KL"), goa: hexesOf(lens("life_expectancy"), "GA"),
  says: { school: says("women_school10", "Ernakulam"), deaths: says("infant_deaths", "Ernakulam"), life: says("life_expectancy", "Jodhpur"), water: says("groundwater", "Jodhpur"), size: says("household_size", "Jodhpur"), income: says("income_per_person", "Jodhpur"), none: says("life_expectancy", "North Goa") },
  tick: formatLensTick(lens("groundwater"), 1, 4), approx: [approxOf(field("rented"), { level: "districts", v: row("Batod") }), approxOf(field("rented"), { level: "districts", v: row("Jodhpur") })],
  noHindi: mine.flatMap((l) => [l.name, l.unit, l.note, l.description]).concat(more.fields.map((f) => f.description), more.groups.map((g) => g.name), sources.filter((s) => used.has(s.id) && !/^(census2011_pca|rbi_gsdp)$/.test(s.id)).flatMap((s) => [s.title, s.publisher, s.description, s.vintage])).filter((t) => !toHindi(t)),
}));
