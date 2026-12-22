// The towns model: decodes towns.json (docs/DATA_CONTRACTS.md) and answers "which towns are drawn at this zoom". No drawing
// and no DOM, so tests/test_towns_js.py runs it in Node.
//
//   createTowns(data) → {towns, at(Rpx, R, size), nearest(list, x, y, padKm)}
//   town: {id, name, population (null when unknown), state, x, y, minRpx}     (biggest first)
import { thin } from "../nature/model.js";

/** From which hex radius (css px) a town is drawn: the bigger ones from farther out. */
export const townMinRpx = (pop) => (pop >= 75_000 ? 10 : pop >= 40_000 ? 16 : pop >= 25_000 ? 24 : 32);

export function createTowns(data) {
  const col = Object.fromEntries((data.columns || []).map((c, k) => [c, k]));
  const towns = (data.towns || []).map((r) => {
    const t = Object.fromEntries(Object.entries(col).map(([c, k]) => [c, r[k]]));
    return { ...t, minRpx: townMinRpx(t.population ?? 15_000) };
  });
  let cache = { key: null, list: [] };
  return {
    towns,
    at(Rpx, R, size) {
      const key = Math.round(Rpx * 4);
      if (cache.key !== key) cache = { key, list: thin(towns, Rpx, R, size) };
      return cache.list;
    },
    nearest(list, x, y, padKm) {
      let best = null, bestD = padKm;
      for (const t of list) {
        const d = Math.hypot(t.x - x, t.y - y);
        if (d <= bestD) { bestD = d; best = t; }
      }
      return best;
    },
  };
}
