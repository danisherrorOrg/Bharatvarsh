// "Your city in 2050": what the page says of a place, the map's colours and the address. No DOM, so tests/test_climate_2050.py runs it in Node.
// The figures are climate_2050.json (pipeline/build/climate_2050.py). Each is [the low end of the models, their median, the high end].
import { csvOf } from "../advisors/core/provenance.js";
import { pick, placeName } from "../../i18n/index.js";

const days = (v) => String(v), deg = (v) => pick(`${v.toFixed(1)} °C`, `${v.toFixed(1)} °से`), change = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + "%";
/* {id: its name in the address, say(v): a figure, low(v): the same without its unit, where a range says it once, domain, ramp: the map's colours, unit: under them, per: what 1 in the file is on the map} */
export const MEASURES = [
  { id: "hot", name: pick("Hot days", "गर्म दिन"), long: pick("Days of 35 °C and more", "35 °से और उससे गर्म दिन"), unit: pick("days a year of 35 °C and more", "साल में 35 °से और उससे गर्म दिन"), say: days, domain: [0, 200], per: 1, format: "int",
    ramp: ["#2c4a7c", "#6fa8c9", "#f3e3a2", "#f0a04b", "#cf4a2a", "#7d1420"] },
  { id: "warm", name: pick("Warm nights", "गर्म रातें"), long: pick("Nights that stay at 26 °C and more", "रातें जो 26 °से से ठंडी नहीं होतीं"), unit: pick("nights a year that stay at 26 °C and more", "साल में रातें जो 26 °से से ठंडी नहीं होतीं"), say: days, domain: [0, 250], per: 1, format: "int",
    ramp: ["#20264f", "#4a4a94", "#8a62b0", "#cf7aa6", "#f2a48a", "#fde3a7"] },
  { id: "temp", name: pick("Mean temperature", "औसत तापमान"), long: pick("Mean temperature of the year", "साल का औसत तापमान"), unit: pick("°C, mean of the year", "°से, साल का औसत"), say: deg, low: (v) => v.toFixed(1), domain: [10, 30], per: 1, format: "float",
    ramp: ["#1f2f7a", "#3f6fc0", "#b4dfe0", "#f8dd84", "#f3a045", "#d4502b", "#7d1420"] },
  { id: "rain", name: pick("Rain", "बारिश"), long: pick("Change in rain since 1995–2014", "1995–2014 से बारिश में बदलाव"), unit: pick("more or less rain in a year than in 1995–2014", "1995–2014 से साल में कितनी ज़्यादा या कम बारिश"), say: change, domain: [-0.5, 0.5], per: 0.01, format: "signed",
    ramp: ["#8a5a1c", "#d9b671", "#f2efe4", "#7cc0c4", "#14687d"] },
];
export const TIMES = ["past", "now", "2050"];
export const WAYS = ["fall", "rise"];
export const TIME_NAMES = { past: pick("1995–2014", "1995–2014"), now: pick("2020–2039, modelled", "2020–2039, मॉडल से"), 2050: pick("Around 2050", "2050 के आसपास") };
export const WAY_NAMES = { fall: pick("Emissions fall fast", "उत्सर्जन तेज़ी से घटे"), rise: pick("Emissions keep rising", "उत्सर्जन बढ़ता रहे") };
export const START = { measure: "hot", way: "rise", time: "2050", place: null };
export const measureOf = (id) => MEASURES.find((m) => m.id === id);

/** A view that can be shown: rain is a change since the past, so the past has none. */
export const fit = (v) => (v.measure === "rain" && v.time === "past" ? { ...v, time: "now" } : v);

// ---- the address: #future=hot,rise,2050,33-500100000 (a city of cities.json, or the code of a district) ----
export const formatView = (v) => [v.measure, v.way, v.time, v.place].filter(Boolean).join(",");
/** known(place) says whether there is such a place. → a view, or null when the text is none. */
export function parseView(text, known) {
  const [measure, way, time, place = null] = String(text || "").split(",");
  if (!measureOf(measure) || !WAYS.includes(way) || !TIMES.includes(time) || (place && !known(place))) return null;
  return fit({ measure, way, time, place });
}

/** One place's [low, median, high] at a time and on a way; null for the rain of the past. */
export function figure(place, { measure, way, time }) {
  const rows = place?.[measure], first = measure === "rain" ? 1 : 0; // the rain has no row for the past
  const k = time === "2050" ? 2 + WAYS.indexOf(way) : TIMES.indexOf(time);
  return rows?.[k - first] ?? null;
}
/** One place's every figure as CSV: each measure, time and way with the low end, the middle and the high end of the models. */
export function futureCsv(place) {
  const YEARS = { past: "1995–2014", now: "2020–2039", 2050: "2040–2059" }, PATH = { fall: "SSP1-2.6 (emissions fall fast)", rise: "SSP3-7.0 (emissions keep rising)" }, rows = [];
  const UNIT = { hot: "days a year of 35 °C and more", warm: "nights a year at 26 °C and more", temp: "°C, mean of the year", rain: "per cent more or less rain in a year than in 1995–2014" };
  for (const m of MEASURES) for (const time of TIMES) for (const way of time === "2050" ? WAYS : ["rise"]) {
    const r = figure(place.figures, { measure: m.id, way, time });
    if (r) rows.push([place.full, UNIT[m.id], YEARS[time], time === "2050" ? PATH[way] : "", r[0], r[1], r[2]]);
  }
  return csvOf(["Place", "Measure", "Years", "Scenario", "Low end of the models (1 in 10 is lower)", "Middle model", "High end of the models (1 in 10 is higher)"], rows,
    [["Source", "World Bank, Climate Change Knowledge Portal (CC BY 4.0), from NASA NEX-GDDP-CMIP6"], ["Note", "Modelled, not measured, also for 1995–2014 and 2020–2039. The heat of streets and buildings is not in it."]]);
}
export const rangeText = (m, r) => (r[0] === r[2] ? pick("all models agree", "सब मॉडल एक जैसे") : pick(`${(m.low || m.say)(r[0])} to ${m.say(r[2])}`, `${(m.low || m.say)(r[0])} से ${m.say(r[2])}`));

