// The great lives (ext/explore/livesData.js) over the built map, for tests/test_lives_js.py.
import { readFileSync } from "node:fs";
import { LIVES, sources, spanText, stopAt, toStory, wayAt, whenText } from "../../web/js/ext/explore/livesData.js";
import { stopsOf } from "../../web/js/ext/explore/route.js";
import { hasIcon } from "../../web/js/icons.js";
import { project } from "../../web/js/ext/live/model.js";
import { makeGrid } from "../../web/js/hex.js";

const raw = JSON.parse(readFileSync(new URL("../../web/data/world.json", import.meta.url))), grid = makeGrid(raw.grid);
const bad = [], abroad = [], size = [];
const pair = (t, at) => { if (!Array.isArray(t) || t.length !== 2 || t.some((x) => typeof x !== "string" || !x.trim()) || !/[\u0900-\u097f]/.test(t[1]) || /[\u0900-\u097f]/.test(t[0])) bad.push(`${at}: not in two languages: ${t}`); };
const figures = (t) => (t.match(/\d[\d,.–]*\d|\d/g) || []).sort().join(" ");
const same = (t, at) => { if (figures(t[0]) !== figures(t[1])) bad.push(`${at}: different figures: ${figures(t[0])} | ${figures(t[1])}`); };
for (const l of LIVES) {
  for (const t of [l.name, l.about, l.ask.q, l.ask.why, ...l.ask.a, ...(l.note ? [l.note] : [])]) { pair(t, l.id); same(t, l.id); }
  if (!hasIcon(l.icon)) bad.push(`${l.id}: no icon ${l.icon}`);
  if (l.ask.a.length !== 3 || [0, 1].some((k) => new Set(l.ask.a.map((x) => x[k])).size !== 3)) bad.push(`${l.id}: its question`);
  if (!l.note && l.stops.some((s) => s.unsure && s === l.stops[0])) bad.push(`${l.id}: an uncertain birth without a note`);
  let last = l.from;
  for (const s of l.stops) {
    const at = `${l.id}: ${s.t[0]}`;
    for (const t of [s.t, s.text, whenText(s)]) { if (!/^\d+$/.test(t[0])) pair(t, at); same(t, at); }
    if (s.year < last || s.year > l.to) bad.push(`${at}: the year ${s.year} is out of order`);
    last = s.year;
    if (!s.src || !sources(s.src).every((x) => /^https:\/\/\S+$/.test(x.url) && x.name)) bad.push(`${at}: no source`);
    const q = project(raw.projection, ...s.at);
    if (q.x < 0 || q.y < 0 || q.x > raw.width || q.y > raw.height) bad.push(`${at}: off the map`);
    const c = grid.cellAt(q.x, q.y), near = c >= 0 && [c, ...[0, 1, 2, 3, 4, 5].map((d) => grid.neighbour(c, d))].some((j) => j >= 0 && raw.owner[j] >= 0);
    if (!near) abroad.push(`${s.away ? "→ " : ""}${s.t[0]}`);
    else if (s.away) bad.push(`${at}: its mark at the edge stands in India`);
  }
  const story = toStory(l, raw.projection);
  if (stopsOf(story).length !== l.stops.length) bad.push(`${l.id}: a stop without a place`);
  size.push(l.stops.length);
}
const gandhi = LIVES.find((l) => l.id === "gandhi").stops, names = (k) => gandhi[k].t[0];
console.log(JSON.stringify({
  bad, size, ids: LIVES.map((l) => l.id), abroad: [...new Set(abroad)].sort(),
  at: [names(stopAt(gandhi, 1869)), names(stopAt(gandhi, 1900)), names(stopAt(gandhi, 1930, gandhi.findIndex((x) => x.t[0] === "Sabarmati Ashram"))), names(stopAt(gandhi, 1930)), names(stopAt(gandhi, 1948))],
  way: [wayAt(gandhi, 1869).f, wayAt(gandhi, 1882), wayAt(gandhi, 1948)],
  when: [whenText({ year: -563, unsure: true }), whenText({ year: 1869, when: ["2 October 1869", "x"] })[0]], span: spanText({ from: -563, to: -483 }),
  url: sources("Siege of Chittorgarh (1567–1568)")[0].url,
}));
