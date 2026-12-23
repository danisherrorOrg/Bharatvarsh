// Lists of places for the state and the district card, each name a button that opens its place: what to see (famous sights, hill
// stations, beaches, parks, the big station and airport), and its rivers, Ramsar wetlands, passes and peoples. All of it is
// already on the map: the search index, the regions of app/regionList.js, and the courses of the rivers. The choosing has no
// DOM and is tested in Node (tests/test_places_here.py).
import { esc, int } from "../format.js";
import { drawn, pick, placeOf } from "../i18n/index.js";
import { decodeLine } from "../ext/waters/model.js";

const SIGHTS = ["temple", "mosque", "dargah", "gurdwara", "church", "buddhist", "ashram", "shared", "jain", "synagogue", "place", "fort", "palace", "tomb", "monument"];
const byWeight = (a, b) => b.weight - a.weight;
// One place under two names is named once: "The Jantar Mantar, Jaipur" and "Jantar Mantar".
const once = (list) => { const seen = []; return list.filter((e) => { const k = e.name.toLowerCase(); return !seen.some((s) => s.includes(k)) && seen.push(k); }); };
const group = (name, all, n) => ({ group: name, total: all.length, items: all.slice(0, n) });

/** A region's states are written after " · ": "A people · Jharkhand, West Bengal and Odisha". */
const inState = ({ sub }, state) => { const where = sub.slice(sub.indexOf(" · ") + 3); return where === state || where.split(/, | and /).includes(state); };

/** What to see in a state: [{group, total, items}]. entries: search entries (app/searchIndex.js); regions: regionItems(). */
export function toVisit(entries, regions, state) {
  const here = entries.filter((e) => e.state === state).sort(byWeight), of = (...kinds) => once(here.filter((e) => kinds.includes(e.kind)));
  const near = regions.filter((r) => inState(r, state));
  return [
    group("Famous sights", once([...of("world_heritage").slice(0, 5), ...of(...SIGHTS).slice(0, 40)]), 8),
    group("Hill stations", near.filter((r) => /^Hill station/.test(r.sub)), 8),
    group("Beaches", near.filter((r) => r.beach), 6),
    group("Parks and tiger reserves", of("wonder_park", "national_park", "tiger_reserve"), 6),
    group("Biggest station and airport", [of("station")[0], of("airport")[0]].filter(Boolean), 2),
  ].filter((g) => g.total);
}

/** Its wetlands, passes and peoples, as in toVisit(). */
export function landAndPeople(entries, regions, state) {
  const here = entries.filter((e) => e.state === state).sort(byWeight);
  const near = regions.filter((r) => inState(r, state));
  return [
    group("Ramsar wetlands", here.filter((e) => e.kind === "ramsar"), 20),
    group("Passes", once([...here.filter((e) => e.kind === "pass"), ...near.filter((r) => /^Pass/.test(r.sub))]), 8),
    group("Peoples", near.filter((r) => /^A (group of )?peoples? /.test(r.sub)), 12),
  ].filter((g) => g.total);
}

const byCell = new WeakMap(); // waters.json → Map(hex → Map(river id → km of it there))
/** The named rivers through a set of hexes, by their mapped length there: [{id, name, km}]. waters: waters.json; grid: world's. */
export function riversIn(waters, grid, cells, { min = 10 } = {}) {
  if (!waters?.rivers) return [];
  let index = byCell.get(waters);
  if (!index) {
    byCell.set(waters, index = new Map());
    const nth = new Map();
    for (const r of waters.rivers) {
      if (!r.name) continue;
      const n = (nth.get(r.name) || 0) + 1;
      nth.set(r.name, n);
      const id = `river:${r.name}${n > 1 ? `:${n}` : ""}`; // as in ext/waters/model.js and search.json
      for (const part of r.parts) {
        const p = decodeLine(part, waters.unit);
        for (let k = 2; k < p.length; k += 2) {
          const c = grid.cellAt((p[k] + p[k - 2]) / 2, (p[k + 1] + p[k - 1]) / 2);
          if (c < 0) continue;
          if (!index.has(c)) index.set(c, new Map());
          const m = index.get(c);
          m.set(id, (m.get(id) || 0) + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]));
        }
      }
    }
  }
  const sum = new Map();
  for (const c of cells) for (const [id, km] of index.get(c) || []) sum.set(id, (sum.get(id) || 0) + km);
  // The pieces of one river count together, under the name of the longest.
  const rivers = new Map();
  for (const [id, km] of sum) {
    const name = id.split(":")[1], r = rivers.get(name);
    if (!r) rivers.set(name, { id, name, km, most: km });
    else { r.km += km; if (km > r.most) { r.most = km; r.id = id; } }
  }
  return [...rivers.values()].filter((r) => r.km >= min).sort((a, b) => b.km - a.km).map(({ id, name, km }) => ({ id, name, km }));
}

/** The groups as buttons. A button's data-p is its place in placesOf(groups). */
export function placesHtml(groups) {
  let k = 0;
  return groups.map((g) => `<div class="here"><h4>${esc(g.group)}${g.total > g.items.length ? ` <span>${int(g.total)}</span>` : ""}</h4>${
    g.items.map((e) => `<button type="button" class="chip" data-p="${k++}" title="${esc(e.km != null ? pick(`About ${int(e.km)} km here, as mapped`, `यहां नक्शे पर लगभग ${int(e.km)} किमी`) : drawn(e.sub || ""))}">${esc(said(e))}</button>`).join("")}</div>`).join("");
}
const said = (e) => (e.hi || e.hiName ? pick(e.name, e.hi || e.hiName) : placeOf(e.id, e.name));

/** Fill `box` with the groups; open(entry) goes to a place. */
export function fillPlaces(box, groups, open) {
  const items = groups.flatMap((g) => g.items);
  box.innerHTML = placesHtml(groups);
  box.querySelectorAll("[data-p]").forEach((b) => { b.onclick = () => open(items[+b.dataset.p]); });
}
