// The transport model: decodes transport.json (docs/DATA_CONTRACTS.md) once and answers "what is drawn at this zoom" and
// "what is near this point". No drawing and no DOM, so tests/test_transport_js.py runs it in Node.
//
//   createTransport(data) → {stations, metros, harbours, lines, stationsAt(Rpx, R, size), harboursAt(Rpx, R, size),
//                            nearest(list, x, y, padKm), lineNear(x, y, padKm)}
//   station: {id, name, code, sitelinks, state, x, y}       (most Wikipedias first)
//   metro:   {name, state, x, y, length_km, lines: [line], stations: [{name, x, y, metro}], bbox}
//   line:    {name, ref, kind, colour, length_km, parts: [[x0, y0, x1, y1, …]], metro}  (map km)
//   harbour: {id, name, kind, x, y, state, wikidata}
import { decodeLine } from "../waters/model.js";
import { thin } from "../nature/model.js";

export const HARBOUR_KIND = { port: "Port", harbour: "Harbour", fishing: "Fishing harbour" };
export const METRO_KIND = { subway: "Metro", light_rail: "Light rail", monorail: "Monorail" };
// A station is drawn from this hex radius (css px): the best known from far out, the rest as one zooms in.
export const stationMinRpx = (s) => (s.sitelinks >= 8 ? 4 : s.sitelinks >= 5 ? 7 : s.sitelinks >= 3 ? 12 : 22);
export const harbourMinRpx = (h) => (h.kind === "fishing" ? 10 : 7);

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy;
  const t = q === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / q));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function createTransport(data) {
  const unit = data.unit;
  const col = Object.fromEntries((data.station_columns || []).map((c, k) => [c, k]));
  const stations = (data.stations || []).map((r) => {
    const s = Object.fromEntries(Object.entries(col).map(([c, k]) => [c, r[k]]));
    return { ...s, minRpx: stationMinRpx(s) };
  });
  const lines = [];
  const metros = (data.metros || []).map((m) => {
    const metro = { ...m, lines: [], stations: [] };
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const l of m.lines) {
      const parts = l.parts.map((a) => decodeLine(a, unit));
      for (const p of parts) for (let k = 0; k < p.length; k += 2) {
        b[0] = Math.min(b[0], p[k]); b[2] = Math.max(b[2], p[k]);
        b[1] = Math.min(b[1], p[k + 1]); b[3] = Math.max(b[3], p[k + 1]);
      }
      const line = { ...l, id: `${m.name}/${metro.lines.length + 1}`, parts, metro };
      metro.lines.push(line);
      lines.push(line);
    }
    metro.stations = (m.stations || []).map(([name, x, y]) => ({ name, x, y, metro }));
    metro.bbox = b;
    return metro;
  });
  const harbours = (data.harbours || []).map((h) => ({ ...h, minRpx: harbourMinRpx(h) }));
  let stationCache = { key: null, list: [] }, harbourCache = { key: null, list: [] };

  return {
    stations, metros, lines, harbours,
    /** The railway stations drawn at this zoom: the best known first, none standing on another. */
    stationsAt(Rpx, R, size) {
      const key = Math.round(Rpx * 4);
      if (stationCache.key !== key) stationCache = { key, list: thin(stations, Rpx, R, size) };
      return stationCache.list;
    },
    /** The ports and harbours drawn at this zoom. */
    harboursAt(Rpx, R, size) {
      const key = Math.round(Rpx * 4);
      if (harbourCache.key !== key) harbourCache = { key, list: thin(harbours, Rpx, R, size) };
      return harbourCache.list;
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
    /** The metro line nearest a point within padKm, or null. */
    lineNear(x, y, padKm) {
      let best = null, bestD = padKm;
      for (const m of metros) {
        const b = m.bbox;
        if (x < b[0] - padKm || x > b[2] + padKm || y < b[1] - padKm || y > b[3] + padKm) continue;
        for (const l of m.lines) for (const p of l.parts) for (let k = 2; k < p.length; k += 2) {
          const d = segDist(x, y, p[k - 2], p[k - 1], p[k], p[k + 1]);
          if (d < bestD) { bestD = d; best = l; }
        }
      }
      return best;
    },
  };
}
