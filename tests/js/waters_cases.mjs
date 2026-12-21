// Prints what ext/waters/model.js makes of a tiny waters.json, for tests/test_waters_js.py.
import { createWaters, decodeLine, riverMinRpx } from "../../web/js/ext/waters/model.js";

const square = (x, y, d) => [x, y, d, 0, 0, d, -d, 0];
const m = createWaters({
  unit: 0.5,
  lake_columns: ["id", "name", "kind", "area_km2", "volume_mcm", "depth_m", "elev_m", "state", "x", "y", "rings"],
  lakes: [
    [1, "Big", "lake", 100, null, null, null, "TS", 52, 52, [square(100, 100, 20), square(108, 108, 4)]],
    [2, null, "unknown", 0.25, null, null, null, "TS", 80.25, 80.25, [square(160, 160, 1)]],
  ],
  dams: [
    { id: "Q1", name: "Great", x: 50, y: 50, lake: 1 }, { id: "Q2", name: "Beside it", x: 51, y: 50, lake: null },
  ],
  rivers: [
    { name: "Long", length_km: 900, rank: 4, parts: [[0, 0, 400, 0], [500, 0, 20, 0]] },
    { name: "Short", length_km: 10, rank: 10, parts: [[0, 20, 40, 0]] },
    { name: null, length_km: null, rank: 10, parts: [[0, 60, 40, 0]] },
  ],
});
const id = (l) => l?.id ?? null, name = (r) => r?.name ?? null;
console.log(JSON.stringify({
  decode: decodeLine([2, 4, -1, 3], 0.5),
  inLake: id(m.lakeAt(51, 51)),
  onIsland: id(m.lakeAt(55, 55)),
  outside: id(m.lakeAt(70, 70, 3)),
  nearTiny: id(m.lakeAt(81.5, 80.25, 2)),
  acrossBucket: name(m.riverAt(100, -1, 2, 30)),
  tooFar: name(m.riverAt(100, 5, 2, 30)),
  smallHiddenFarOut: name(m.riverAt(5, 10, 2, 5)),
  smallShownClose: name(m.riverAt(5, 10, 2, 30)),
  unnamed: name(m.riverAt(5, 30, 2, 30)),
  damLake: id(m.dams[0].water),
  damsFar: m.damsAt(8, 16, 12).map((d) => d.id),
  damsClose: m.damsAt(90, 16, 5).map((d) => d.id),
  damsTooFar: m.damsAt(5, 16, 12).length,
  parts: m.riverList.length,
  zoom: [3, 6, 7, 8, 9, 10].map(riverMinRpx),
}));