/** The view as a lens, one colour for each district. `pair` names the source, and keeps it out of `lens=`. */
export function futureLens(view, doc, county) {
  const m = measureOf(view.measure), of = doc.districts.map((p) => { const r = figure(p, view); return r ? r[1] * m.per : null; });
  return {
    id: `future-${[view.measure, view.way, view.time].join("_")}`, name: `${m.long}, ${TIME_NAMES[view.time]}${view.time === "2050" ? ` (${WAY_NAMES[view.way]})` : ""}`, icon: "l-temperature", emoji: "🌡️",
    flat: true, format: m.format, scale: "linear", domain: m.domain, higher_is: "neutral", unit: m.unit, description: "", ramp: m.ramp, source: "climate_2050",
    pair: [{ id: "future", name: m.long, unit: m.unit, source: "climate_2050" }], ofDistrict: of, values: county.map((d) => (d >= 0 ? of[d] : null)),
  };
}

/**
 * The city whose climate of now is most like a place's around 2050, in words.
 * → {text, twin: index into doc.city_ids or null, near: how alike, "close" | "rough" | "none" | "unsure", ends: the twins of the coolest and the warmest models, in words, or ""}
 */
export function twinOf(place, way, name, cityName, doc) {
  if (!place.twin) return { near: "unsure", twin: null, ends: "", text: pick(`No twin city for ${name}: the models' rain here is far from the rain measured.`, `${name} के लिए कोई जुड़वां शहर नहीं: यहां मॉडलों की बारिश नापी गई बारिश से बहुत अलग है।`) };
  const { at: [cool, mid, warm], own } = place.twin[way], said = (t) => (t ? cityName(t[0]) : pick("no city of India", "भारत का कोई शहर नहीं"));
  const ends = cool?.[0] === warm?.[0] ? (mid?.[0] === cool?.[0] ? pick("The coolest and the warmest models say the same.", "सबसे ठंडे और सबसे गर्म मॉडल भी यही कहते हैं।") : pick(`At both ends of the models: ${said(cool)}.`, `मॉडलों के दोनों छोरों पर: ${said(cool)}।`))
    : pick(`By the coolest models: ${said(cool)}. By the warmest: ${said(warm)}.`, `सबसे ठंडे मॉडलों के हिसाब से: ${said(cool)}। सबसे गर्म के हिसाब से: ${said(warm)}।`);
  if (!mid) return { near: "none", twin: null, ends, text: pick(`No city of India has a climate today like the one ${name} will have around 2050.`, `2050 के आसपास ${name} की जलवायु जैसी होगी, वैसी आज भारत के किसी शहर की नहीं।`) };
  const city = cityName(mid[0]), near = mid[1] <= doc.close ? "close" : "rough";
  const text = own <= mid[1]
    ? pick(`${name} around 2050 will still be most like ${name} today. The nearest other city is ${city}${near === "rough" ? ", though not a close match" : ""}.`,
      `2050 के आसपास भी ${name} की जलवायु सबसे ज़्यादा अपनी आज की जलवायु जैसी होगी। दूसरे शहरों में सबसे पास ${city} है${near === "rough" ? ", पर मेल पक्का नहीं" : ""}।`)
    : near === "close" ? pick(`${name} around 2050 will feel like ${city} today.`, `2050 के आसपास ${name} की जलवायु वैसी होगी जैसी आज ${city} की है।`)
      : pick(`No city is a close match for ${name} around 2050. The nearest is ${city} today.`, `2050 के आसपास ${name} की जलवायु से कोई शहर पूरा मेल नहीं खाता। सबसे पास आज ${city} है।`);
  return { near, twin: mid[0], ends, text };
}

/** Everything the page needs to find a place: doc: climate_2050.json, cities: cities.json, world: world.json. */
export function placesOf(doc, cities, world) {
  const districts = new Map(world.counties.map((c, k) => [c.code, k])), byId = new Map(cities.map((c) => [c.id, c])), stateName = new Map(world.states.map((s) => [s.code, s.name]));
  const known = (id) => Boolean(byId.has(id) ? doc.cities[id] : districts.has(id) && doc.districts[districts.get(id)]);
  const cityOf = (i) => byId.get(doc.city_ids[i]);
  /** {name, full (with its state, for a district), figures, city or district} */
  const get = (id) => {
    const c = byId.get(id), k = districts.get(id);
    if (!known(id)) return null;
    return c ? { name: placeName(c.name), full: placeName(c.name), figures: doc.cities[id], city: c }
      : { name: placeName(world.counties[k].name), full: pick(`${placeName(world.counties[k].name)} district, ${placeName(stateName.get(world.counties[k].state))}`, `${placeName(world.counties[k].name)} ज़िला, ${placeName(stateName.get(world.counties[k].state))}`), figures: doc.districts[k], district: k };
  };
  const list = cities.filter((c) => doc.cities[c.id]).map((c) => [c.id, placeName(c.name)]).sort((a, b) => a[1].localeCompare(b[1]));
  return { known, get, cityOf, list };
}
