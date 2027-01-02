// The chapters of Study, its memory cards and the physical divisions, for tests/test_study_js.py.
import { readFileSync, readdirSync } from "node:fs";
import { helpers } from "../../web/js/ext/explore/storyData.js";
import { CHAPTERS } from "../../web/js/ext/study/chapters.js";
import { CLASSES, classOf, lensesOf, QUIZZES } from "../../web/js/ext/study/classes.js";
import { createCards, mixed } from "../../web/js/ext/study/cards.js";
import { CUTS, LOOKS } from "../../web/js/ext/india3d/content.js";
import { hasIcon } from "../../web/js/icons.js";
import { project } from "../../web/js/ext/live/model.js";
import { prepareWorld } from "../../web/js/world.js";
import { regionItems } from "../../web/js/app/regionCards.js";
import { cellsOf, DIVISIONS, divisions } from "../../web/js/app/physio.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../../web/data/${f}.json`, import.meta.url)));
const raw = read("world"), states = read("states"), search = read("search"), lenses = [...read("lenses").lenses, read("floods").lens, { id: "divisions", values: [] }];
const w = prepareWorld(raw, []), lensIds = new Set(lenses.map((l) => l.id));
const h = helpers({ w, data: { states }, lensById: new Map(lenses.map((l) => [l.id, l])) });
const LAYERS = ["capitals", "towns", "heritage", "wonders", "roads", "rail", "stations", "metro", "airports", "ports", "harbours", "waters", "dams", "mountains", "passes", "forests", "protected", "ramsar", "wildlife", "zoos",
  "mine-iron", "mine-coal", "mine-bauxite", "mine-manganese", "mine-metals", "mine-oil", "plants"];

const bad = [], files = readdirSync(new URL("../../web/js/ext/study/chapters/", import.meta.url)).map((f) => f.replace(".js", "")).sort();
const figures = (t) => (t.match(/\d[\d,.–]*\d|\d/g) || []).map((x) => x.replace(/,/g, "")).sort().join(" ");
/** Both languages are there, and give the same figures. */
function pair(at, p, name = false) {
  if (!Array.isArray(p) || p.length !== 2 || p.some((t) => typeof t !== "string" || !t.trim() || /NaN|undefined|null|Infinity/.test(t))) return bad.push(`${at}: ${JSON.stringify(p)}`);
  if (!name && !/[\u0900-\u097F]/.test(p[1])) bad.push(`${at}: no Hindi: ${p[1]}`);
  if (/[\u0900-\u097F]/.test(p[0])) bad.push(`${at}: Hindi in the English`);
  if (figures(p[0]) !== figures(p[1])) bad.push(`${at}: the two languages give different figures: ${figures(p[0])} | ${figures(p[1])}`);
}
for (const c of CHAPTERS) {
  pair(`${c.id} title`, c.t); pair(`${c.id} about`, c.about);
  if (!hasIcon(c.icon)) bad.push(`${c.id}: no icon ${c.icon}`);
  if (c.steps.length < 4 || c.steps.length > 9) bad.push(`${c.id}: ${c.steps.length} steps`);
  if (c.terms.length < 5) bad.push(`${c.id}: ${c.terms.length} cards`);
  if (c.ask.length < 5) bad.push(`${c.id}: ${c.ask.length} questions`);
  for (const s of c.steps) {
    const at = `${c.id}: ${s.t[0]}`;
    pair(at, s.t); pair(at, typeof s.text === "function" ? s.text(h) : s.text);
    for (const k of s.keep || []) pair(at, k);
    if (!s.home && !s.at && !s.circuit) bad.push(`${at}: the map does not move`);
    if (s.at && !(s.at.length === 3 && s.at[0] > 0 && s.at[0] < raw.width && s.at[1] > 0 && s.at[1] < raw.height && s.at[2] > 0.2 && s.at[2] < 12)) bad.push(`${at}: at ${s.at}`);
    if (s.site) {
      const row = search.rows.find((r) => r[1] === s.site[1]);
      if (!row) bad.push(`${at}: no site ${s.site[1]}`);
      else if (Math.hypot(row[5] - s.at[0], row[6] - s.at[1]) > 60) bad.push(`${at}: the map goes elsewhere`);
    }
    for (const l of [s.lens, s.lens2]) if (l && !lensIds.has(l)) bad.push(`${at}: no lens ${l}`);
    for (const l of s.layers || []) if (!LAYERS.includes(l)) bad.push(`${at}: no switch ${l}`);
    if (s.mark && !regionItems(raw.projection).some((r) => r.id === s.mark)) bad.push(`${at}: no line ${s.mark}`);
    for (const n of s.names || []) pair(`${at}: ${n[0]}`, n.slice(0, 2));
    for (const [lon, lat] of [...(s.names || []).map((n) => n.slice(2)), ...(s.arrows || []).flat()]) {
      const q = project(raw.projection, lon, lat);
      if (!(q.x > -400 && q.x < raw.width + 400 && q.y > -400 && q.y < raw.height + 400)) bad.push(`${at}: ${lon}, ${lat} is far off the map`);
    }
    const v = s.see3d;
    if (v && !(v.mode === "land" ? (!v.look || LOOKS.some((x) => x.id === v.look)) && (!v.section || CUTS.some((x) => x.id === v.section)) : v.mode === "figures" && lensIds.has(v.lens))) bad.push(`${at}: 3D ${JSON.stringify(v)}`);
    if (s.drift !== undefined && !(s.drift >= 0 && s.drift <= read("gondwana").ages.at(-1))) bad.push(`${at}: no age ${s.drift}`);
    if (s.world && !read("india_world").measures.some((m) => m.key === s.world)) bad.push(`${at}: no measure ${s.world}`);
    if (!s.src?.length || !s.src.every((u) => /^https:\/\/\S+$/.test(u))) bad.push(`${at}: no source`);
  }
  for (const t of c.terms) { pair(`${c.id} card`, t.t); pair(`${c.id} card ${t.t[0]}`, t.d); }
  for (const q of c.ask) {
    pair(`${c.id} question`, q.q); pair(`${c.id}: ${q.q[0]}`, q.why);
    if (q.a.length !== 4 || new Set(q.a.map((a) => a[0])).size !== 4 || new Set(q.a.map((a) => a[1])).size !== 4) bad.push(`${c.id}: ${q.q[0]}: not four answers`);
    q.a.forEach((a) => pair(`${c.id}: ${q.q[0]}`, a, /^[\d\s.,%–]+$/.test(a[0])));
  }
}

