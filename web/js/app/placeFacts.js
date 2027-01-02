// The "Facts" on the card of a place (ui/siteCard.js): what can be worked out from the map's own files for every dam, peak, lake,
// river, temple, station … (its rank, a comparison, what stands on it, how far the next city is), after what was written down
// about the best known ones (web/data/place_facts.json, each with its source). A figure the data does not have gives no fact.
// No DOM, so tests/test_place_facts_js.py runs it in Node.
import { newerDistrict } from "./newerDistricts.js";
import { int, compact } from "../format.js";
import { pick, placeName, placeOf, toHindi } from "../i18n/index.js";
import { unproject } from "../ext/live/model.js";
import { AREA_KIND } from "../ext/nature/model.js";
import { RANGES } from "./regionCards.js";

const QUTUB = 72.5; // m, https://en.wikipedia.org/wiki/Qutb_Minar
const PITCH = 0.00714; // km², 105 m × 68 m, https://en.wikipedia.org/wiki/Football_pitch
const EVEREST = 8849; // m, https://en.wikipedia.org/wiki/Mount_Everest
/** The air at `m` metres as a share of the air at sea level, in the standard atmosphere (the barometric formula):
 *  https://en.wikipedia.org/wiki/Barometric_formula . Oxygen is the same 21% of the air at every height, so a breath has this share of it. */
