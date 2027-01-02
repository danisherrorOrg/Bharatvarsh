// Lists of places for the state and the district card, each name a button that opens its place: what to see (famous sights, hill
// stations, beaches, parks, the big station and airport), and its rivers, Ramsar wetlands, passes and peoples. All of it is
// already on the map: the search index, the regions of app/regionList.js, and the courses of the rivers. The choosing has no
// DOM and is tested in Node (tests/test_places_here.py).
import { esc, int } from "../format.js";
import { drawn, pick, placeOf } from "../i18n/index.js";
import { decodeLine } from "../ext/waters/model.js";
import { withNames } from "../app/nameless.js";
import { passFact } from "../ext/mountains/passFacts.js";

// The passes people ask for, first in their state's list: its other passes with a known road or border follow, then the highest.
const PASSES = ["Rohtang Pass", "Shipki La", "Bara-lacha la", "Kunzum Pass", "Khardung La", "Zojila Pass", "Umling La", "Taglang La", "Changla Pass", "Karakoram Pass", "Fotu La", "Nathu La", "Jelep La", "Banihal Pass",
  "Lipulekh Pass", "Mana Pass", "Niti Pass", "Sela Pass", "Bum La Pass", "Bomdi La", "Bhor Ghat", "Tamhini Ghat", "Palakkad Gap Pass", "Haldighati"];
// Hill stations that are cities or towns of the census here, so app/regionList.js does not have them, by state; and the best known
// of that list: https://en.wikipedia.org/wiki/List_of_hill_stations_in_India . The other ones follow in the order of the list.
const HILLS = ["Shimla", "Manali", "Dharamshala", "McLeod Ganj", "Dalhousie", "Mussoorie", "Almora", "Udhagamandalam", "Kodaikānāl", "Munnar", "Madikeri", "Mahabaleshwar", "Lonavala", "Darjiling", "Kurseong", "Gangtok", "Shillong"];
const CENSUS_HILLS = new Set(["Shimla", "Mussoorie", "Almora", "Udhagamandalam", "Kodaikānāl", "Munnar", "Madikeri", "Mahabaleshwar", "Darjiling", "Gangtok", "Shillong"]);
const placeIn = (list, e) => { const k = list.indexOf(e.name); return k < 0 ? list.length : k; };

