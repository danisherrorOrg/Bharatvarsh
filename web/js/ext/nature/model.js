// The nature model: decodes nature.json (docs/DATA_CONTRACTS.md) once and answers "what is drawn here" and "what is at
// this point". No drawing and no DOM, so tests/test_nature_js.py runs it in Node.
//
//   createNature(data) → {areas, forests, animals, zoos, animalById, areasAt(x, y), forestAt(x, y), signsAt(Rpx, R, size),
//                         zoosAt(Rpx, R, size), nearest(list, x, y, padKm)}
//   area:   {id, name, kind, area, state, x, y, wikidata, animals: [animal, …] (seen here), home: [animal, …] (known for), rings: [[x0, y0, x1, y1, …], …], bbox}  (map km)
//   forest: {id, name, reserved, area, state, x, y, rings, bbox}
//   animal: {id, name, scientific, sign, records, areas, cells: [[x, y, records], …]}
//   zoo:    {id, name, kind, zoo, area_km2, x, y, state, wikidata, minRpx}
import { decodeLine, inRings } from "../waters/model.js";
import { knownFor } from "./homes.js";

export const AREA_KIND = {
  tiger_reserve: "Tiger reserve", national_park: "National park", wildlife_sanctuary: "Wildlife sanctuary",
  biosphere_reserve: "Biosphere reserve", elephant_reserve: "Elephant reserve", conservation_reserve: "Conservation reserve",
  community_reserve: "Community reserve",
};
export const ZOO_KIND = { zoo: "Zoo", safari: "Safari park", botanical_garden: "Botanical garden", park: "City park" };
// Smallest hex radius (css px) at which a zoo, garden or park is drawn.
export const zooMinRpx = (z, k) => (z.kind === "park" ? 26 : k < 30 ? 9 : 16);
const BUCKET = 24; // km
export const FAR = 7; // css px of hex radius: below it the map shows most of India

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

/** Things that do not stand on each other at this zoom: the first ones win, a later one waits until there is room. */
export function thin(list, Rpx, R, size, minRpx = (it) => it.minRpx || 0) {
  const gap = (size * 0.9 * R) / Rpx; // km
  const taken = new Map(), out = [];
  const at = (x, y) => Math.floor(x / gap) * 100000 + Math.floor(y / gap);
  next: for (const it of list) {
    if (Rpx < minRpx(it)) continue;
    for (const i of [-gap, 0, gap]) for (const j of [-gap, 0, gap])
      for (const o of taken.get(at(it.x + i, it.y + j)) || []) if (Math.hypot(o.x - it.x, o.y - it.y) < gap) continue next;
    const k = at(it.x, it.y);
    taken.has(k) ? taken.get(k).push(it) : taken.set(k, [it]);
    out.push(it);
  }
  return out;
}

export function createNature(data) {
  const unit = data.unit;
  const animals = (data.animals || []).map((a) => ({ ...a }));
  const animalById = new Map(animals.map((a) => [a.id, a]));
  const rows = (cols, list, make) => {
    const col = Object.fromEntries(cols.map((c, k) => [c, k]));
    return (list || []).map((r) => {
      const rings = r[col.rings].map((a) => decodeLine(a, unit));
      return { ...make((c) => r[col[c]]), rings, bbox: boxOf(rings) };
    });
  };
  const both = data.area_states || {}; // a park on a border lies in two states or more
  const areas = rows(data.area_columns, data.areas, (g) => ({
    states: both[g("id")] || [g("state")],
    id: g("id"), name: g("name"), kind: g("kind"), area: g("area_km2"), state: g("state"), x: g("x"), y: g("y"), district: g("district"),
    wikidata: g("wikidata"), animals: g("animals").map((id) => animalById.get(id)).filter(Boolean),
    home: knownFor(g("name")).map((id) => animalById.get(id)).filter(Boolean),
  })); // largest first
  const forests = rows(data.forest_columns, data.forests, (g) => ({
    id: g("id"), name: g("name"), reserved: g("reserved"), area: g("area_km2"), state: g("state"), x: g("x"), y: g("y"),
  }));
  const zoos = (data.zoos || []).map((z, k) => ({ ...z, minRpx: zooMinRpx(z, k) }));

  const index = (list) => {
    const g = new Map();
    for (const it of list) {
      for (let gx = Math.floor(it.bbox[0] / BUCKET); gx <= Math.floor(it.bbox[2] / BUCKET); gx++)
        for (let gy = Math.floor(it.bbox[1] / BUCKET); gy <= Math.floor(it.bbox[3] / BUCKET); gy++) {
          const key = gx * 4096 + gy;
          g.has(key) ? g.get(key).push(it) : g.set(key, [it]);
        }
    }
    return (x, y) => (g.get(Math.floor(x / BUCKET) * 4096 + Math.floor(y / BUCKET)) || []).filter((it) => {
      const b = it.bbox;
      return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inRings(it.rings, x, y);
    });
  };
  const areasHere = index(areas), forestsHere = index(forests);

  // Where an area's animals are drawn: the areas that have any, largest first (the great reserves show first).
  const signed = areas.filter((a) => a.animals.length);
  let signCache = { key: null, list: [] }, zooCache = { key: null, list: [] };

  return {
    areas, forests, animals, zoos, animalById,
    /** The protected areas at a point, smallest first (a national park before the tiger reserve around it). */
    areasAt: (x, y) => areasHere(x, y).sort((a, b) => a.area - b.area),
    /** The smallest named forest at a point, or null. */
    forestAt: (x, y) => forestsHere(x, y).sort((a, b) => a.area - b.area)[0] || null,
    /** The areas whose animals are drawn at this zoom (each with up to three signs), thinned so they do not overlap. */
    signsAt(Rpx, R, size) {
      const key = Math.round(Rpx * 4);
      if (signCache.key !== key) {
        // an area is worth its signs once it is about two signs wide on screen (Rpx / R is css px per km)
        const tooSmall = (a) => Math.sqrt(a.area) * (Rpx / R) < 2 * size;
        // With the whole of India on screen every park is too small: the national parks and tiger reserves stand for them, spread out.
        const list = Rpx >= 2 && Rpx < FAR ? thin(signed.filter((a) => a.kind === "national_park" || a.kind === "tiger_reserve"), Rpx, R, size * 2.4)
          : thin(signed, Rpx, R, size * 2.4, (a) => (tooSmall(a) ? Infinity : 0));
        signCache = { key, list };
      }
      return signCache.list;
    },
    /** The zoos, gardens and parks drawn at this zoom. */
    zoosAt(Rpx, R, size) {
      const key = Math.round(Rpx * 4);
      if (zooCache.key !== key) zooCache = { key, list: thin(zoos, Rpx, R, size) };
      return zooCache.list;
    },
    /** The item of a list nearest a point within padKm, or null. */
    nearest(list, x, y, padKm) {
      let best = null, bestD = padKm;
      for (const it of list) {
        const d = Math.hypot(it.x - x, it.y - y);
        if (d <= bestD) { bestD = d; best = it; }
      }
      return best;
    },
  };
}
