// Prints what ext/mountains/model.js makes of a tiny mountains.json, for tests/test_mountains_js.py.
import { createMountains, peakMinRpx } from "../../web/js/ext/mountains/model.js";

const peak = (id, x, elev) => ({ id, name: id, elev_m: elev, state: "LA", x, y: 100 });
// 12 great summits far apart, then a lesser one beside the first, then a pass between them.
const m = createMountains({
  peaks: [...Array.from({ length: 12 }, (_, k) => peak(`P${k}`, 1000 * k, 8000 - k)), peak("Beside", 3, 4000)],
  passes: [{ id: "Gap", name: "Gap", elev_m: 5000, state: "LA", x: 500, y: 100 }],
  ranges: [{ name: "R", kind: "range", x: 1, y: 1, angle: 0, length_km: 100 }],
});
const ids = (list) => list.map((p) => p.id);
const R = 16, size = 12;
console.log(JSON.stringify({
  far: ids(m.shownAt(4, R, size)),
  passClose: ids(m.shownAt(9, R, size)).includes("Gap"),
  besideFar: ids(m.shownAt(12, R, size)).includes("Beside"),
  besideClose: ids(m.shownAt(200, R, size)).includes("Beside"),
  hit: m.at(500.5, 100, 9, R, size)?.id ?? null,
  miss: m.at(560, 100, 9, R, size)?.id ?? null,
  zoom: [0, 12, 40, 120, 300].map(peakMinRpx),
  ranges: m.ranges.length,
}));
