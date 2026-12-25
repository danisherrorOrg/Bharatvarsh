// The water-bodies model: decodes waters.json (docs/DATA_CONTRACTS.md) once and answers "what is drawn here" and "what is
// under the pointer". No drawing and no DOM, so tests/test_waters_js.py runs it in Node.
//
//   createWaters(data) → {lakes, rivers, dams, seas, riverList, lakeAt(x, y, padKm), riverAt(x, y, padKm, Rpx)}
//   lake:  {id, name, kind, area, volume, depth, elev, state, x, y, rings: [[x0, y0, x1, y1, …], …], bbox}   (map km)
//   lake.figures: {area_km2, note, source} when the outline is only a part of the lake; river.facts: source, ends, states, tributaries
//   river: {name, length (as mapped), full (source to mouth, or null), rank, minRpx, parts: [[x0, y0, …], …], bbox, x, y}

/** Undo the file's coding: the first pair is a position, the rest steps, all in whole units of `unit` km. */
export function decodeLine(a, unit) {
  const out = new Array(a.length);
  let x = 0, y = 0;
  for (let k = 0; k < a.length; k += 2) {
    x += a[k];
    y += a[k + 1];
    out[k] = x * unit;
    out[k + 1] = y * unit;
  }
  return out;
}

function boxOf(lines) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of lines) {
    for (let k = 0; k < p.length; k += 2) {
      if (p[k] < b[0]) b[0] = p[k];
      if (p[k] > b[2]) b[2] = p[k];
      if (p[k + 1] < b[1]) b[1] = p[k + 1];
      if (p[k + 1] > b[3]) b[3] = p[k + 1];
    }
  }
  return b;
}

/** Even-odd test, so a lake's islands (its inner rings) are not water. */
export function inRings(rings, x, y) {
  let inside = false;
  for (const p of rings) {
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    }
  }
  return inside;
}

function segDist2(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy;
  const t = q ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / q)) : 0;
  return (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2;
}

// Smallest hex radius (css px) at which a river is drawn, by its rank (3 = the greatest, 10 = the smallest): the whole
// country shows the great rivers only, and each step closer adds shorter ones.
export const riverMinRpx = (rank) => (rank <= 6 ? 0 : rank === 7 ? 5 : rank === 8 ? 9 : rank === 9 ? 15 : 22);

const BUCKET = 24; // km
const ARM = { Ganga: "Hooghly" }; // a river and its arm that has a name of its own

