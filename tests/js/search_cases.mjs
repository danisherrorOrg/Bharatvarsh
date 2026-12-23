// Search entries from search.json, and the label placer, for tests/test_search_js.py.
import { readFileSync } from "node:fs";
import { KINDS, entriesFrom, pickPlace } from "../../web/js/app/searchIndex.js";
import { createLabels, weight } from "../../web/js/render/labels.js";

const web = new URL("../../web/data/", import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, web)));
const index = read("search.json"), types = new Map(read("resources.json").types.map((t) => [t.id, t]));
const counties = read("world.json").counties;
const all = entriesFrom(index, { stateName: (a) => `<${a}>`, resourceType: (id) => types.get(id) || null, districtName: (k) => counties[k].name });
const by = (n) => all.filter((e) => e.name === n).map(({ kind, sub, layer, toggle }) => ({ kind, sub, layer, toggle }));

const calls = [];
const app = {
  ui: { setMapToggle: (id, on) => calls.push(["toggle", id, on]) }, setShowResources: (on) => calls.push(["resources", on]),
  flyTo: (x, y, s) => calls.push(["fly", s]), fitBounds: () => calls.push(["fit"]), openSite: (l, id) => calls.push(["card", l, id]),
  pickers: { animal: (id) => calls.push(["animal", id]) }, w: { raw: { width: 4000, height: 4000 } },
};
for (const n of ["Taj Mahal", "Ganga", "Tiger", "Kochi Refinery"]) pickPlace(app, all.find((e) => e.name === n));

// A canvas that measures 6 px a letter and records what is written.
const ctx = () => {
  const out = [];
  return { out, save() {}, restore() {}, translate() {}, rotate() {}, strokeText() {}, measureText: (t) => ({ width: t.length * 6 }), fillText: (t) => out.push(t) };
};
const place = (list, blocks = []) => {
  const l = createLabels(), c = ctx();
  for (const b of blocks) l.block(...b);
  for (const x of list) l.add(x);
  l.flush(c);
  return c.out;
};

console.log(JSON.stringify({
  rows: index.rows.length, entries: all.length,
  unknown: [...new Set(index.rows.map((r) => r[0]))].filter((k) => !KINDS[k] && !types.has(k.replace(/^r:/, ""))),
  districts: ["Lotus Temple", "Raigad Fort", "Anamudi"].map((n) => all.find((e) => e.name === n && e.kind !== "monument").district),
  weights: all.every((e) => e.weight >= 0 && e.weight <= 1),
  taj: by("Taj Mahal"), delhi: all.find((e) => e.code === "DEL" && e.kind === "airport")?.name, station: all.find((e) => e.code === "NDLS")?.name, calls,
  labels: {
    important: place([{ text: "small", x: 50, y: 50, prio: 1 }, { text: "BIG", x: 55, y: 52, prio: 9 }]),
    apart: place([{ text: "one", x: 50, y: 50, prio: 1 }, { text: "two", x: 50, y: 90, prio: 1 }]),
    twice: place([{ text: "Jaipur", x: 50, y: 50, prio: 5 }, { text: "Jaipur", x: 50, y: 90, prio: 1 }]),
    river: place([{ text: "Ganga", x: 50, y: 50, prio: 5, once: false }, { text: "Ganga", x: 50, y: 90, prio: 1, once: false }]),
    banner: place([{ text: "Jaipur", x: 50, y: 90, prio: 5 }, { text: "Fort", x: 40, y: 45, prio: 5 }], [[[0, 30, 100, 60], "Jaipur"]]),
  },
  weight: [weight(0, 100), weight(100, 100), weight(1e9, 100)],
}));
