// The facts of a card (web/js/app/placeFacts.js), on small made-up lists. Prints JSON for tests/test_place_facts_js.py.
import { fromCity, placeFacts, rankOf } from "../../web/js/app/placeFacts.js";
import { readFileSync } from "node:fs";

const { projection } = JSON.parse(readFileSync(new URL("../../web/data/world.json", import.meta.url)));
const dam = (id, height_m, state = "OD", river = null) => ({ id, name: id, height_m, length_m: null, state, river, x: 2000, y: 1900, water: null });
const dams = [dam("A", 145, "OD", "Mahanadi"), dam("B", 60, "OD", "Mahanadi"), dam("C", null), dam("D", 200, "UK"), dam("E", 50)];
const cities = [{ id: "1", name: "Near", x: 2000, y: 1950, population: 5 }, { id: "2", name: "Far", x: 2500, y: 1900, population: 9 }];
const c = { state: (a) => ({ OD: "Odisha", UK: "Uttarakhand" })[a], cities, projection, year: 2026, data: {}, waters: { dams, lakes: [], rivers: [] } };
console.log(JSON.stringify({
  rank: rankOf(dams, (d) => d.height_m, dams[0]),
  unknown: rankOf(dams, (d) => d.height_m, dams[2]),
  alone: rankOf([dams[0]], (d) => d.height_m, dams[0]),
  dam: placeFacts("dams", { kind: "dam", data: dams[0] }, c),
  noHeight: placeFacts("dams", { kind: "dam", data: dams[2] }, c),
  north: fromCity(cities, projection, 2000, 1900),
  tooNear: fromCity(cities, projection, 2000, 1949),
  notLoaded: placeFacts("peaks", { kind: "peak", data: { id: "P", x: 2000, y: 1900, elev_m: 900, state: "OD" } }, c).length,
  noSuchLayer: placeFacts("nothing", { id: "x" }, c),
}));