export function createWaters(data) {
  const unit = data.unit, col = Object.fromEntries(data.lake_columns.map((c, k) => [c, k]));
  const figures = data.lake_figures || {}, facts = data.river_facts || {};
  const lakes = data.lakes.map((r) => {
    const rings = r[col.rings].map((a) => decodeLine(a, unit));
    return { id: r[col.id], name: r[col.name], kind: r[col.kind], area: r[col.area_km2], volume: r[col.volume_mcm], depth: r[col.depth_m],
      elev: r[col.elev_m], state: r[col.state], x: r[col.x], y: r[col.y], district: r[col.district], figures: figures[r[col.id]] || null, rings, bbox: boxOf(rings) };
  }); // largest first, as in the file
  const seen = new Map(); // the how-manieth river of its name: the id search.json has too
  const rivers = data.rivers.map((r) => {
    const parts = r.parts.map((a) => decodeLine(a, unit));
    // Where a search lands and the name is written: the middle of the longest part.
    const main = parts.reduce((a, b) => (b.length > a.length ? b : a));
    const m = Math.floor(main.length / 4) * 2;
    const nth = (seen.get(r.name) || 0) + 1;
    if (r.name) seen.set(r.name, nth);
    return { source: r.source, id: r.name ? `river:${r.name}${nth > 1 ? `:${nth}` : ""}` : null, name: r.name, length: r.length_km, full: r.full_km ?? null, facts: r.full_km ? facts[r.name] || null : null, rank: r.rank, minRpx: riverMinRpx(r.rank), parts, bbox: boxOf(parts), x: main[m], y: main[m + 1] };
  });

  // A river whose pieces are known to be one: its whole course, for its card. Any of its pieces finds it.
  const pieces = new Map();
  for (const r of rivers) if (r.full) pieces.has(r.name) ? pieces.get(r.name).push(r) : pieces.set(r.name, [r]);
  const wholeOf = (r) => {
    let all = r.full ? pieces.get(r.name) : [r];
    // The Ganga's other pieces are channels of the delta that Natural Earth calls by its name, none joined to its course: left out of the highlight.
    const arm = ARM[r.name] && r.full ? rivers.filter((x) => x.name === ARM[r.name]).flatMap((x) => x.parts) : null;
    if (arm) all = all.filter((p) => p.source !== "natural_earth");
    if (arm && all.length < 2) return { ...(all[0] || r), arm };
    if (all.length < 2) return r;
    const main = all.reduce((a, b) => ((b.length || 0) > (a.length || 0) ? b : a)), parts = all.flatMap((p) => p.parts);
    return { ...main, ...(arm && { arm }), parts, bbox: boxOf(parts), length: all.every((p) => p.length != null) ? all.reduce((n, p) => n + p.length, 0) : null };
  };

  const lakeGrid = new Map(), riverGrid = new Map();
  const put = (g, gx, gy, v) => {
    const key = gx * 4096 + gy;
    const a = g.get(key);
    if (a) a.push(v);
    else g.set(key, [v]);
  };
  for (const l of lakes) {
    for (let gx = Math.floor(l.bbox[0] / BUCKET); gx <= Math.floor(l.bbox[2] / BUCKET); gx++)
      for (let gy = Math.floor(l.bbox[1] / BUCKET); gy <= Math.floor(l.bbox[3] / BUCKET); gy++) put(lakeGrid, gx, gy, l);
  }
  let damCache = { key: null, list: [] };
  let riversReady = false; // built on the first hover near a river: it is not needed to draw
  const indexRivers = () => {
    riversReady = true;
    for (const rv of rivers) {
      for (const p of rv.parts) {
        for (let k = 0; k + 3 < p.length; k += 2) {
          const x0 = Math.floor(Math.min(p[k], p[k + 2]) / BUCKET), x1 = Math.floor(Math.max(p[k], p[k + 2]) / BUCKET);
          const y0 = Math.floor(Math.min(p[k + 1], p[k + 3]) / BUCKET), y1 = Math.floor(Math.max(p[k + 1], p[k + 3]) / BUCKET);
          for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) put(riverGrid, gx, gy, [rv, p, k]);
        }
      }
    }
  };
  // Every bucket within padKm of the point, so a hit does not depend on which side of a bucket line it is.
  function* near(g, x, y, pad) {
    for (let gx = Math.floor((x - pad) / BUCKET); gx <= Math.floor((x + pad) / BUCKET); gx++)
      for (let gy = Math.floor((y - pad) / BUCKET); gy <= Math.floor((y + pad) / BUCKET); gy++) yield* g.get(gx * 4096 + gy) || [];
  }

  // Dams come most prominent first, each with the lake it holds back.
  const byId = new Map(lakes.map((l) => [l.id, l]));
  const dams = (data.dams || []).map((d, k) => ({ ...d, water: byId.get(d.lake) || null, minRpx: k < 40 ? 7 : k < 160 ? 13 : k < 400 ? 20 : 30 }));

  return {
    lakes, rivers, dams, seas: data.seas || [],
    /** The river of an id with every piece of it, or null. */
    riverById(id) {
      const r = rivers.find((x) => x.id === id);
      return r ? wholeOf(r) : null;
    },
    // The shape render/art/water.js drawRivers() reads (world.json `rivers`): one entry per part.
    riverList: rivers.flatMap((rv) => rv.parts.map((pts) => ({ name: rv.name, rank: rv.rank, pts, minRpx: rv.minRpx, downstream: true }))),
    /** The lake at a point, else the nearest one whose middle is within padKm (small tanks are only a few pixels wide). */
    lakeAt(x, y, padKm = 0) {
      let best = null, bestD = padKm * padKm;
      for (const l of near(lakeGrid, x, y, padKm)) {
        const b = l.bbox;
        if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inRings(l.rings, x, y)) return l;
        const d = (l.x - x) ** 2 + (l.y - y) ** 2;
        if (d <= bestD) { bestD = d; best = l; }
      }
      return best;
    },
    /** The dams drawn at this zoom: a lesser one that would stand on a greater one waits until there is room. */
    damsAt(Rpx, R, size) {
      const key = Math.round(Rpx * 4);
      if (damCache.key === key) return damCache.list;
      const gap = (size * 0.8 * R) / Rpx; // km
      const taken = new Map(), list = [];
      const at = (x, y) => Math.floor(x / gap) * 100000 + Math.floor(y / gap);
      next: for (const d of dams) {
        if (Rpx < d.minRpx) continue;
        for (const i of [-gap, 0, gap]) for (const j of [-gap, 0, gap])
          for (const o of taken.get(at(d.x + i, d.y + j)) || []) if (Math.hypot(o.x - d.x, o.y - d.y) < gap) continue next;
        const k = at(d.x, d.y);
        taken.has(k) ? taken.get(k).push(d) : taken.set(k, [d]);
        list.push(d);
      }
      damCache = { key, list };
      return list;
    },
    /** The named rivers within padKm of a point, each once: [{river, km}], the nearest first. */
    riversNear(x, y, padKm) {
      if (!riversReady) indexRivers();
      const best = new Map();
      for (const [rv, p, k] of near(riverGrid, x, y, padKm)) {
        if (!rv.name) continue;
        const km = Math.sqrt(segDist2(x, y, p[k], p[k + 1], p[k + 2], p[k + 3]));
        if (km <= padKm && !(best.get(rv.name)?.km <= km)) best.set(rv.name, { river: rv, km });
      }
      return [...best.values()].sort((a, b) => a.km - b.km);
    },
    /** The nearest named river drawn at this zoom within padKm of a point, or null. known: only those with a published length, the great ones. */
    riverAt(x, y, padKm, Rpx, known = false) {
      if (!riversReady) indexRivers();
      let best = null, bestD = padKm * padKm;
      for (const [rv, p, k] of near(riverGrid, x, y, padKm)) {
        if (!rv.name || Rpx < rv.minRpx || (known && !rv.full)) continue;
        const d = segDist2(x, y, p[k], p[k + 1], p[k + 2], p[k + 3]);
        if (d <= bestD) { bestD = d; best = rv; }
      }
      return best;
    },
  };
}
