// The mountains model: reads mountains.json (docs/DATA_CONTRACTS.md) and answers "which peaks and passes are drawn at
// this zoom" and "what is under the pointer". No drawing and no DOM, so tests/test_mountains_js.py runs it in Node.
//
//   createMountains(data) → {peaks, passes, ranges, shownAt(Rpx, R, size), at(x, y, Rpx, R, size)}
//   peak / pass: {id, name, elev_m, state, x, y, kind: "peak" | "pass", minRpx}   (map km)

// Smallest hex radius (css px) at which the k-th highest peak is drawn: the whole country shows the great summits only.
export const peakMinRpx = (k) => (k < 12 ? 0 : k < 40 ? 7 : k < 120 ? 12 : 18);
// Passes: the famous road passes of the Himalaya are among the highest, the ghats of the Western Ghats have no height.
export const passMinRpx = (k, elev) => (elev != null && k < 25 ? 9 : 16);

export function createMountains(data) {
  const peaks = (data.peaks || []).map((p, k) => ({ ...p, kind: "peak", minRpx: peakMinRpx(k) }));
  const passes = (data.passes || []).map((p, k) => ({ ...p, kind: "pass", minRpx: passMinRpx(k, p.elev_m) }));
  const all = [...peaks, ...passes].sort((a, b) => a.minRpx - b.minRpx); // stable: highest first within a step
  let cache = { key: null, list: [] };
  let onlyPasses = false; // the Passes switch without the Mountains one

  /** The marks drawn at this zoom: a lesser one that would sit on a greater one waits until there is room. */
  function shownAt(Rpx, R, size) {
    const key = `${Math.round(Rpx * 4)}${onlyPasses ? "p" : ""}`;
    if (cache.key === key) return cache.list;
    const gap = (size * 0.9 * R) / Rpx; // km
    const taken = new Map(), list = [];
    const at = (x, y) => Math.floor(x / gap) * 100000 + Math.floor(y / gap);
    next: for (const p of onlyPasses ? passes : all) {
      if (Rpx < (onlyPasses ? Math.min(p.minRpx, p.elev_m != null ? 0 : 6) : p.minRpx)) continue; // asked for by themselves: from farther out
      for (const i of [-gap, 0, gap]) for (const j of [-gap, 0, gap])
        for (const o of taken.get(at(p.x + i, p.y + j)) || []) if (Math.hypot(o.x - p.x, o.y - p.y) < gap) continue next;
      const k = at(p.x, p.y);
      taken.has(k) ? taken.get(k).push(p) : taken.set(k, [p]);
      list.push(p);
    }
    cache = { key, list };
    return list;
  }

  return {
    peaks, passes, ranges: data.ranges || [],
    shownAt,
    /** Draw the passes alone (true) or with the peaks. */
    only(v) { onlyPasses = !!v; },
    /** The drawn peak or pass nearest a point (map km), within half a mark, or null. */
    at(x, y, Rpx, R, size) {
      let best = null, bestD = (size * 0.5 * R) / Rpx;
      for (const p of shownAt(Rpx, R, size)) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d <= bestD) { bestD = d; best = p; }
      }
      return best;
    },
  };
}
