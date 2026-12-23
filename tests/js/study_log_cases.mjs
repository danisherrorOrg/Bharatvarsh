// The study log (web/js/app/studyLog.js), for tests/test_study_log_js.py.
import { createStudyLog, dayInIndia, STORE } from "../../web/js/app/studyLog.js";

const memory = (start = null) => { const m = new Map(start == null ? [] : [[STORE, start]]); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
let t = Date.parse("2026-12-23T10:00:00+05:30");
const now = () => t, day = 864e5, store = memory(), log = createStudyLog(store, { now });
const say = (kind, key, ok) => log.record({ kind, key, name: `N ${key}`, ok });
const out = { empty: [log.stats(), log.misses()] };
say("states", "GA", false); say("peaks", "K2", false); say("states", "KL", true); say("states", "GA", true);
out.once = log.misses().map((m) => m.key); // one right answer is not enough
out.kind = log.misses("states");
out.first = log.stats();
say("states", "GA", false); say("states", "GA", true); say("states", "GA", true); // missed again: two in a row from there
out.dropped = log.misses().map((m) => m.key);
t += day; say("flashcards", "constructor", true);
out.second = [log.stats().days, log.stats().today];
t += day; out.nextMorning = [log.stats().days, log.stats().today]; // yesterday's row is still going
t += day; out.gap = log.stats().days;
say("states", "GA", true); out.again = log.stats().days;
out.other = createStudyLog(store, { now }).stats().byKind; // another page of the same browser
log.clear(); out.cleared = [log.stats(), log.misses()];
const blocked = createStudyLog(() => { throw new Error("SecurityError"); }, { now });
blocked.record({ kind: "states", key: "GA", ok: false }); out.blocked = [blocked.stats().today, blocked.misses()]; blocked.clear(); out.blockedCleared = blocked.stats().today;
out.broken = ["{", "[]", "null", '{"v":1,"byKind":5,"misses":[null,{"kind":"a"}],"day":7}', '{"v":9}'].map((s) => { const l = createStudyLog(memory(s), { now }); l.record({ kind: "a", key: "b", ok: false }); return [l.stats().byKind.a.seen, l.misses().length]; });
const many = createStudyLog(memory(), { now }); for (let i = 0; i < 520; i++) many.record({ kind: "a", key: i, ok: false });
out.many = [many.misses().length, many.misses()[0].key];
out.midnight = ["2026-12-23T18:29:00Z", "2026-12-23T18:31:00Z"].map((s) => dayInIndia(Date.parse(s)));
console.log(JSON.stringify(out));
