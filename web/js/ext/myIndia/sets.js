// The lists that "My India" counts: the states, the cities, and sets to complete. All from the map's own files. No DOM.
import { HILL_CITIES, isHillTown } from "../../app/aliases.js";
import { regionItems } from "../../app/regionCards.js";
import { pick } from "../../i18n/index.js";
import { RESERVES, RESERVES_HI, TIGER_RESERVES } from "../nature/tigerReserves.js";

/** The files a set waits for, beside those that are always here. */
export const FILES = ["heritage", "nature", "towns"];

/**
 * data: app.data; projection: world.json's. → [{id, name, note, items: [{k, n, s, x, y, hi, id (of its own Hindi name), sub (a state's letters or a text), go: [layer, id]}] or null (its file is not here)}]
 */
export function buildSets(data, projection) {
  const { states, cities, wonders, heritage, nature, towns } = data;
  const rows = (d, name, cols = "columns") => d && (d[name].map((r) => Object.fromEntries(d[cols].map((c, i) => [c, r[i]]))));
  const abbr = new Map(states.map((s) => [s.name, s.abbr]));
  const city = (c) => ({ k: `city:${c.id}`, n: c.name, s: c.states?.[0], x: c.x, y: c.y, id: c.id });

  const capitals = new Map(); // Chandigarh is the capital of three
  for (const s of states) {
    const c = s.capitals?.[0];
    if (!c) continue;
    const had = capitals.get(c.name);
    had ? had.of.push(s.abbr) : capitals.set(c.name, { k: `capitals:${c.name}`, n: c.name, s: s.abbr, x: c.x, y: c.y, of: [s.abbr] });
  }
  // Chandigarh lies in none of the two states it serves, but in its own union territory.
  for (const c of capitals.values()) if (c.of.includes("CH")) c.s = "CH";

  const sites = rows(heritage, "sites");
  const circuit = (id) => sites && sites.filter((s) => s.circuits.includes(id)).map((s) => ({ k: `heritage:${s.id}`, n: s.name, s: s.state, x: s.x, y: s.y, id: s.id, w: s.whs ? 1 : undefined })).sort((a, b) => a.n.localeCompare(b.n));
  const areas = rows(nature, "areas", "area_columns");
  const reserves = areas && [...new Set(Object.values(TIGER_RESERVES).map(([r]) => r))].sort().map((r) => {
    const a = areas.find((x) => TIGER_RESERVES[x.name]?.[0] === r);
    return a && { k: `tiger:${r}`, n: r, hi: RESERVES_HI[r], s: a.state, x: a.x, y: a.y, go: ["wildlife", a.id] };
  }).filter(Boolean);
  const hillTowns = rows(towns, "towns");
  const hills = hillTowns && [
    ...cities.filter((c) => HILL_CITIES.has(c.name)).map(city),
    ...hillTowns.filter((t) => isHillTown(t.id)).map((t) => ({ k: `towns:${t.id}`, n: t.name, s: t.state, x: t.x, y: t.y, id: t.id })),
    ...regionItems(projection).filter((r) => r.town && /^Hill station/.test(r.sub)).map((r) => ({ k: `regions:${r.id}`, n: r.name, hi: r.hi, s: abbr.get(r.sub.split(" · ")[1]), x: r.x, y: r.y })),
  ].sort((a, b) => a.n.localeCompare(b.n));

  return [
    { id: "states", name: pick("States and union territories", "राज्य और केंद्र शासित प्रदेश"), items: states.map((s) => ({ k: `state:${s.abbr}`, n: s.name, s: s.abbr })).sort((a, b) => a.n.localeCompare(b.n)) },
    { id: "cities", name: pick("Cities", "शहर"), note: pick("The cities of this map: 1 lakh people or more in 2011.", "इस नक्शे के शहर: 2011 में 1 लाख या ज़्यादा लोग।"), items: [...cities].sort((a, b) => b.population - a.population).map(city) },
    { id: "capitals", name: pick("Capitals", "राजधानियां"), note: pick("One for each state and union territory. Chandigarh serves three.", "हर राज्य और केंद्र शासित प्रदेश की एक। चंडीगढ़ तीन की राजधानी है।"), items: [...capitals.values()].sort((a, b) => a.n.localeCompare(b.n)).map(({ of, ...c }) => ({ ...c, sub: of })) },
    { id: "char_dham", name: pick("Char Dham", "चार धाम"), items: circuit("char_dham") },
    { id: "jyotirlinga", name: pick("The twelve Jyotirlingas", "बारह ज्योतिर्लिंग"), items: circuit("jyotirlinga") },
    { id: "heritage", name: pick("World Heritage Sites", "विश्व धरोहर स्थल"), note: pick("A site made of several places counts with the first of them.", "कई जगहों से बना स्थल उनमें से एक पर जाने से गिना जाता है।"),
      items: wonders ? wonders.wonders.filter((x) => x.rule === "world_heritage").map((x) => ({ k: `wonders:${x.id}`, n: x.short || x.name, s: x.state, x: x.x, y: x.y, id: x.id })).sort((a, b) => a.n.localeCompare(b.n)) : null },
    { id: "tigers", name: pick("Tiger reserves", "बाघ अभयारण्य"), note: reserves && pick(`India has ${RESERVES}; these ${reserves.length} are on this map.`, `भारत में ${RESERVES} हैं; इस नक्शे पर ये ${reserves.length} हैं।`), items: reserves || null },
    { id: "hills", name: pick("Hill stations", "हिल स्टेशन"), items: hills || null },
  ];
}
