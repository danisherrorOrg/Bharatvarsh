// The memory cards: which are due, by the boxes of Leitner's method (https://en.wikipedia.org/wiki/Leitner_system). A card that was known moves
// one box up and comes back later; one that was not goes back to the first. Kept in this browser only, like app/studyLog.js. No DOM and the
// storage is handed in: tests/test_study_js.py runs it in Node.
import { dayInIndia } from "../../app/studyLog.js";

export const STORE = "bharatvarsh.cards";
/** Days until a card of box 1, 2, … comes back. */
export const WAIT = [0, 1, 3, 7, 14, 30];
const later = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

export function createCards(storage, { now = Date.now } = {}) {
  let mine = null; // for this visit, while the storage does not take it
  const load = () => {
    if (mine) return mine;
    try {
      const d = JSON.parse(storage().getItem(STORE) || "{}"), out = {};
      for (const [k, c] of Object.entries(d)) if (c && c.box >= 1 && c.box < WAIT.length && /^\d{4}-\d\d-\d\d$/.test(c.due)) out[k] = { box: Math.floor(c.box), due: c.due };
      return out;
    } catch { return (mine = {}); }
  };
  const save = (d) => { try { storage().setItem(STORE, JSON.stringify(d)); mine = null; } catch { mine = d; } };
  return {
    /** Of these card ids, those to look at today: seen before and due, the oldest first, then up to `fresh` new ones. */
    due(ids, fresh = 10) {
      const d = load(), day = dayInIndia(now());
      return [...ids.filter((id) => d[id] && d[id].due <= day).sort((a, b) => (d[a].due < d[b].due ? -1 : d[a].due > d[b].due ? 1 : 0)), ...ids.filter((id) => !d[id]).slice(0, fresh)];
    },
    /** Seen before and due today: what is waiting, without the new ones. */
    waiting: (ids) => { const d = load(), day = dayInIndia(now()); return ids.filter((id) => d[id] && d[id].due <= day).length; },
    known: (ids) => { const d = load(); return ids.filter((id) => d[id]?.box >= 3).length; },
    answer(id, ok) {
      const d = load(), box = ok ? Math.min(WAIT.length - 1, (d[id]?.box ?? 0) + 1) : 1;
      d[id] = { box, due: later(dayInIndia(now()), ok ? WAIT[box] : 0) };
      save(d);
      return d[id];
    },
    clear() { mine = null; try { storage().removeItem(STORE); } catch { mine = {}; } },
  };
}
export const cards = createCards(() => globalThis.localStorage);

/** Four answers in an order that is new each time: [{text, right}]. The first answer of a question is the right one. */
export function mixed(answers, rnd = Math.random) {
  const a = answers.map((text, i) => ({ text, right: i === 0 }));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
