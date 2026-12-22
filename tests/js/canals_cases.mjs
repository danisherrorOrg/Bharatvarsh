// Prints what ext/waters/canals.js makes of a tiny waters.json, for tests/test_canals_js.py.
import { createCanals } from "../../web/js/ext/waters/canals.js";

const m = createCanals({
  unit: 1,
  canals: [{ name: "Long Canal", length_km: 400, parts: [[0, 0, 100, 0]] }, { name: "Short Canal", length_km: 30, parts: [[0, 50, 10, 0]] }],
  falls: [{ id: "n1", name: "High Falls", height_m: 250, x: 200, y: 200, state: "KA", wikidata: "Q1" },
          { id: "n2", name: "Nameless Drop", height_m: null, x: 300, y: 300, state: "KA", wikidata: null }],
});
console.log(JSON.stringify({
  canalMinRpx: m.canals.map((c) => c.minRpx), bbox: m.canals[0].bbox,
  nearFar: m.canalNear(5, 50.5, 2, 4)?.name ?? null, nearClose: m.canalNear(5, 50.5, 2, 40)?.name ?? null,
  fallsAt8: m.fallsAt(8, 16, 14).map((f) => f.id), fallsAt7: m.fallsAt(7, 16, 14).map((f) => f.id),
}));
