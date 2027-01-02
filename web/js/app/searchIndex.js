// Turns search.json (every name on the map but states, districts and cities; docs/DATA_CONTRACTS.md) into search entries:
// what each kind is called, which icon it has, how its size reads, and what picking one does. No DOM: tested in Node.
import { compact, int } from "../format.js";
import { SITE_FACTS } from "../ext/heritage/siteFacts.js";
import { seenText } from "../ext/nature/homes.js";
import { tigerReserveOf } from "../ext/nature/tigerReserves.js";
import { CIRCUITS_HI, HILL_WORDS, isHillTown, placeAliasOf, riverAliasOf } from "./aliases.js";
import { RANGES, slug } from "./regionCards.js";

const km = (v) => `about ${int(v)} km`, m = (v) => `${int(v)} m`;
const area = (a) => (a >= 10 ? `${int(a)} km²` : a >= 1 ? `${a.toFixed(1)} km²` : `${Math.round(a * 100)} hectares`);
const lake = (label) => ({ label, icon: "r-hydro", layer: "lakes", toggle: "waters", text: area, top: 1000 });
const nature = (label) => ({ label, icon: "l-forest", layer: "wildlife", toggle: "protected", text: area, top: 5000, base: 0.35 });
const site = (label, icon = "l-faith") => ({ label, icon, layer: "heritage", toggle: "heritage", top: 60, base: 0.1 });

// label, icon; layer: whose card opens (ui/siteCard.js); toggle: the Map switch; text(size) → how the size reads;
// top: the size of a very important one; base: the least importance (0..1) of its kind.
export const KINDS = {
  river: { label: "River", icon: "r-hydro", layer: "lakes", toggle: "waters", text: km, top: 1500 },
  canal: { label: "Canal", icon: "r-hydro", layer: "canals", toggle: "waters", text: km, top: 800 },
  reservoir: lake("Reservoir"), lake: lake("Lake"), lagoon: lake("Lagoon"), water: lake("Lake, tank or reservoir"),
  dam: { label: "Dam", icon: "t-dam", layer: "dams", toggle: "dams", text: (v) => `${m(v)} high`, top: 260 },
  waterfall: { label: "Waterfall", icon: "r-hydro", layer: "falls", toggle: "waters", text: m, top: 300 },
  peak: { label: "Peak", icon: "hills", layer: "peaks", toggle: "mountains", text: m, top: 8600, scale: 3.2 },
  pass: { label: "Pass", asks: "mountain pass, mountain passes, दर्रे, पहाड़ी दर्रा, पहाड़ी दर्रे", icon: "hills", layer: "peaks", toggle: "mountains", text: m, top: 8600, scale: 3.2 },
  range: { label: "Mountain range", icon: "hills", layer: "ranges", toggle: "mountains", top: 2000, base: 0.5 },
  plateau: { label: "Plateau", icon: "hills", layer: "ranges", toggle: "mountains", top: 2000, base: 0.5 },
  tiger_reserve: nature("Tiger reserve"), national_park: nature("National park"), wildlife_sanctuary: nature("Wildlife sanctuary"),
  biosphere_reserve: nature("Biosphere reserve"), elephant_reserve: nature("Elephant reserve"),
  conservation_reserve: nature("Conservation reserve"), community_reserve: nature("Community reserve"),
  ramsar: { label: "Ramsar wetland", icon: "r-hydro", layer: "ramsar", toggle: "ramsar", text: area, top: 1e9, asks: "ramsar, ramsar site, ramsar sites, wetland, wetlands, रामसर, रामसर स्थल, आर्द्रभूमि" },
  forest: { label: "Forest", icon: "l-forest", toggle: "forests", text: area, top: 5000 },
  reserved_forest: { label: "Reserved forest", icon: "l-forest", toggle: "forests", text: area, top: 5000 },
  zoo: { label: "Zoo", icon: "l-forest", layer: "zoos", toggle: "zoos", base: 0.3 },
  safari: { label: "Safari park", icon: "l-forest", layer: "zoos", toggle: "zoos", base: 0.3 },
  botanical_garden: { label: "Botanical garden", icon: "l-forest", layer: "zoos", toggle: "zoos", base: 0.2 },
  city_park: { label: "City park", icon: "l-forest", layer: "zoos", toggle: "zoos" },
  animal: { label: "Animal", icon: "l-forest", text: seenText, base: 0.9, picker: "animal" },
  station: { label: "Railway station", words: "junction jn जंक्शन", icon: "t-rail", layer: "stations", toggle: "stations", top: 40 },
  metro: { label: "Metro", icon: "t-rail", toggle: "metro", text: km, base: 0.5, top: 400 },
  small_port: { label: "Port", icon: "t-port", layer: "harbours", toggle: "harbours", base: 0.1 },
  harbour: { label: "Harbour", icon: "t-port", layer: "harbours", toggle: "harbours" },
  fishing_harbour: { label: "Fishing harbour", icon: "t-port", layer: "harbours", toggle: "harbours" },
  town: { label: "Town", icon: "t-trade", layer: "towns", toggle: "towns", text: (v) => `${int(v)} people`, top: 100_000, base: 0.3 },
  temple: site("Temple"), mosque: site("Mosque"), dargah: site("Dargah"), gurdwara: site("Gurdwara"), church: site("Church"),
  buddhist: site("Buddhist site"), ashram: site("Ashram"), shared: site("Site of several faiths"), jain: site("Jain site"), synagogue: site("Synagogue"),
  place: site("Sacred place"), fort: site("Fort", "w-landmark"), palace: site("Palace", "w-landmark"), tomb: site("Tomb", "w-landmark"),
  monument: site("Monument", "w-landmark"), museum: site("Museum", "w-landmark"),
  circuit: { label: "Pilgrimage circuit", icon: "l-faith", text: (v) => `${int(v)} sites`, base: 0.95, toggle: "heritage", picker: "circuit" },
  major_port: { label: "Major port", icon: "t-port", layer: "hubs", toggle: "ports", text: (v) => `${compact(v)} tonnes a year`, base: 0.6 },
  airport: { label: "Airport", icon: "t-airport", layer: "hubs", toggle: "airports", text: (v) => `${compact(v)} passengers a year`, top: 8e7, base: 0.3 },
  world_heritage: { label: "World Heritage Site", icon: "w-landmark", layer: "wonders", toggle: "wonders", base: 0.9 },
  wonder_park: { label: "National park", icon: "w-park", layer: "wonders", toggle: "wonders", base: 0.6 },
  university: { label: "University", icon: "l-degrees", layer: "wonders", toggle: "wonders", base: 0.7 },
};

