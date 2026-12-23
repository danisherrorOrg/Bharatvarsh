// Prints what the map's names and the toolbar's steps do, for tests/test_map_text_js.py.
import { createLabels, PRIO } from "../../web/js/render/labels.js";
import { districtNamesLayer, districtSpots } from "../../web/js/render/districtNames.js";
import { specialty } from "../../web/js/render/banners.js"; // the module loads without a page
import { DOCK_STEPS } from "../../web/js/ui/dockFit.js";
import { stepsNeeded } from "../../web/js/ui/topbarFit.js";

const ctx = { save() {}, restore() {}, strokeText() {}, fillText() {}, measureText: (t) => ({ width: t.length * 6 }) };
const place = (add) => { const l = createLabels(); add(l); return l.flush(ctx).map((d) => d.text); };
const name = (text, x, prio, soft) => ({ text, x, y: 50, prio, soft, font: "600 11px serif", size: 11 });

const grid = { R: 16, cx: (i) => i * 30, cy: () => 0 };
const spots = districtSpots(grid, [0, 0, 0, 1, -1], [{ name: "Dohad" }, { name: "Jhabua" }, { name: "Too small" }]);
const w = { grid, raw: { county: [0, 0, 0, 1, -1], counties: [{ name: "Dohad" }, { name: "Jhabua" }] } };
const drawnBy = (Rpx, lens) => {
  const got = [];
  districtNamesLayer(w, () => false).draw(ctx, { cssW: 900, cssH: 900 }, w, { Rpx, lens, screen() {}, toScreen: (x, y) => [x, y], labels: { add: (l) => got.push(l.text) } });
  return got;
};
console.log(JSON.stringify({
  spots: spots.map((s) => [s.name, s.x, s.n]),
  soft: place((l) => { l.soften([0, 0, 100, 100]); l.add(name("Hill", 50, 5)); l.add(name("Dohad", 90, 9, true)); }),
  weaker: place((l) => { l.add(name("Dohad", 50, PRIO.DISTRICT, true)); l.add(name("Station", 55, PRIO.STATION)); }),
  farTerrain: drawnBy(10, null), farLens: drawnBy(12, {}), nearTerrain: drawnBy(20, null),
  quiz: districtNamesLayer(w, () => true).visible(),
  steps: [stepsNeeded(DOCK_STEPS.length, () => true), stepsNeeded(DOCK_STEPS.length, (k) => k >= 2)],
  loads: typeof specialty,
}));
