// Prints what web/js/survey6.js makes of the built data, for tests/test_survey6.py.
import { readFileSync } from "node:fs";
import { withFloodColumn } from "../../web/js/floods.js";
import { addTexts, toHindi } from "../../web/js/i18n/index.js";
import { LENS_TEXTS_HI } from "../../web/js/i18n/lenses.hi.js";
import { SURVEY6_HI } from "../../web/js/i18n/survey6.hi.js";
import { withSurvey6Columns, withSurvey6Lenses, withSurvey6Nation, withSurvey6States } from "../../web/js/survey6.js";
import { districtFacts, stateFacts } from "../../web/js/ui/facts.js";
import { formatLensTick, formatLensValue } from "../../web/js/ui/lenses.js";

const load = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const survey = load("nfhs6"), lenses = load("lenses").lenses, states = load("states"), nation = load("nation");
const counties = withFloodColumn(load("counties"), load("floods"));
const c = withSurvey6Columns(counties, survey), s = withSurvey6States(states, survey), n = withSurvey6Nation(nation, survey);
const own = [...survey.columns];
const kept = counties.columns.filter((k) => !own.includes(k));
const row = (name) => Object.fromEntries(c.columns.map((k, i) => [k, c.rows.find((r) => r[c.columns.indexOf("name")] === name)[i]]));
const facts = (list) => Object.fromEntries(list.flatMap((g) => g.rows).filter((r) => /stunting|births/.test(r.key)).map((r) => [r.key, [r.value, r.india, r.year, r.source]]));
const change = survey.lenses.find((l) => l.id === "stunting_change"), by = (list, abbr) => list.find((x) => x.abbr === abbr);
addTexts(LENS_TEXTS_HI); addTexts(SURVEY6_HI);
console.log(JSON.stringify({
  columns: c.columns, fieldKeys: c.fields.map((f) => f.key), rowLengths: [...new Set(c.rows.map((r) => r.length))],
  rest: kept.every((k) => counties.rows.every((r, i) => r[counties.columns.indexOf(k)] === c.rows[i][c.columns.indexOf(k)])),
  mine: own.every((k, j) => survey.rows.every((r, i) => r[j] === c.rows[i][c.columns.indexOf(k)])),
  sources: [...new Set(own.map((k) => c.fields[c.columns.indexOf(k)].source))],
  lensIds: withSurvey6Lenses(lenses, survey).filter((l) => l.group === "health").map((l) => [l.id, l.source]),
  without: withSurvey6Columns(counties, null) === counties && withSurvey6Lenses(lenses, null) === lenses && withSurvey6States(states, null) === states && withSurvey6Nation(nation, null) === nation,
  twice: withSurvey6Columns(c, survey) === c,
  jodhpur: facts(districtFacts(row("Jodhpur"), c.fields, { india: n.nation })),
  kerala: facts(stateFacts(by(s, "KL"), n.nation)), manipur: facts(stateFacts(by(s, "MN"), n.nation)), old: facts(stateFacts(by(states, "KL"), nation.nation)),
  format: [formatLensValue(change, -0.062), formatLensValue(change, 0.004), formatLensTick(change, 0, 0), formatLensTick(change, 0.5, 2)],
  noHindi: survey.lenses.flatMap((l) => [l.name, l.unit, l.note, l.description]).concat(survey.fields.slice(0, 4).map((f) => f.description)).filter((t) => !toHindi(t)),
}));