// What else people type for the mines and plants of resources.json, by type: "coal", "लौह अयस्क"; top: the size of a very big one.
const MINES = "mine, mines, mining, minerals, mineral, खनिज, खनिज संपदा, खदान, खदानें, खान, खानें, खनन";
const RESOURCE_ASKS = {
  coal_mine: { asks: `coal, coal mine, coal mines, coalfield, coalfields, coal field, coal fields, कोयला, कोयला खदान, कोयला खदानें, कोयला खान, कोयला खानें, कोयला क्षेत्र, ${MINES}`, top: 60_000 },
  iron: { asks: `iron, iron ore, iron ore mine, iron ore mines, iron mines, लोहा, लौह अयस्क, लौह-अयस्क, लौह अयस्क खान, लौह अयस्क खदान, ${MINES}` },
  bauxite: { asks: `bauxite, bauxite mines, aluminium, aluminium ore, बॉक्साइट, बाक्साइट, एल्युमिनियम, ${MINES}` },
  manganese: { asks: `manganese, manganese ore, manganese mines, मैंगनीज, मैंगनीज़, ${MINES}` }, chromite: { asks: `chromite, chromium, क्रोमाइट, ${MINES}` },
  copper: { asks: `copper, copper ore, copper mines, तांबा, ताँबा, ${MINES}` }, gold: { asks: `gold, gold mines, सोना, सोने की खान, ${MINES}` },
  lead_zinc: { asks: `lead, zinc, lead and zinc, lead zinc, सीसा, जस्ता, ${MINES}` }, uranium: { asks: `uranium, uranium mines, यूरेनियम, ${MINES}` },
  oil: { asks: "oil, crude oil, petroleum, oil fields, oilfield, पेट्रोलियम, कच्चा तेल, तेल क्षेत्र" }, gas: { asks: "natural gas, gas fields, प्राकृतिक गैस" },
  steel: { asks: "steel, steel plants, iron and steel, इस्पात, इस्पात कारखाना, स्टील" },
};

// Kinds whose `also` holds other names of the place, not a code or a sign.
const OTHER = new Set(["town", "ramsar", "small_port", "major_port", "dam", ...Object.keys(KINDS).filter((k) => KINDS[k].layer === "heritage")]);

const canalId = (name, seen) => { const n = (seen.get(name) || 0) + 1; seen.set(name, n); return n > 1 ? `${name}:${n}` : name; };

/**
 * index: search.json; opts: {stateName(abbr) → name, resourceType(id) → resources.json type or null, districtName(index into world.json counties) → name}
 * → [{name, icon, sub, also, weight (0..1), kind, id, x, y, box, layer, toggle, picker, resource, scale, code, district}]
 */
