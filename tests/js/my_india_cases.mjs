// web/js/ext/myIndia/{model,sets,picture}.js on the real files of web/data, run by tests/test_my_india_js.py.
import { readFileSync } from "node:fs";
import { createMarks, partOf, PART_NAMES, reckon, STORE } from "../../web/js/ext/myIndia/model.js";
import { buildSets } from "../../web/js/ext/myIndia/sets.js";
import { ringsOf } from "../../web/js/ext/myIndia/picture.js";
import { TIGER_RESERVES } from "../../web/js/ext/nature/tigerReserves.js";

const file = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url), "utf8"));
const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = v; }, removeItem: (k) => { delete o[k]; } });
const out = {};

// --- keeping
const s = store(), a = createMarks(() => s), b = createMarks(() => s);
a.add({ k: "city:1", n: "One", s: "MH", x: 1.23456, y: 2, extra: "no" });
b.add({ k: "city:2", n: "Two" });
a.add({ k: "city:1", n: "One" }); // twice is once; the other tab's mark stays
out.kept = JSON.parse(s.o[STORE]).been;
a.remove(["city:1", "city:2"]);
out.removed = STORE in s.o;
const blocked = createMarks(() => { throw new Error("blocked"); });
blocked.add({ k: "city:1", n: "One" });
out.blocked = [blocked.list().length, blocked.kept];
out.broken = ["{", "[]", '{"v":2,"been":[]}', '{"v":1,"been":[null,{"k":5},{"k":"nokey"},{"k":"a:1","s":"<b>"}]}'].map((t) => createMarks(() => store({ [STORE]: t })).list());

// --- the sets
const names = ["states", "cities", "wonders", "heritage", "nature", "towns"], data = Object.fromEntries(names.map((n) => [n, file(n)])), world = file("world");
const sets = buildSets(data, world.projection), set = (id) => sets.find((x) => x.id === id).items;
out.sizes = Object.fromEntries(sets.map((x) => [x.id, x.items.length]));
out.noState = sets.flatMap((x) => x.items.filter((p) => !/^[A-Z]{2}$/.test(p.s)).map((p) => p.k));
out.noPlace = sets.filter((x) => x.id !== "states").flatMap((x) => x.items.filter((p) => !(p.x > 0 && p.y > 0)).map((p) => p.k));
out.twice = sets.flatMap((x) => x.items.map((p) => p.k).filter((k, i, l) => l.indexOf(k) !== i));
out.waiting = buildSets({ states: data.states, cities: data.cities }, world.projection).filter((x) => !x.items).map((x) => x.id);
out.chandigarh = set("capitals").filter((c) => c.n === "Chandigarh").map((c) => [c.s, c.sub.length]);

// --- what one mark counts for
const wonders = data.wonders.wonders, look = (mark) => {
  const r = reckon([mark], wonders);
  return sets.flatMap((x) => x.items.filter((p) => { const { own, via } = r.look(p); return own.length || via.length; }).map((p) => `${x.id}/${p.n}`));
};
const of = (d, cols, rows, id) => { const r = d[rows].find((x) => x[0] === id); return Object.fromEntries(d[cols].map((c, i) => [c, r[i]])); };
const heritage = (id) => { const h = of(data.heritage, "columns", "sites", id); return { k: `heritage:${id}`, n: h.name, s: h.state, x: h.x, y: h.y, w: h.whs ? 1 : undefined }; };
const city = (n) => set("cities").find((c) => c.n === n);
out.counts = {
  amber: look(heritage("Q456817")), taj: look(heritage("Q9141")), fatehpur: look(heritage("Q179046")), delhiJantar: look(heritage("Q2045115")), kedarnath: look(heritage("Q866014")),
  delhi: look(city("Delhi")), shimla: look(city("Shimla")), vijayawada: look(city("Vijayawada")), newDelhi: look(set("capitals").find((c) => c.n === "New Delhi")),
  kaziranga: look({ k: "wildlife:x", n: "Kaziranga National Park", s: "AS", x: 1, y: 1 }), river: look({ k: "lakes:river:Ganga", n: "Ganga" }), state: look({ k: "state:GA", n: "Goa", s: "GA" }),
};
// Two things of one list with one name are two places.
out.twins = reckon([{ k: "heritage:A", n: "Jama Masjid", x: 1, y: 1 }], []).look({ k: "heritage:B", n: "Jama Masjid", x: 2, y: 1 }).own.length;
// Every name of a part is on the map, and every site it belongs to.
const h = data.heritage.sites.map((r) => r[1]), n = data.nature.areas.map((r) => r[1]), t = file("transport").stations.map((r) => r[1]), known = new Map();
for (const x of [...h, ...n, ...t, "Kalka–Shimla Railway", "Nilgiri Mountain Railway"]) known.set(x, (known.get(x) || 0) + 1);
out.parts = Object.entries(PART_NAMES).flatMap(([id, l]) => [...(wonders.some((w) => w.id === id) ? [] : [id]), ...l.filter((x) => known.get(x) !== 1)]);
// The cards that say World Heritage and are a part of none of the sites here.
out.orphans = data.heritage.sites.map((r) => heritage(r[0])).filter((m) => m.w && !partOf(m, wonders).length).map((m) => m.n);
out.tigers = set("tigers").filter((x) => !Object.values(TIGER_RESERVES).some(([r]) => r === x.n)).length;

// --- the picture: a state's borders close
const o = file("outlines"), lines = o.lines.map(([p, q, flat]) => { const pts = []; for (let i = 0, x = 0, y = 0; i < flat.length; i += 2) pts.push([(x += flat[i]) * o.unit_km, (y += flat[i + 1]) * o.unit_km]); return { p, q, pts }; });
const stateOf = (k) => (k < 0 ? null : world.counties[k].state);
out.open = world.states.flatMap((st) => ringsOf(lines.filter((l) => (stateOf(l.p) === st.code) !== (stateOf(l.q) === st.code)).map((l) => l.pts)).filter((r) => Math.hypot(r[0][0] - r.at(-1)[0], r[0][1] - r.at(-1)[1]) > 0.02).map(() => st.code));
console.log(JSON.stringify(out));