const SIGHTS = ["temple", "mosque", "dargah", "gurdwara", "church", "buddhist", "ashram", "shared", "jain", "synagogue", "place", "fort", "palace", "tomb", "monument", "museum"];
const byWeight = (a, b) => b.weight - a.weight;
// One place under two names is named once, the better known one: "The Jantar Mantar, Jaipur" and "Jantar Mantar", "Rani-ki-Vav (the
// Queen's Stepwell)" and "Rani ki Vav", "Periyar National Park" and "Periyar National Park & Tiger Reserve".
const KIND_WORDS = /\b(national park|tiger reserve|wildlife sanctuary|bird sanctuary|and)\b/g;
export const plainName = (name) => { const s = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").replace(/^ ?the /, "").trim(); return s.replace(KIND_WORDS, " ").replace(/ +/g, " ").trim() || s; };
const SAME_KM = 40; // two parts of one park have two middles; two places of one name lie further apart
export function once(list) {
  const seen = [];
  return list.filter((e) => {
    const k = ` ${plainName(e.name)} `, close = (s) => s.x == null || e.x == null || Math.hypot(s.x - e.x, s.y - e.y) <= SAME_KM;
    return !seen.some((s) => (e.id != null && s.id === e.id) || ((s.k.includes(k) || (s.k.trim().includes(" ") && (k.startsWith(s.k) || (e.kind === "world_heritage" && k.includes(s.k))))) && close(s))) && seen.push({ k, id: e.id, x: e.x, y: e.y });
  });
}
const group = (name, all, n = 6) => ({ group: name, total: all.length, items: all.slice(0, n), all });

/** A region's states are written after " · ": "A people · Jharkhand, West Bengal and Odisha". */
const inState = ({ sub }, state) => { const where = sub.slice(sub.indexOf(" · ") + 3); return where === state || where.split(/, | and /).includes(state); };

/** What to see in a state: [{group, total, items (the first few), all}]. entries: search entries (app/searchIndex.js); regions: regionItems(); cities:
 *  the state's cities as entries. */
export function toVisit(entries, regions, state, cities = []) {
  const here = entries.filter((e) => e.state === state || e.states?.includes(state)).sort(byWeight), of = (...kinds) => once(here.filter((e) => kinds.includes(e.kind)));
  const near = regions.filter((r) => inState(r, state));
  return [
    group("Famous sights", once([...of("world_heritage").slice(0, 5), ...withNames(of(...SIGHTS)).slice(0, 40)])),
    group("Hill stations", once([...cities, ...of("town")].filter((e) => CENSUS_HILLS.has(e.name)).concat(near.filter((r) => /^Hill station/.test(r.sub)))).sort((a, b) => placeIn(HILLS, a) - placeIn(HILLS, b))),
    group("Beaches", near.filter((r) => r.beach)),
    group("Parks and tiger reserves", of("wonder_park", "national_park", "tiger_reserve")),
    group("Biggest station and airport", [of("station")[0], of("airport")[0]].filter(Boolean), 2),
  ].filter((g) => g.total);
}

/** Its wetlands, passes and peoples, as in toVisit(). */
export function landAndPeople(entries, regions, state) {
  const here = entries.filter((e) => e.state === state).sort(byWeight);
  const near = regions.filter((r) => inState(r, state));
  return [
    group("Ramsar wetlands", here.filter((e) => e.kind === "ramsar")),
    group("Passes", once([...here.filter((e) => e.kind === "pass"), ...near.filter((r) => /^Pass/.test(r.sub))])
      .sort((a, b) => placeIn(PASSES, a) - placeIn(PASSES, b) || !!passFact(b) - !!passFact(a))),
    group("Peoples", near.filter((r) => /^A (group of )?peoples? /.test(r.sub))),
  ].filter((g) => g.total);
}

const MINED = [["Coalfields", ["coal_mine"]], ["Mines", ["iron", "bauxite", "manganese", "chromite", "copper", "lead_zinc", "gold", "uranium"]], ["Oil and gas fields", ["oil", "gas"]]];
/** What is dug and pumped where want(item) is true: groups of resources.json items as search entries; a coalfield shared by two states is in both. */
export function minerals(entries, items, want) {
  const by = new Map(entries.filter((e) => e.resource).map((e) => [String(e.id), e]));
  return MINED.map(([name, types]) => group(name, (items || []).map((it, k) => [it, by.get(String(k))]).filter(([it, e]) => e && types.includes(it.type) && want(it)).map(([, e]) => e).sort(byWeight))).filter((g) => g.total);
}
/** Is a mine in the state? The detail of a shared field names its states: "Across West Bengal and Jharkhand (…)". */
export const minedIn = (it, abbr, name) => it.state === abbr || (/^Across ([^(]+)/.exec(it.detail || "")?.[1].split(/, | and /).some((s) => s.trim() === name) ?? false);
export const hasMines = (items, want) => (items || []).some((it) => MINED.some(([, t]) => t.includes(it.type)) && want(it));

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

const said = (e) => (e.hi || e.hiName ? pick(e.name, e.hi || e.hiName) : placeOf(e.id, e.name));
const chip = (e, k) => `<button type="button" class="chip" data-p="${k}" title="${esc(e.km != null ? pick(`About ${int(e.km)} km here, as mapped`, `यहां नक्शे पर लगभग ${int(e.km)} किमी`) : drawn(e.sub || ""))}">${esc(said(e))}</button>`;

/** The groups as buttons: data-p is a place's position in its group; one more button shows the rest of a longer group. */
export const placesHtml = (groups) => groups.map((g, n) => `<div class="here" data-g="${n}"><h4>${esc(g.group)}${g.total > g.items.length ? ` <span>${int(g.total)}</span>` : ""}</h4>${
  g.items.map(chip).join("")}${g.all?.length > g.items.length ? `<button type="button" class="chip more" data-all>${esc(pick(`Show all ${int(g.all.length)}`, `सभी ${int(g.all.length)} दिखाएं`))}</button>` : ""}</div>`).join("");

/** Fill `box` with the groups; open(entry) goes to a place. */
export function fillPlaces(box, groups, open) {
  box.innerHTML = placesHtml(groups);
  box.onclick = (e) => {
    const at = e.target.closest("[data-g]"), g = groups[+at?.dataset.g], b = e.target.closest("button");
    if (!g || !b) return;
    if (b.dataset.p) return open((g.all || g.items)[+b.dataset.p]);
    b.insertAdjacentHTML("beforebegin", g.all.map(chip).slice(g.items.length).join(""));
    b.remove();
    at.querySelector(`[data-p="${g.items.length}"]`).focus({ preventScroll: true }); // the first of the new ones
  };
}