export const airAt = (m) => (1 - (0.0065 * m) / 288.15) ** 5.2559;
const nth = (n) => `${int(n)}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
const hiNth = (n) => ({ 1: "पहला", 2: "दूसरा", 3: "तीसरा", 4: "चौथा", 6: "छठा" })[n] || `${int(n)}वां`;
const hiOf = (s) => toHindi(s) || s;

/** {n, of}: where the value of `item` stands among those of `list` (1 = the greatest), or null when it has none or is alone. */
export function rankOf(list, value, item) {
  const v = value(item);
  if (v == null) return null;
  let n = 1, of = 0;
  for (const x of list) { const q = value(x); if (q == null) continue; of++; if (q > v) n++; }
  return of < 2 ? null : { n, of };
}
// "The 3rd highest of the 306 dams on this map with a known height." word: ["highest", "ऊंचाई"]; what: ["dams", "बांधों"]. A place far
// down a long list is not told so: it would say nothing about it.
const ranked = (r, word, what, known = null) => r && r.n <= Math.max(10, r.of / 3) && pick(
  `${r.n === 1 ? "The" : `The ${nth(r.n)}`} ${word[0]} of the ${int(r.of)} ${what[0]} on this map${known ? ` with a known ${known[0]}` : ""}.`,
  `${word[1]} में ${hiNth(r.n)} स्थान: इस नक्शे पर कुल ${int(r.of)} ${what[1]} में${known ? ` (जिनका आंकड़ा ज्ञात है)` : ""}।`);
// The same inside its state, only when it leads there: a second long rank says little.
const leads = (list, value, item, word, what, state) => {
  const here = list.filter((x) => x.state === item.state), r = item.state && rankOf(here, value, item), all = rankOf(list, value, item);
  return r && r.n === 1 && r.of >= 3 && all.n > 1 ? pick(`The ${word[0]} of the ${int(r.of)} mapped in ${state(item.state)}.`, `${placeName(state(item.state))}: ${int(r.of)} ${what[1]} में ${word[1]} में पहला स्थान।`) : null;
};
const times = (x) => (x >= 10 ? int(x) : x.toFixed(1).replace(/\.0$/, ""));
const tall = (m) => m == null || m < 20 ? null : m >= QUTUB * 1.15 ? pick(`About ${times(m / QUTUB)} times as high as the Qutub Minar (72.5 m).`, `कुतुब मीनार (72.5 मी) से लगभग ${times(m / QUTUB)} गुना ऊंचा।`)
  : m > QUTUB * 0.87 ? pick("About as high as the Qutub Minar (72.5 m).", "लगभग कुतुब मीनार (72.5 मी) जितना ऊंचा।") : pick(`About ${Math.round((m / QUTUB) * 100)}% of the height of the Qutub Minar (72.5 m).`, `कुतुब मीनार (72.5 मी) की ऊंचाई का लगभग ${Math.round((m / QUTUB) * 100)}%।`);
const pitches = (km2) => (km2 == null || km2 <= 0.02 || km2 > 40 ? null : pick(`About as big as ${int(Number((km2 / PITCH).toPrecision(2)))} football pitches.`, `लगभग ${int(Number((km2 / PITCH).toPrecision(2)))} फ़ुटबॉल मैदानों जितना बड़ा।`));

const WAYS = [["north", "उत्तर"], ["north-east", "उत्तर-पूर्व"], ["east", "पूर्व"], ["south-east", "दक्षिण-पूर्व"], ["south", "दक्षिण"], ["south-west", "दक्षिण-पश्चिम"], ["west", "पश्चिम"], ["north-west", "उत्तर-पश्चिम"]];
/** How far and which way the nearest big city is (cities.json: the cities of the census), in a straight line. */
export function fromCity(cities, projection, x, y) {
  let best = null, d = Infinity;
  for (const c of cities || []) { const k = Math.hypot(c.x - x, c.y - y); if (k < d) { d = k; best = c; } }
  if (!best || d < 3 || d > 400) return null;
  const a = unproject(projection, best.x, best.y), b = unproject(projection, x, y); // true north, not the map's up
  const east = (b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180), w = WAYS[Math.round(((Math.atan2(east, b.lat - a.lat) * 180) / Math.PI + 360) / 45) % 8];
  return pick(`${int(d)} km ${w[0]} of ${best.name}, the nearest city, in a straight line.`, `सबसे नज़दीकी शहर ${placeName(best.name)} से ${int(d)} किमी ${w[1]} में, सीधी दूरी।`);
}

const names = (l, n = 4) => l.slice(0, n).map((d) => placeOf(d.id, d.name)).join(", ") + (l.length > n ? pick(` and ${int(l.length - n)} more`, ` और ${int(l.length - n)}`) : "");
const share = (a, all) => (a / all >= 0.1 ? Math.round((a / all) * 100) : ((a / all) * 100).toFixed(1));
const HOW_MANY = (n, one, many, state) => n >= 2 && state && pick(`One of ${int(n)} ${many[0]} in ${state} on this map.`, `इस नक्शे पर ${placeName(state)} के ${int(n)} ${many[1]} में से एक।`);

const by = {
  dams(d, c) {
    const l = c.waters.dams, high = (x) => x.height_m, long = (x) => x.length_m;
    const same = d.river ? l.filter((x) => x.river === d.river && x.name) : [];
    return [ranked(rankOf(l, high, d), ["highest", "ऊंचाई"], ["dams", "बांधों"], ["height", "ऊंचाई"]), leads(l, high, d, ["highest", "ऊंचाई"], ["dams", "बांधों"], c.state), tall(d.height_m),
      ranked(rankOf(l, long, d), ["longest", "लंबाई"], ["dams", "बांधों"], ["length", "लंबाई"]),
      d.water && d.water.volume != null ? ranked(rankOf(l.filter((x) => x.water), (x) => x.water.volume, d), ["biggest by the water its reservoir holds", "जलाशय के पानी"], ["dams", "बांधों"], ["reservoir", "जलाशय"]) : null,
      same.length > 1 ? pick(`One of ${int(same.length)} dams on the ${d.river} on this map.`, `इस नक्शे पर ${placeName(d.river)} नदी के ${int(same.length)} बांधों में से एक।`) : null];
  },
  lakes(l, c) {
    if (l.parts) { // a river
      const seen = new Map();
      for (const r of c.waters.rivers) if (r.full && !seen.has(r.name)) seen.set(r.name, r);
      const held = (d) => d.water?.volume ?? 0, dams = c.waters.dams.filter((d) => d.river === l.name && d.name).sort((a, b) => held(b) - held(a) || (b.height_m ?? 0) - (a.height_m ?? 0)), top = dams.filter((d) => d.height_m != null).sort((a, b) => b.height_m - a.height_m)[0];
      return [l.full ? pick(`The ${rankOf([...seen.values()], (r) => r.full, l).n === 1 ? "" : `${nth(rankOf([...seen.values()], (r) => r.full, l).n)} `}longest of the ${seen.size} rivers on this map with a published length.`, `लंबाई में ${hiNth(rankOf([...seen.values()], (r) => r.full, l).n)} स्थान: प्रकाशित लंबाई वाली ${seen.size} नदियों में।`) : null,
        dams.length ? pick(`Dams on it here, the biggest reservoir first: ${names(dams, 6)}.`, `इस पर बने बांध, सबसे बड़े जलाशय से शुरू: ${names(dams, 6)}।`) : null,
        dams.length > 1 && top ? pick(`The highest of them is ${top.name}, ${int(top.height_m)} m.`, `इनमें सबसे ऊंचा: ${placeOf(top.id, top.name)}, ${int(top.height_m)} मी।`) : null];
    }
    const area = (x) => x.figures?.area_km2 ?? x.area, dams = c.waters.dams.filter((d) => d.water === l && d.name);
    return [ranked(rankOf(c.waters.lakes, area, l), ["largest", "क्षेत्रफल"], ["lakes, tanks and reservoirs", "झीलों, तालाबों और जलाशयों"]), leads(c.waters.lakes, area, l, ["largest", "क्षेत्रफल"], ["lakes", "झीलों और जलाशयों"], c.state), pitches(area(l)),
      l.elev != null && l.elev > 0 ? pick(`Its water lies about ${int(l.elev)} m above the sea.`, `इसका पानी समुद्र तल से लगभग ${int(l.elev)} मी ऊपर है।`) : null,
      dams.length ? pick(`Held back by ${names(dams)}.`, `इसे रोकने वाला बांध: ${names(dams)}।`) : null];
  },
  falls: (f, c) => [ranked(rankOf(c.canals.falls, (x) => x.height_m, f), ["highest", "ऊंचाई"], ["waterfalls", "झरनों"], ["height", "ऊंचाई"]), tall(f.height_m),
    HOW_MANY(c.canals.falls.filter((x) => x.state === f.state).length, 0, ["waterfalls", "झरनों"], c.state(f.state))],
  canals: (k, c) => [ranked(rankOf(c.canals.canals, (x) => x.length, k), ["longest", "लंबाई"], ["canals", "नहरों"])],
  peaks(p, c) {
    const pass = p.kind === "pass", l = pass ? c.mountains.passes : c.mountains.peaks, el = (x) => x.elev_m, what = pass ? ["mountain passes", "दर्रों"] : ["peaks", "चोटियों"];
    const range = pass ? null : rangeAt(c.mountains.ranges, p.x, p.y);
    return [ranked(rankOf(l, el, p), ["highest", "ऊंचाई"], what, ["height", "ऊंचाई"]), leads(l, el, p, ["highest", "ऊंचाई"], what, c.state),
      p.elev_m >= 1000 ? pick(`${Math.round((p.elev_m / EVEREST) * 100)}% of the height of Mount Everest (8,849 m).`, `माउंट एवरेस्ट (8,849 मी) की ऊंचाई का ${Math.round((p.elev_m / EVEREST) * 100)}%।`) : null,
      p.elev_m >= 3000 ? ((air) => pick(`A breath at the top has about ${air}% of the oxygen of a breath at sea level, because the air is thinner.`, `चोटी पर हवा पतली है: वहां एक सांस में समुद्र तल के मुक़ाबले लगभग ${air}% ऑक्सीजन मिलती है।`))(Math.round(airAt(p.elev_m) * 100)) : null,
      range ? pick(`In the area of the ${range}.`, `${RANGES[range]?.[0] || range} के इलाक़े में।`) : null];
  },
  heritage(s, c) {
    const same = c.heritage.sites.filter((x) => x.kind === s.kind), here = same.filter((x) => x.state === s.state).length, when = /^\d{3,4}$/.test(s.built?.[0] || "") ? +s.built[0] : null, th = /^c(\d+)$/.exec(s.built?.[0] || "");
    const age = when ? Math.round((c.year - when) / 10) * 10 : null;
    const L = s.label.toLowerCase(), many = /s$/.test(L) ? L : /mosque|temple|church|fort|palace|tomb|monument|dargah|gurdwara|ashram|synagogue|site|place/.test(L) ? (/church$/.test(L) ? "churches" : `${L}s`) : L;
    return [age > 20 ? pick(`Begun or built about ${int(age)} years ago.`, `लगभग ${int(age)} साल पहले बना या शुरू हुआ।`) : th ? pick(`About ${int(Math.round((c.year - (+th[1] * 100 - 50)) / 100) * 100)} years old.`, `लगभग ${int(Math.round((c.year - (+th[1] * 100 - 50)) / 100) * 100)} साल पुराना।`) : null,
      here >= 2 ? pick(`One of ${int(here)} ${many} in ${c.state(s.state)} on this map, and ${int(same.length)} in India.`, `इस नक्शे पर ${placeName(c.state(s.state))} में ऐसे ${int(here)} स्थल हैं (${hiOf(s.label)}), पूरे भारत में ${int(same.length)}।`) : null,
      s.sitelinks >= 10 ? ranked(rankOf(c.heritage.sites, (x) => x.sitelinks, s), ["most written about (by the number of Wikipedias)", "विकिपीडिया की भाषाओं"], ["heritage places", "धरोहर स्थलों"]) : null];
  },
  stations(s, c) {
    const metro = c.transport.metros.flatMap((m) => m.stations.map((q) => ({ q, m, d: Math.hypot(q.x - s.x, q.y - s.y) }))).filter((o) => o.d < 1).sort((a, b) => a.d - b.d)[0];
    return [HOW_MANY(c.transport.stations.filter((x) => x.state === s.state).length, 0, ["railway stations", "रेलवे स्टेशनों"], c.state(s.state)),
      metro ? pick(`A metro station is under 1 km away: ${metro.q.name}, ${metro.m.name}.`, `1 किमी के भीतर मेट्रो स्टेशन: ${placeName(metro.q.name)}, ${placeName(metro.m.name)}।`) : null];
  },
  metro: (l, c) => [(() => { const r = rankOf(c.transport.metros, (m) => m.length_km, l.metro);
    return r && pick(`${l.metro.name} is the ${r.n === 1 ? "" : `${nth(r.n)} `}longest of the ${int(r.of)} metro systems on this map.`, `${placeName(l.metro.name)}: लंबाई में ${hiNth(r.n)} स्थान, इस नक्शे की ${int(r.of)} मेट्रो प्रणालियों में।`); })(),
    l.metro.stations.length ? pick(`${l.metro.name} has ${int(l.metro.stations.length)} stations and ${int(l.metro.length_km)} km of line on this map.`, `इस नक्शे पर ${placeName(l.metro.name)} के ${int(l.metro.stations.length)} स्टेशन और ${int(l.metro.length_km)} किमी लाइन है।`) : null],
  harbours: (h, c) => [HOW_MANY(c.transport.harbours.filter((x) => x.state === h.state).length, 0, ["smaller ports and harbours", "छोटे बंदरगाहों"], c.state(h.state))],
  wildlife(a, c) {
    const same = c.nature.areas.filter((x) => x.kind === a.kind), kind = AREA_KIND[a.kind]?.toLowerCase(), km2 = (x) => x.area;
    return [kind ? ranked(rankOf(same, km2, a), ["largest", "क्षेत्रफल"], [kind.endsWith("y") ? `${kind.slice(0, -1)}ies` : `${kind}s`, "ऐसे संरक्षित क्षेत्रों"]) : null, leads(c.nature.areas, km2, a, ["largest", "क्षेत्रफल"], ["protected areas", "संरक्षित क्षेत्रों"], c.state), pitches(a.area),
      a.animals.length > 2 ? pick(`${int(a.animals.length)} of the ${int(c.nature.animals.length)} animals this map follows have been recorded here.`, `इस नक्शे के ${int(c.nature.animals.length)} जानवरों में से ${int(a.animals.length)} यहां दर्ज हुए हैं।`) : null];
  },
  forests: (f, c) => [ranked(rankOf(c.nature.forests, (x) => x.area, f), ["largest", "क्षेत्रफल"], ["named forests", "नाम वाले जंगलों"]), pitches(f.area)],
  zoos(z, c) {
    const same = c.nature.zoos.filter((x) => x.kind === z.kind), what = { zoo: ["zoos", "चिड़ियाघरों"], safari: ["safari parks", "सफ़ारी पार्कों"], botanical_garden: ["botanical gardens", "वनस्पति उद्यानों"], park: ["city parks", "शहर के पार्कों"] }[z.kind];
    return what ? [ranked(rankOf(same, (x) => x.area_km2, z), ["largest", "क्षेत्रफल"], what, ["area", "क्षेत्रफल"]), pitches(z.area_km2)] : [];
  },
  towns: (t, c) => [t.population == null ? null : (() => { const r = rankOf(c.towns.towns.filter((x) => x.state === t.state), (x) => x.population, t);
    return r && pick(`The ${r.n === 1 ? "" : `${nth(r.n)} `}biggest of ${int(r.of)} towns of ${c.state(t.state)} in this list, which leaves out its cities.`, `${placeName(c.state(t.state))} के ${int(r.of)} कस्बों में आबादी में ${hiNth(r.n)} स्थान (शहरों को छोड़कर)।`); })()],
  hubs(h, c, kind) {
    if (kind === "port") {
      const all = c.infrastructure.ports.reduce((n, p) => n + (p.tons || 0), 0), g = h.tons_prev > 0 ? h.tons / h.tons_prev - 1 : null;
      return h.tons == null ? [] : [pick(`About ${compact(h.tons / 365)} tonnes of cargo a day.`, `रोज़ लगभग ${compact(h.tons / 365)} टन माल।`), pick(`${share(h.tons, all)}% of the cargo of all the major ports.`, `सभी बड़े बंदरगाहों के माल का ${share(h.tons, all)}%।`),
        g != null ? pick(`${Math.abs(g * 100).toFixed(1)}% ${g < 0 ? "less" : "more"} cargo than the year before.`, `पिछले साल से ${Math.abs(g * 100).toFixed(1)}% ${g < 0 ? "कम" : "ज़्यादा"} माल।`) : null];
    }
    const l = c.infrastructure.airports, all = l.reduce((n, a) => n + (a.passengers || 0), 0);
    return h.passengers == null ? [] : [ranked(rankOf(l, (a) => a.passengers, h), ["busiest", "यात्रियों"], ["airports", "हवाई अड्डों"]), pick(`About ${int(Number((h.passengers / 365).toPrecision(3)))} passengers a day.`, `रोज़ लगभग ${int(Number((h.passengers / 365).toPrecision(3)))} यात्री।`),
      h.passengers / all >= 0.01 ? pick(`${share(h.passengers, all)}% of the passengers of all the airports here.`, `यहां के सभी हवाई अड्डों के यात्रियों का ${share(h.passengers, all)}%।`) : null];
  },
  wonders(x, c) {
    const l = c.wonders.wonders.filter((q) => q.rule === x.rule), y = x.metrics?.inscribed;
    if (y) { const n = l.filter((q) => q.metrics.inscribed < y).length, same = l.filter((q) => q.metrics.inscribed === y).length; return [n === 0 ? pick(`Among India's first ${same} World Heritage Sites, listed in ${y}.`, `भारत के पहले ${same} विश्व धरोहर स्थलों में से, ${y} में शामिल।`) : pick(`India had ${int(n)} World Heritage Sites before the year it was listed; it has ${int(l.length)} now.`, `इससे पहले के साल तक भारत में ${int(n)} विश्व धरोहर स्थल थे, अब ${int(l.length)} हैं।`),
      x.metrics.area_ha ? pitches(x.metrics.area_ha / 100) : null]; }
    return x.rule === "national_parks" ? [pitches(x.metrics?.area_km2)] : [];
  },
  resources(r, c) {
    const t = c.resources.types.find((q) => q.id === r.type), same = c.resources.items.filter((q) => q.type === r.type), all = same.reduce((n, q) => n + (q.value || 0), 0);
    if (!t) return [];
    const k = same.filter((q) => q.state === r.state).length;
    return [r.value != null && rankOf(same, (q) => q.value, r) ? pick(`The ${rankOf(same, (q) => q.value, r).n === 1 ? "" : `${nth(rankOf(same, (q) => q.value, r).n)} `}biggest of the ${int(same.length)} on this map of its kind (${t.name}).`, `आकार में ${hiNth(rankOf(same, (q) => q.value, r).n)} स्थान: इस नक्शे पर ऐसे ${int(same.length)} में (${hiOf(t.name)})।`) : null,
      r.value != null && same.length > 2 ? pick(`${share(r.value, all)}% of the total of those mapped.`, `नक्शे पर दिखाए गए कुल का ${share(r.value, all)}%।`) : null,
      k > 1 ? pick(`One of ${int(k)} of its kind mapped in ${c.state(r.state)}.`, `${placeName(c.state(r.state))} में नक्शे पर ऐसे ${int(k)} में से एक।`) : same.length > 1 ? pick(`The only one of its kind mapped in ${c.state(r.state)}.`, `${placeName(c.state(r.state))} में नक्शे पर ऐसा अकेला।`) : null];
  },
  ranges(g, c) {
    const inside = c.mountains.peaks.filter((p) => g.pieces.some((r) => within(r, p.x, p.y))), top = inside.slice(0, 5);
    return [g.length ? (() => { const all = Object.values(RANGES).map((r) => ({ v: r[2] })), k = rankOf(all, (r) => r.v ?? null, { v: g.length }); return k && pick(`The ${k.n === 1 ? "" : `${nth(k.n)} `}longest of the ${k.of} ranges here with a published length.`, `लंबाई में ${hiNth(k.n)} स्थान: प्रकाशित लंबाई वाली ${k.of} पर्वतमालाओं में।`); })() : null,
      g.sub !== "Plateau" && inside.length > 1 ? pick(`${int(inside.length)} named peaks of this map lie in its area. The highest: ${top.map((p) => `${p.name} (${int(p.elev_m)} m)`).join(", ")}.`, `इसके इलाक़े में इस नक्शे की ${int(inside.length)} नाम वाली चोटियां हैं। सबसे ऊंची: ${top.map((p) => `${placeOf(p.id, p.name)} (${int(p.elev_m)} मी)`).join(", ")}।`) : null];
  },
  capitals(k, c) {
    const l = c.cities || [], city = l.find((x) => x.id === k.city);
    return city ? [pick(`${compact(city.population)} people in 2011, the ${rankOf(l, (x) => x.population, city).n === 1 ? "" : `${nth(rankOf(l, (x) => x.population, city).n)} `}biggest city in the census.`, `2011 में ${compact(city.population)} लोग, जनगणना के शहरों में ${hiNth(rankOf(l, (x) => x.population, city).n)} स्थान।`)] : [];
  },
  ramsar: (r, c) => [ranked(rankOf(c.data.nature?.ramsar || [], (x) => x.area_km2, r), ["largest", "क्षेत्रफल"], ["Ramsar wetlands", "रामसर आर्द्रभूमियों"]), pitches(r.area_km2)],
};