// The classes: everything a chapter of the school books is matched with is there.
const all = new Set([...lensIds, ...["more_lenses", "nearest", "newer", "nfhs6"].flatMap((f) => read(f).lenses.map((l) => l.id)), read("landslides").lens.id]);
const quizzes = readFileSync(new URL("../../web/js/ext/explore/quiz.js", import.meta.url), "utf8"), explore = readFileSync(new URL("../../web/js/ext/explore/index.js", import.meta.url), "utf8");
for (const c of CLASSES) {
  const at = `class ${c.n}`;
  if (c.src.length < 2 || !c.src.every((u) => /^https:\/\/\S+$/.test(u))) bad.push(`${at}: fewer than two sources`);
  if (c.left) pair(at, c.left);
  for (const q of c.quiz) { if (!QUIZZES[q] || !quizzes.includes(`["${q}", `)) bad.push(`${at}: no quiz ${q}`); else pair(`${at}: ${q}`, QUIZZES[q]); }
  for (const b of c.books) {
    const nrs = b.chapters.map((x) => x[0]);
    if (nrs.some((n, i) => i && n <= nrs[i - 1])) bad.push(`${at}: ${b.name}: the chapters are not in order`);
    for (const [, title, has] of b.chapters) for (const x of has) {
      if (x.t) pair(`${at}: ${title}`, x.t);
      const k = x.kind === "lesson" && CHAPTERS.find((y) => y.id === x.id);
      if (!{ lens: () => all.has(x.id), lesson: () => k && x.step <= k.steps.length, layers: () => x.layers.length && x.layers.every((l) => LAYERS.includes(l)),
        open: () => explore.includes(`{ id: "${x.part}", `) && (x.part !== "world" || read("india_world").measures.some((m) => m.key === x.what)) }[x.kind]()) bad.push(`${at}: ${title}: ${JSON.stringify(x)}`);
    }
  }
}
const classes = { numbers: CLASSES.map((c) => c.n), of: [classOf("class9")?.n, classOf("12")?.n, classOf("class5"), classOf("")], lenses: CLASSES.map((c) => lensesOf(c).filter((id) => !["divisions", "main_crop"].includes(id)).length) };

// Memory cards over some days.
const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
let now = Date.parse("2026-01-01T06:00:00Z");
const cards = createCards(() => storage, { now: () => now }), ids = ["a", "b", "c"];
const out = { first: cards.due(ids, 2) };
cards.answer("a", true); cards.answer("b", false);
out.sameDay = cards.due(ids);
now += 864e5;
out.nextDay = cards.due(ids); out.waiting = cards.waiting(ids);
cards.answer("a", true); cards.answer("a", true);
out.box = cards.answer("a", true).box; out.known = cards.known(ids);
store.set("bharatvarsh.cards", "{broken");
out.broken = cards.due(ids).length;
const blocked = createCards(() => { throw new Error("blocked"); }, { now: () => now });
blocked.answer("a", false);
out.blocked = blocked.waiting(ids);
out.mixed = mixed(["r", "x", "y", "z"], () => 0.4).filter((a) => a.right).map((a) => a.text);

const d = divisions(w), share = DIVISIONS.map((_, k) => d.filter((x) => x === k).length), at = (name, code) => {
  const k = raw.counties.findIndex((c) => c.name === name), n = {};
  raw.county.forEach((c, i) => { if (k >= 0 && c === k) n[DIVISIONS[d[i]].id] = (n[DIVISIONS[d[i]].id] || 0) + 1; });
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};
console.log(JSON.stringify({ bad, classes, ids: CHAPTERS.map((c) => c.id), files, cards: out, share, outside: d.filter((x, i) => raw.owner[i] < 0 && x != null).length, none: d.filter((x, i) => raw.owner[i] >= 0 && x == null).length,
  districts: Object.fromEntries(["Shimla", "Patna", "Ludhiana", "Jaisalmer", "Pune", "Nagpur", "Ranchi", "East Khasi Hills", "Nicobars", "Puri", "Alappuzha", "Leh(Ladakh)"].map((n) => [n, at(n)])),
  regions: ["Indo-Gangetic Plain", "Thar Desert", "Himalayas"].map((n) => cellsOf(w, n).length > 100), ring: cellsOf(w, "Malwa") }));
