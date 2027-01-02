// "Great lives": journeys of people through India, told as guided stories with dated stops. This file turns a life into a story of storyData.js,
// which stories.js plays; lives.js adds the year slider and the traveller. Loaded when the list or a life is first opened.
// A life, as livesEarly.js has it. Every text is [English, Hindi].
//   {id, icon, name, about, from, to: its years (before the common era negative), src: the page on the whole life,
//    note: what is not certain about it, ageless: true → its first year is a guess too, so no age is given, stops, ask: as in storyData.js}
// A stop: {year, when: its date as it is written, where that is more than the year, unsure: true → the date says "about",
//   t, at: [longitude, latitude], text, src: a title of the English Wikipedia, an address, or a list of them,
//   near: true → the place is known to some km only, away: true → beyond this map: `at` is where its mark stands at the edge}
// tests/test_lives_js.py checks the shape, the order of the years, that the places lie where they are said to, and both languages.
import { project } from "../live/model.js";
import { EARLY } from "./livesEarly.js";
import { REBELS } from "./livesRebels.js";
import { MODERN } from "./livesModern.js";

const p = (en, hi) => [en, hi];
export const ERAS = [{ t: p("Up to 1700", "1700 तक"), lives: EARLY }, { t: p("The 19th century", "19वीं सदी"), lives: REBELS }, { t: p("The 20th century", "20वीं सदी"), lives: MODERN }];
export const LIVES = ERAS.flatMap((e) => e.lives);

/** A year in words: 1869, 563 BCE. */
export const yearText = (y) => (y < 0 ? p(`${-y} BCE`, `${-y} ईसा पूर्व`) : p(String(y), String(y)));
/** Its years in short: 1869–1948, 563–483 BCE. */
export const spanText = ({ from, to }) => (to < 0 ? p(`${-from}–${-to} BCE`, `${-from}–${-to} ईसा पूर्व`) : p(`${from}–${to}`, `${from}–${to}`));
/** The date of a stop as the card writes it. */
export function whenText(s) {
  const t = s.when || yearText(s.year);
  return s.unsure ? p(`about ${t[0]}`, `लगभग ${t[1]}`) : t;
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "12 March 1930" → [1930, 3, 12], "April 1917" → [1917, 4, null]; null for anything else. */
const dateOf = (s) => { const m = /^(?:(\d{1,2}) )?([A-Z][a-z]+) (\d{4})$/.exec(s || ""), k = m ? MONTHS.indexOf(m[2]) : -1; return k < 0 ? null : [+m[3], k + 1, m[1] ? +m[1] : null]; };
/** The age on a date, both in words as the stops have them; null when one of them is not exact enough. */
export function ageOn(born, date) {
  const b = dateOf(born), d = dateOf(date);
  if (!b || !d || b[2] == null || (b[1] === d[1] && d[2] == null)) return null;
  return d[0] - b[0] - (d[1] < b[1] || (d[1] === b[1] && d[2] < b[2]) ? 1 : 0);
}
/** [{name, url}] of a source: a page of the English Wikipedia by its title, or an address. */
export const sources = (src) => [src].flat().map((s) => (/^https:/.test(s) ? { name: new URL(s).hostname.replace(/^www\./, ""), url: s }
  : { name: `Wikipedia, ${s}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(s.replaceAll(" ", "_")).replaceAll("%2C", ",").replaceAll("%3A", ":")}` }));

/** The life as a story. Each step shows the way from the stop before it. */
export function toStory(life, projection) {
  const at = life.stops.map((s) => { const q = project(projection, ...s.at); return [q.x, q.y]; });
  return {
    id: `life-${life.id}`, icon: life.icon, t: life.name, about: life.about, life, ask: life.ask,
    steps: life.stops.map((s, k) => {
      const [x, y] = at[k], [x0, y0] = at[k - 1] || at[k], pad = 45 + 0.14 * Math.max(Math.abs(x - x0), Math.abs(y - y0)), far = s.away ? ["→ ", "→ "] : ["", ""];
      return { t: s.t, text: s.text, year: s.year, when: whenText(s), src: s.src, near: s.near, away: s.away, stop: at[k], layers: [], resources: false,
        box: [Math.min(x, x0) - pad, Math.min(y, y0) - pad, Math.max(x, x0) + pad, Math.max(y, y0) + pad],
        names: [[far[0] + s.t[0], far[1] + s.t[1], ...s.at, true]] };
    }),
  };
}

/** The stop that stands for a year: the last one not after it. `k`, the one that is open, stays where several share its year. */
export function stopAt(stops, year, k = 0) {
  if (stops[k]?.year === year) return k;
  return Math.max(0, stops.findLastIndex((s) => s.year <= year));
}
/** Where the traveller is in a year, between the stops: {k: the stop behind, f: 0..1 of the way to the next}. */
export function wayAt(stops, year) {
  const k = stopAt(stops, year), next = stops[k + 1];
  return { k, f: next && next.year > stops[k].year ? Math.max(0, Math.min(1, (year - stops[k].year) / (next.year - stops[k].year))) : 0 };
}
