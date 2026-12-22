// Prints what ext/towns/model.js makes of a tiny towns.json, for tests/test_towns_js.py.
import { createTowns } from "../../web/js/ext/towns/model.js";

const m = createTowns({
  columns: ["id", "name", "population", "state", "x", "y"],
  towns: [[1, "Big", 90000, "MP", 100, 100], [2, "Small", 16000, "MP", 101, 100], [3, "Unknown", null, "MP", 300, 300]],
});
const ids = (list) => list.map((t) => t.id);
console.log(JSON.stringify({
  far: ids(m.at(10, 16, 70)), mid: ids(m.at(40, 16, 70)), close: ids(m.at(2000, 16, 70)),
  minRpx: m.towns.map((t) => t.minRpx), nearest: m.nearest(m.towns, 300.5, 300, 2)?.name ?? null,
}));
