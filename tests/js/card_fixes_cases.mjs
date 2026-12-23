// Facts, lists and names that were once wrong on the cards and the map: run by tests/test_card_fixes_js.py.
import { readFileSync } from "node:fs";
globalThis.location = { search: "?lang=hi", href: "http://x/?lang=hi" };
const data = (n) => JSON.parse(readFileSync(new URL(`../../web/data/${n}.json`, import.meta.url)));
const { toHindi, addTexts } = await import("../../web/js/i18n/index.js");
addTexts((await import("../../web/js/i18n/places.hi.js")).SITES_HI);
const { airAt } = await import("../../web/js/app/placeFacts.js");
const { minedIn, minerals, once } = await import("../../web/js/ui/placesHere.js");
const { entriesFrom } = await import("../../web/js/app/searchIndex.js");
const { createWaters } = await import("../../web/js/ext/waters/model.js");
const { createCanals } = await import("../../web/js/ext/waters/canals.js");
const { createLabels } = await import("../../web/js/render/labels.js");

const res = data("resources"), types = new Map(res.types.map((t) => [t.id, t])), world = data("world"), states = new Map(world.states.map((s) => [s.abbr, s.name]));
const entries = entriesFrom(data("search"), { stateName: (a) => states.get(a) || a, resourceType: (id) => types.get(id) || null });
const names = (l) => once(l).map((e) => e.name);
const waters = data("waters"), ganga = createWaters(waters).riverById("river:Ganga"), canals = createCanals(waters);
const ctx = { save() {}, restore() {}, strokeText() {}, fillText() {}, measureText: (t) => ({ width: t.length * 6 }) };
const labels = createLabels();
labels.block([0, 0, 100, 100]);
labels.add({ text: "Krishna", x: 0, y: 0, spots: [[50, 50, 0], [300, 50, 0], [600, 50, 0]], font: "10px x", prio: 1 });
console.log(JSON.stringify({
  air: [0, 5500, 8586].map((m) => Math.round(airAt(m) * 100)),
  stepwell: names([{ id: "a", name: "Rani ki Vav", x: 1, y: 1 }, { id: "b", name: "Rani-ki-Vav (the Queen’s Stepwell) at Patan, Gujarat", kind: "world_heritage", x: 1, y: 1 }]),
  park: names([{ id: "a", name: "Periyar National Park", x: 1, y: 1 }, { id: "b", name: "Periyar National Park & Tiger Reserve", x: 24, y: 4 }]),
  sameId: names([{ id: "Q1", name: "One" }, { id: "Q1", name: "Other" }]),
  apart: names([{ id: "a", name: "Udayagiri", x: 1, y: 1 }, { id: "b", name: "Udayagiri", x: 300, y: 1 }]),
  jharkhand: minerals(entries, res.items, (it) => minedIn(it, "JH", "Jharkhand")).map((g) => [g.group, g.all.map((e) => e.name)]),
  canalIds: entries.filter((e) => e.kind === "canal").every((e) => canals.canals.some((c) => c.id === e.id)),
  ganga: [ganga.arm.length > 0, ganga.parts.every((p) => p[p.length - 1] < 1600)], // no channel of the delta
  spots: labels.flush(ctx).map((l) => l.box[0] > 200 && l.box[0] < 400),
  english: res.items.filter((it) => /no figure is published|Mt proved|thousand t in|MMSCM in|crude oil/.test(it.detail || "") && !toHindi(it.detail)).map((it) => it.detail),
  bar: [toHindi("Farm workers: 18.2 करोड़. Open the report"), toHindi("Search every place on the map and the lenses (/ or Ctrl K)")],
}));
