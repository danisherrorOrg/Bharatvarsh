// What was practised on this device: how many answers of each kind were right, the places to look at again, and on how many days
// in a row. The quiz (ext/explore/quiz.js) and the other study pages write to it. It is kept in this browser only (localStorage)
// and never sent anywhere; the pages that show it say so. No DOM, and the storage is handed in, so tests/test_study_log_js.py
// runs it in Node. Where the storage is blocked or full, the log lasts for the visit.
//
//   record({kind, key, name, ok})   one answer. kind: any text ("states", "flashcards" …); key: the place in it, always the same text
//                                   for the same place (a state's code, a peak's id); name: its English name, as the map writes it
//   misses(kind?)                   the places to practise, the last missed first: [{kind, key, name}]. Two right answers in a row take one off
//   stats()                         {byKind: {kind: {seen, right}}, days: the days in a row up to today (or yesterday), today: answers today}
//   clear()                         forget everything
export const STORE = "bharatvarsh.study";
const KEEP = 500; // places to practise, at most: the oldest go first
const DAY = 864e5;
/** The day in India ("2026-12-23") at a time in ms. */
export const dayInIndia = (t = Date.now()) => new Date(t + 5.5 * 36e5).toISOString().slice(0, 10);
const dayBefore = (day) => new Date(Date.parse(day) - DAY).toISOString().slice(0, 10);

const empty = () => ({ v: 1, byKind: {}, misses: [], day: null, run: 0, today: 0 });
const count = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
/** A stored log as text, with whatever is not as it should be left out: a broken one must not stop the page. */
function read(text) {
  let d = null;
  try { d = JSON.parse(text || "null"); } catch { /* broken: begin again */ }
  const out = empty();
  if (!d || typeof d !== "object" || d.v !== 1) return out;
  for (const [k, s] of Object.entries(d.byKind || {})) if (count(s?.seen)) out.byKind[k] = { seen: count(s.seen), right: Math.min(count(s.right), count(s.seen)) };
  if (Array.isArray(d.misses)) out.misses = d.misses.filter((m) => m && typeof m.kind === "string" && typeof m.key === "string" && m.key).map((m) => ({ kind: m.kind, key: m.key, name: String(m.name ?? m.key), ok: m.ok ? 1 : 0 }));
  if (/^\d{4}-\d\d-\d\d$/.test(d.day)) Object.assign(out, { day: d.day, run: count(d.run), today: count(d.today) });
  return out;
}

/** storage: {getItem, setItem, removeItem} or a function that returns it (reading window.localStorage itself can throw); now: () → ms. */
export function createStudyLog(storage, { now = Date.now } = {}) {
  let mine = null; // the log of this visit, while the storage does not take it
  const store = () => (typeof storage === "function" ? storage() : storage);
  const load = () => {
    if (mine) return mine;
    try { return read(store().getItem(STORE)); } catch { return (mine = empty()); }
  };
  const save = (d) => { try { store().setItem(STORE, JSON.stringify(d)); mine = null; } catch { mine = d; } };
  return {
    record({ kind, key, name = null, ok }) {
      if (!kind || key == null || key === "") return;
      kind = String(kind);
      key = String(key);
      const d = load(), day = dayInIndia(now());
      const s = Object.hasOwn(d.byKind, kind) ? d.byKind[kind] : (d.byKind[kind] = { seen: 0, right: 0 });
      s.seen++;
      if (ok) s.right++;
      const k = d.misses.findIndex((m) => m.kind === kind && m.key === key), old = k >= 0 ? d.misses[k] : null;
      if (!ok) {
        if (old) d.misses.splice(k, 1);
        d.misses.push({ kind, key, name: String(name ?? old?.name ?? key), ok: 0 });
        if (d.misses.length > KEEP) d.misses.splice(0, d.misses.length - KEEP);
      } else if (old) old.ok ? d.misses.splice(k, 1) : (old.ok = 1);
      if (d.day !== day) Object.assign(d, { run: d.day === dayBefore(day) ? d.run + 1 : 1, day, today: 0 });
      d.today++;
      save(d);
    },
    misses: (kind = null) => load().misses.filter((m) => kind == null || m.kind === kind).map(({ kind: k, key, name }) => ({ kind: k, key, name })).reverse(),
    stats() {
      const d = load(), day = dayInIndia(now());
      return { byKind: structuredClone(d.byKind), days: d.day === day || d.day === dayBefore(day) ? d.run : 0, today: d.day === day ? d.today : 0 };
    },
    clear() {
      mine = null;
      try { store().removeItem(STORE); } catch { mine = empty(); }
    },
  };
}

/** The log of this browser. */
export const studyLog = createStudyLog(() => globalThis.localStorage);