const AREAS = new Set(["national_park", "tiger_reserve", "wildlife_sanctuary"]);
export function entriesFrom(index, { stateName = (a) => a, resourceType = () => null, districtName = () => "" } = {}) {
  const col = Object.fromEntries((index?.columns || []).map((c, k) => [c, k]));
  const out = [], canals = new Map(); // two canals of one name: "Main Canal", "Main Canal:2", as in ext/waters/canals.js
  for (const r of index?.rows || []) {
    const get = (c) => r[col[c]] ?? null;
    const kind = get("kind"), res = kind.startsWith("r:") ? resourceType(kind.slice(2)) : null;
    const k = res ? { label: res.name, icon: res.icon, base: 0.4, ...RESOURCE_ASKS[res.id], text: (v) => (res.unit ? `${v < 10 ? +v.toFixed(1) : int(v)} ${res.unit}` : "") } : KINDS[kind];
    if (!k) continue;
    const size = get("size"), w = get("w"), h = get("h"), x = get("x"), y = get("y"), also = get("also");
    const base = k.base ?? 0, range = kind === "range" || kind === "plateau";
    const other = [OTHER.has(kind) ? also : null, kind === "river" ? riverAliasOf(get("name")) : null, res ? null : placeAliasOf(get("id"))].filter(Boolean).join(", ") || null;
    const weight = base + (1 - base) * (size > 0 && k.top ? Math.min(1, Math.log1p(size) / Math.log1p(k.top)) : 0) * 0.99;
    out.push({
      kind, id: range ? slug(get("name")) : kind === "canal" ? canalId(get("name"), canals) : get("id"), name: kind === "station" && also ? `${get("name")} (${also})` : get("name"), icon: k.icon, also: OTHER.has(kind) ? null : also, otherNames: other, asks: [k.asks, kind === "town" && isHillTown(get("id")) ? HILL_WORDS : null, k.toggle === "protected" && tigerReserveOf(get("name")) ? "tiger reserve, tiger reserves, बाघ अभयारण्य, बाघ रिज़र्व, टाइगर रिज़र्व" : null].filter(Boolean).join(", "), weight, x, y,
      noted: k.layer === "heritage" && !!SITE_FACTS[get("id")], // a site with a sentence of its own is one of the famous
      states: also && AREAS.has(kind) ? also.split(" ").map(stateName) : null, // a park in two states or more
      through: kind === "river" && also ? also.split(" ") : null, // the states it runs through
      box: w != null ? [x - w / 2, y - h / 2, x + w / 2, y + h / 2] : null,
      layer: k.layer || null, toggle: k.toggle || null, picker: k.picker || null, resource: !!res, scale: k.scale || 4,
      code: kind === "station" ? also : kind === "airport" ? get("id") : null, district: get("district") == null ? "" : districtName(get("district")),
      hiName: kind === "circuit" ? CIRCUITS_HI[get("id")] : range ? RANGES[get("name")]?.[0] : kind === "ramsar" ? String(also).split(", ")[0] : null,
      label: k.label, words: k.words || "", state: get("state") ? stateName(get("state")) : "",
      sub: [k.label, AREAS.has(kind) && also ? also.split(" ").map(stateName).join(", ") : get("state") ? stateName(get("state")) : null, size != null && k.text ? k.text(size) : range && RANGES[get("name")]?.[2] ? km(RANGES[get("name")][2]) : null,
        kind === "animal" ? also : null].filter(Boolean).join(" · "),
    });
  }
  return out;
}

/** What picking an entry does: go there, switch its layer on, and open its card. */
export function pickPlace(app, e) {
  if (e.pick) return e.pick(app); // a city: its own card
  app.circuit?.clear?.();
  if (e.toggle) app.ui.setMapToggle(e.toggle, true);
  if (e.resource) app.setShowResources(true);
  if (e.picker === "animal" && app.explore?.animals?.show) return app.explore.animals.show(e.id); // its card, not only its dots
  if (e.picker) return app.pickers?.[e.picker]?.(e.id, { card: true });
  const { width, height } = app.w.raw;
  if (e.box) {
    const [x0, y0, x1, y1] = e.box, pad = Math.max(10, (x1 - x0) * 0.12, (y1 - y0) * 0.12);
    app.fitBounds(Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(width, x1 + pad), Math.min(height, y1 + pad), { maxScale: 4 });
  } else app.flyTo(e.x, e.y, e.scale);
  if (e.resource) return app.openSite("resources", String(e.id), { focus: true });
  if (e.layer && e.id != null) return app.openSite(e.layer, e.id, { focus: true });
  return null;
}