/** Is a point in a range (mountains.json: a rough oval)? */
function within(r, x, y) {
  const c = Math.cos(r.angle), s = Math.sin(r.angle), dx = x - r.x, dy = y - r.y;
  return ((dx * c + dy * s) / (r.length_km / 2)) ** 2 + ((-dx * s + dy * c) / (r.width_km / 2)) ** 2 <= 1;
}
/** The range a point lies in, the narrowest where several do, or null. */
const rangeAt = (ranges, x, y) => (ranges || []).filter((r) => r.kind !== "plateau" && within(r, x, y)).sort((a, b) => a.width_km - b.width_km)[0]?.name || null;

const LINES = new Set(["canals", "metro", "ranges", "regions", "circuits", "forests"]); // long or wide things: no single place to measure from
/** The facts of the thing of a card, best first: [text]. c: {state(abbr), cities, projection, year, data, and the models waters, canals,
 *  mountains, heritage, transport, nature, towns, infrastructure, resources, wonders}; one that has not loaded gives no fact. */
export function placeFacts(layer, item, c) {
  const it = item?.data && item.kind ? item.data : item, out = [];
  try { out.push(...(by[layer]?.(it, c, item.kind) || [])); } catch (err) { if (!(err instanceof TypeError)) throw err; } // a file that is not here yet
  if (!LINES.has(layer) && !it.parts && it.x != null) {
    out.push(fromCity(c.cities, c.projection, it.x, it.y));
    const { lat, lon } = unproject(c.projection, it.x, it.y);
    out.push(newerDistrict(lat, lon));
    out.push(pick(`Position: ${lat.toFixed(2)}° N, ${lon.toFixed(2)}° E.`, `स्थिति: ${lat.toFixed(2)}° उ, ${lon.toFixed(2)}° पू।`));
  }
  return out.filter(Boolean);
}
