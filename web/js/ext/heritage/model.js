// The heritage model: decodes heritage.json (docs/DATA_CONTRACTS.md) and answers "which sites are drawn at this zoom" and
// "what is under the pointer". No drawing and no DOM, so tests/test_heritage_js.py runs it in Node.
//
//   createHeritage(data) → {sites, circuits, kinds, at(Rpx, R, size, circuit), nearest(list, x, y, padKm), members(circuit)}
//   site: {id, name, kind, group, label, sitelinks, state, x, y, asi, whs, circuits, listed, minRpx}  (most Wikipedias first)
//   circuit: {id, name, faith, source, unmapped: [{name, why}], sites}
import { thin } from "../nature/model.js";

/** From which hex radius (css px) a site is drawn: the best known (most Wikipedias) from farther out; a site on a
 *  pilgrimage circuit from no closer than a small one, and any other place of the pilgrimage list (`listed`) from a
 *  middle zoom. */
export const siteMinRpx = (s) => {
  // Most of the ASI's monuments have no article in any Wikipedia (0): they wait until the map is close in.
  const by = s.sitelinks >= 25 ? 0 : s.sitelinks >= 12 ? 6 : s.sitelinks >= 6 ? 12 : s.sitelinks >= 3 ? 22 : s.sitelinks >= 1 ? 56 : 80; // 80: closer than a card flies to (64), so they do not bury the place looked for
  return s.circuits?.length ? Math.min(by, 6) : s.listed ? Math.min(by, 12) : by;
};

/** When, in what style and by whom, as Wikidata has it: "Begun or built 1631 · Mughal architecture · founded by Shah Jahan"; "" when it says nothing. */
export function builtText(built) {
  if (!built) return "";
  const [when, style, by] = built, century = /^c(\d+)$/.exec(when || "");
  const n = century && +century[1], th = n && (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");
  return [when && `Begun or built ${n ? `in the ${n}${th} century` : when}`, style.slice(0, 2).join(", "), by.length && `founded by ${by.slice(0, 2).join(" and ")}`]
    .filter(Boolean).join(" · ");
}
export function createHeritage(data) {
  const col = Object.fromEntries((data.columns || []).map((c, k) => [c, k]));
  const kinds = data.kinds || {};
  const sites = (data.sites || []).map((r) => {
    const s = Object.fromEntries(Object.entries(col).map(([c, k]) => [c, r[k]]));
    const kind = kinds[s.kind] || { label: s.kind, group: "heritage" };
    return { ...s, built: data.built?.[s.id] || null, label: kind.label, group: kind.group, circuits: s.circuits || [], minRpx: siteMinRpx(s) };
  });
  // Drawn first: circuit members and the best known of all, then the rest of the pilgrimage list, then the rest, most Wikipedias first (stable).
  const rank = (s) => (s.circuits.length || s.sitelinks >= 25 ? 2 : s.listed ? 1 : 0);
  const order = [...sites].sort((a, b) => rank(b) - rank(a));
  const circuits = (data.circuits || []).map((c) => ({ unmapped: [], ...c, sites: sites.filter((s) => s.circuits.includes(c.id)) }));
  const byCircuit = new Map(circuits.map((c) => [c.id, c]));
  let cache = { key: null, list: [] };

  return {
    sites, circuits, kinds,
    /** The sites drawn at this zoom; with `circuit` (an id), only that circuit's sites, all of them. */
    at(Rpx, R, size, circuit = null) {
      if (circuit) return byCircuit.get(circuit)?.sites || [];
      const key = Math.round(Rpx * 4);
      if (cache.key !== key) cache = { key, list: thin(order, Rpx, R, size) };
      return cache.list;
    },
    nearest(list, x, y, padKm) {
      let best = null, bestD = padKm;
      for (const s of list) {
        const d = Math.hypot(s.x - x, s.y - y);
        if (d <= bestD) { bestD = d; best = s; }
      }
      return best;
    },
    members: (id) => byCircuit.get(id)?.sites || [],
    circuit: (id) => byCircuit.get(id) || null,
  };
}
