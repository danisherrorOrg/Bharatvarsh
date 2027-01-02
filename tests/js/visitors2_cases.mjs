// Cases for tests/test_visitors2_js.py: what the second group of simulated visitors asked for, over the built web/data.
import { readFileSync } from "node:fs";
import { entriesFrom } from "../../web/js/app/searchIndex.js";
import { worthSeeing } from "../../web/js/app/around.js";
import { mysteryToday } from "../../web/js/app/mysteryDay.js";
import { touchText } from "../../web/js/ui/touchWords.js";
import { statRow } from "../../web/js/ui/infoPanel.js";
import { riverMap } from "../../web/js/ext/explore/printModel.js";
import { bigRivers } from "../../web/js/ext/explore/quizModel.js";
import { LESSON_RIVERS } from "../../web/js/ext/study/riverNames.js";
import rivers from "../../web/js/ext/study/chapters/rivers.js";

const read = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const entries = entriesFrom(read("search")), cities = read("cities"), list = cities.cities || cities, waters = read("waters");
const see = (name) => { const c = list.find((x) => x.name === name); return worthSeeing(entries, c.x, c.y, { city: name }).map((e) => e.name); };
const names = new Set(waters.rivers.map((r) => r.name)), all = bigRivers(waters, undefined, LESSON_RIVERS);
const marks = riverMap(all, () => true, { first: LESSON_RIVERS, min: 100, max: 40 }).marks.map((m) => m.name);
const day = "2027-01-02", kept = (o) => mysteryToday(JSON.stringify({ day, ...o }), day);
console.log(JSON.stringify({
  hyderabad: see("Hyderabad"), pune: see("Pune"), delhi: see("Delhi"),
  solved: kept({ codes: ["1", "2"], over: true, won: true }), begun: kept({ codes: ["1"] }), old: mysteryToday(JSON.stringify({ day: "2027-01-01", codes: ["1"], over: true, won: true }), day),
  broken: mysteryToday("{", day).text,
  tap: touchText("Hover a bar; click to keep it. Clicks", "en"), tapHi: touchText("पट्टी पर माउस ले जाएं; क्लिक करें।", "hi"),
  row: statRow("x", "", "Literacy", 0.9, 0.73, (v) => `${Math.round(v * 100)}%`, true),
  lessonUnknown: [...LESSON_RIVERS, ...rivers.steps.flatMap((s) => s.rivers || [])].filter((n) => !names.has(n)),
  firstRivers: marks.slice(0, LESSON_RIVERS.length).sort(), lessonRivers: [...LESSON_RIVERS].sort(), more: marks.length,
  canals: rivers.steps.every((s) => s.canals === false),
}));
