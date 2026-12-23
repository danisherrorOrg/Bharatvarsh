// The names of the districts, small, on their own hexes: so that a neighbour can be found by name. They give way to every
// other name on the terrain; with a lens on, which colours districts and hides most other names, they come earlier.
import { LABEL_FONT } from "../world.js";
import { PRIO } from "./labels.js";
import { placeName } from "../i18n/index.js";

const PX = 11;
const FROM = { lens: 9, terrain: 16 }; // hex radius (css px) from which they are written

/** Where each district's name goes: [{name, x, y, n}] in map km, n = its hexes; x, y the hex nearest to their middle. */
export function districtSpots(grid, county, counties) {
  const cells = new Map();
  county.forEach((k, i) => { if (k >= 0) cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); });
  return [...cells].filter(([k]) => counties[k]?.name).map(([k, list]) => {
    const mx = list.reduce((a, i) => a + grid.cx(i), 0) / list.length, my = list.reduce((a, i) => a + grid.cy(i), 0) / list.length;
    const d = (i) => Math.hypot(grid.cx(i) - mx, grid.cy(i) - my);
    const at = list.reduce((a, i) => (d(i) < d(a) ? i : a));
    return { name: counties[k].name, x: grid.cx(at), y: grid.cy(at), n: list.length };
  });
}

/** quiet(): true while no name may show (the quiz asks for them). */
export function districtNamesLayer(w, quiet) {
  let spots = null;
  return {
    id: "district-names", z: 84, minRpx: FROM.lens, snapshot: true,
    visible: () => !quiet(),
    draw(ctx, vp, _w, o) {
      if (o.Rpx < (o.lens ? FROM.lens : FROM.terrain)) return;
      spots ??= districtSpots(w.grid, w.raw.county, w.raw.counties);
      o.screen();
      ctx.font = `600 ${PX}px ${LABEL_FONT}`;
      for (const s of spots) {
        const [x, y] = o.toScreen(s.x, s.y);
        if (x < -80 || y < -20 || x > vp.cssW + 80 || y > vp.cssH + 20) continue;
        // A name much wider than its district would read as its neighbour's.
        if (ctx.measureText(placeName(s.name)).width > Math.sqrt(s.n) * o.Rpx * 1.75 * 1.3) continue;
        o.labels.add({ text: s.name, x, y, size: PX, font: `600 ${PX}px ${LABEL_FONT}`, fill: "#fffaf0", stroke: "rgba(20,16,10,.8)",
          prio: (o.lens ? PRIO.DISTRICT_LENS : PRIO.DISTRICT) + Math.min(5, s.n / 10), soft: true });
      }
    },
  };
}
