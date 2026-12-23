// Prints what ext/nature/model.js makes of a tiny nature.json, for tests/test_nature_js.py.
import { createNature, thin } from "../../web/js/ext/nature/model.js";

// unit 1 km: a 100 km square reserve with a 20 km square park inside it, a forest beside them, two zoos and a park.
const sq = (x, y, s) => [x, y, s, 0, 0, s, -s, 0];
const m = createNature({
  unit: 1,
  area_columns: ["id", "name", "kind", "area_km2", "state", "x", "y", "wikidata", "animals", "rings"],
  areas: [["r1", "Big Reserve", "tiger_reserve", 10000, "MP", 50, 50, null, ["tiger", "dhole"], [sq(0, 0, 100)]],
          ["w2", "Small Park", "national_park", 400, "MP", 50, 50, null, ["tiger"], [sq(40, 40, 20)]]],
  forest_columns: ["id", "name", "reserved", "area_km2", "state", "x", "y", "rings"],
  forests: [["w3", "Side Forest", true, 100, "MP", 205, 5, [sq(200, 0, 10)]]],
  animals: [{ id: "tiger", name: "Tiger", sign: "🐅", records: 5, areas: 2, cells: [[50, 50, 5]] },
            { id: "dhole", name: "Dhole", sign: "🐺", records: 1, areas: 1, cells: [[10, 10, 1]] }],
  zoos: [{ id: "a", name: "Zoo A", kind: "zoo", x: 500, y: 500 }, { id: "b", name: "Zoo B", kind: "zoo", x: 503, y: 500 },
         { id: "c", name: "Park C", kind: "park", x: 600, y: 600 }],
});
const ids = (list) => list.map((x) => x.id);
const R = 16, size = 16;
const { TIGER_RESERVES, RESERVES_HI } = await import("../../web/js/ext/nature/tigerReserves.js");
const { HOMES, seenText } = await import("../../web/js/ext/nature/homes.js");
const { readFileSync } = await import("node:fs");
const real = JSON.parse(readFileSync(new URL("../../web/data/nature.json", import.meta.url)));
const areaNames = new Set(real.areas.map((a) => a[1])), animalIds = new Set(real.animals.map((a) => a.id));
console.log(JSON.stringify({
  reservesMissing: Object.entries(TIGER_RESERVES).flatMap(([n, [r]]) => [...(areaNames.has(n) ? [] : [n]), ...(RESERVES_HI[r] ? [] : [r])]),
  homesMissing: Object.entries(HOMES).flatMap(([id, l]) => [...(animalIds.has(id) ? [] : [id]), ...l.filter((n) => !areaNames.has(n))]),
  seen: [0, 1, 3].map(seenText),
  areasAtPark: ids(m.areasAt(50, 50)),
  areasAtEdge: ids(m.areasAt(5, 5)),
  areasOutside: ids(m.areasAt(150, 50)),
  forest: m.forestAt(205, 5)?.id ?? null,
  noForest: m.forestAt(50, 50)?.id ?? null,
  animalsOfPark: m.areas[1].animals.map((a) => a.id),
  signsFar: ids(m.signsAt(1, R, size)),
  signsClose: ids(m.signsAt(40, R, size)),
  zoosFar: ids(m.zoosAt(9, R, size)),
  zoosClose: ids(m.zoosAt(400, R, size)),
  nearest: m.nearest(m.zoos, 501, 500, 5)?.id ?? null,
  thinKeepsFirst: ids(thin([{ id: 1, x: 0, y: 0 }, { id: 2, x: 1, y: 0 }], 4, R, size)),
}));
