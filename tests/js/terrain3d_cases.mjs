// Prints what ext/mountains/terrain3d.js makes of a tiny height grid, for tests/test_terrain3d_js.py.
import { createTerrain, groundColor, rulerStep } from "../../web/js/ext/mountains/terrain3d.js";

// 5 x 5, 1 km apart: a 3,000 m summit in the middle on 1,000 m ground, one corner under the sea.
const h = Array(25).fill(1000);
h[12] = 3000;
h[0] = -50;
const t = createTerrain({ grid: 5, step_km: 1, summit_m: 3010, h });
const m = t.mesh(2);
const v = (az) => t.view(m, { az, tilt: 0.5, scale: 10, cx: 0, cy: 0 });
const far = (az) => { const q = v(az).order[0]; return [Math.floor(q / 4), q % 4]; }; // the first cell drawn
console.log(JSON.stringify({
  stats: t.stats,
  summitZ: m.zs[12], seaZ: m.zs[0], baseZ: m.baseZ,
  facingNorthward: v(0).facing, facingSouthward: v(Math.PI).facing,
  farNorthward: far(0), farSouthward: far(Math.PI),
  snow: groundColor(6000, 0), cliff: groundColor(6000, 1), sea: groundColor(-1, 0),
  steps: [rulerStep(0, 300), rulerStep(0, 2600), rulerStep(3900, 8600)],
}));
