// A state's place on every measure, over the built web/data. Prints JSON for tests/test_my_state_js.py.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const load = (n) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../web/data/${n}.json`, import.meta.url))));
if (process.argv[2] === "hi") globalThis.location = { search: "?lang=hi" };
const { buildData } = await import("../../web/js/ext/advisors/core/data.js");
const { ends, extremes, GROUPS, ordered, standing, standings } = await import("../../web/js/ext/explore/myStateModel.js");
const { markCss, myState } = await import("../../web/js/app/myState.js");
const { toHindi, addTexts, addPatterns } = await import("../../web/js/i18n/index.js");
const adv = await import("../../web/js/i18n/advisors.hi.js");
const notes = await import("../../web/js/i18n/notes.hi.js");
addTexts(adv.ADVISORS_HI); addPatterns(adv.ADVISORS_PATTERNS_HI); addTexts(notes.NOTES_HI); addTexts(notes.SOURCES_HI);
const world = load("world"), lenses = load("lenses").lenses;
const app = { w: { raw: world, grid: { size: 0 } }, lensById: new Map(lenses.map((l) => [l.id, l])),
  data: { states: load("states"), nation: load("nation"), counties: load("counties"), cities: load("cities"), sources: load("sources").sources || load("sources") } };
const s = standings(buildData(app).levels), of = (k) => s.all.find((m) => m.key === k);
const at = (k, a) => { const x = standing(of(k), a); return x && [x.n, x.tied, of(k).list.length]; };
console.log(JSON.stringify({
  measures: s.all.map((m) => m.key), groups: [...new Set(s.all.map((m) => m.group))], unknown: s.all.filter((m) => !GROUPS.includes(m.group)).map((m) => m.key),
  complete: s.all.every((m) => m.list.length + m.none.length === 36),
  descending: s.all.every((m) => m.list.every((x, i, l) => !i || l[i - 1].value >= x.value)),
  meanInside: s.all.every((m) => m.mean <= m.list[0].value && m.mean >= m.list.at(-1).value),
  // the yields' ranks are in states.json too: the same order
  yields: app.data.states.flatMap((st) => Object.entries(st.ranks).filter(([k, r]) => r != null && standing(of(k === "gold" ? "gdp" : `y_${k}`), st.abbr)?.n !== r).map(([k]) => `${st.abbr} ${k}`)),
  some: { literacyKL: at("literacy", "KL"), literacyBR: at("literacy", "BR"), gdpLD: at("gdp", "LD"), powerLD: at("cea_total", "LD"), nuclearBR: at("cea_nuclear", "BR"), sugarUP: at("crop_sugarcane", "UP"), riceDL: at("crop_rice", "DL") },
  topLiteracy: ends(of("literacy")).map((x) => x.row.key), noNuclear: ends(of("cea_nuclear"), true).length,
  high: ordered(s.all, "KL", "high").slice(0, 3).map((m) => standing(m, "KL").n),
  lastLD: ordered(s.all, "LD", "low").slice(-1).map((m) => standing(m, "LD")), firstKL: extremes(s.all, "KL").first.map((m) => m.key), lastBR: extremes(s.all, "BR").last.map((m) => m.key),
  css: markCss("KL", 7), none: myState(),
  english: process.argv[2] === "hi" ? [...new Set(s.all.flatMap((m) => [m.f.label, m.group]).filter((t) => t && /[A-Za-z]/.test(t) && !toHindi(t)))] : [],
  englishAbout: process.argv[2] === "hi" ? [...new Set(s.all.map((m) => m.f.description).filter((t) => t && !toHindi(t)))] : [],
}));
