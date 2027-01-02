// Top-bar search over states, cities, districts, the lenses and every named thing on the map (search.json, loaded when the
// box is first used; searchIndex.js): prefix matches first, then word-prefix, then all the words in any order ("taj mahal
// agra", "temple madurai"), then substring; if nothing matches, close spellings (fuzzy.js). Hindi works for the names of
// names_hi.json (loaded when somebody types Hindi) and i18n/names.hi.js, the lenses, and the words of LENS_WORDS. "waterfall"
// lists the nearest ones. Ties go to states, then cities by population, then districts, then the more important place.
import { esc, int, popShort } from "../format.js";
import { icon } from "../ui/icon.js";
import { refocus } from "../ui/infoPanel.js";
import { fuzzyDistance } from "./fuzzy.js";
import { HI_NAMES } from "../i18n/names.hi.js";
import { UI_HI } from "../i18n/ui.hi.js";
import { lang, pick, toHindi } from "../i18n/index.js";
import { aliasOf, HILL_CITIES, HILL_WORDS, hindiAliasOf } from "./aliases.js";
import { asksOf } from "./searchAsks.js";
import { hintOn, noDataOn, withoutNoData } from "./topics.js";

// Hindi is written with a half nasal letter or a dot (इन्दौर, इंदौर; मुम्बई, मुंबई): both are read as the dot. Long and
// short i and u are one letter too, since people mix them (सीहोर, सिहोर; नंदुरबार, नंदूरबार).
export const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f\u093c\u200c\u200d]/g, "").replace(/\u0901/g, "\u0902")
  .replace(/\u0919\u094d(?=[\u0915-\u0918])|\u091e\u094d(?=[\u091a-\u091d])|\u0923\u094d(?=[\u091f-\u0922])|\u0928\u094d(?=[\u0924-\u0927])|\u092e\u094d(?=[\u092a-\u092d])/g, "\u0902").toLowerCase().replace(/\u093f/g, "\u0940").replace(/\u0941/g, "\u0942").replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim();
const MAX = 8;
// A lens that was taken out, and why (pipeline/build/lenses.py HIDDEN).
const GONE = /^(droughts?|drought lens|\u0938\u0942\u0916\u093e)$/; // सूखा, as norm() writes it
export const NO_DROUGHT = ["There is no drought lens: the open rainfall data misses about two dry years in three, so it was taken out. Rainfall and Rain change are the nearest.",
  "सूखे का लेंस नहीं है: खुले वर्षा आंकड़े तीन में से लगभग दो सूखे साल नहीं पकड़ते, इसलिए उसे हटा दिया गया। वर्षा और वर्षा में बदलाव सबसे पास के लेंस हैं।"];
const isHindi = (s) => /[\u0900-\u097f]/.test(s);

// Words people type for a lens that its name does not have, in both languages: a crop inside a group, an everyday word.
const LENS_WORDS = {
  indian_visits: "tourism tourist travel holiday pilgrims visitors पर्यटन पर्यटक घूमना तीर्थ", foreign_visits: "tourism tourist travel foreigners visitors पर्यटन पर्यटक विदेशी", graduates: "education degree college university graduate शिक्षा पढ़ाई डिग्री कॉलेज स्नातक",
  unemployment: "unemployed jobless jobs बेरोजगारी बेरोज़गार", youth_unemployment: "unemployed jobless jobs young बेरोजगारी युवा", at_work: "jobs employment workers रोज़गार", women_at_work: "jobs employment महिला रोज़गार", farm_workers: "farmers agriculture jobs किसान खेती", density_2025: "people today आबादी जनसंख्या",
  crop_rice: "paddy dhan धान चावल", crop_wheat: "gehu गेहूं", crop_millets: "bajra jowar ragi बाजरा ज्वार रागी मोटा अनाज", crop_pulses: "dal gram chana tur arhar moong urad lentil दाल चना अरहर तूर मूंग उड़द मसूर",
  crop_oilseeds: "soybean soyabean soya groundnut mustard sesame sunflower सोयाबीन सोया मूंगफली सरसों तिल सूरजमुखी", crop_cotton: "kapas कपास रुई", crop_sugarcane: "ganna ईख गन्ना",
  income_per_person: "income per capita richest rich earnings आय आमदनी अमीर", irrigated: "irrigation irrigated tubewell tubewells सिंचाई नलकूप", groundwater: "ground water table borewell भूजल जलस्तर",
  main_crop: "crops crop food grain farming agriculture फसल खेती", rainfall: "best time to visit when to visit घूमने का सही समय drought dry सूखा rain बारिश बरसात वर्षा", monsoon: "rain बारिश बरसात मानसून", floods: "flood बाढ़", temperature: "weather heat तापमान मौसम", warming: "climate change global warming जलवायु बदलाव गर्मी", rainfall_change: "climate change drought जलवायु बदलाव सूखा", rainfall_recent: "rain बारिश", temperature_recent: "weather heat मौसम", hottest: "best time to visit when to visit घूमने का सही समय summer heat गर्मी लू", coldest: "best time to visit when to visit घूमने का सही समय winter frost सर्दी ठंड",
  stunting: "malnutrition nutrition hunger children health undernourished कुपोषण पोषण भूख बच्चे स्वास्थ्य", literacy: "education school read reading शिक्षा पढ़ाई", language: "languages english speakers hindi speakers speakers speak spoken mother tongue भाषा बोली", religion: "religions faith धर्म", urban: "urbanisation urbanization cities शहरीकरण", decadal_growth: "population growth जनसंख्या वृद्धि",
  phone: "mobile internet फोन मोबाइल", electricity: "power light बिजली", banking: "bank account बैंक", clean_fuel: "lpg gas cylinder ujjwala गैस", institutional_births: "hospital births maternal health अस्पताल", st: "tribal tribe tribes adivasi आदिवासी जनजाति", sc: "dalit अनुसूचित जाति", sex_ratio: "gender women लिंगानुपात महिला",
  near_hospital: "nearest hospital distance to hospital health doctor अस्पताल दूरी", near_station: "nearest station distance to railway train रेल स्टेशन दूरी", near_airport: "nearest airport distance to airport flight हवाई अड्डा दूरी", near_port: "nearest port distance to port harbour बंदरगाह दूरी",
  forest: "tree cover trees jungle जंगल पेड़", tap_water: "drinking water पानी पेयजल", latrine: "toilet शौचालय", sanitation: "toilet शौचालय", mpi_poor: "poor गरीब गरीबी", density: "people आबादी", earthquakes: "भूकंप", cyclones: "storm तूफान",
};

/**
 * opts: {cities, states (list of {name, abbr, population?}), districts (list of {name, state}, in world.json order),
 *        onPick({kind:'city'|'district'|'state', city?, index?}), placeAt(entry) → {x, y} (map km) or null}
 */
export function initSearch(opts) {
  const input = document.getElementById("search-input");
  const box = document.getElementById("search-results");
  if (!input || !box) return { focus() {}, close() {}, get isOpen() { return false; } };
  // The longest placeholder that the box has room for (its width follows the language and "Bigger text").
  const ruler = document.createElement("canvas").getContext?.("2d");
  const setPlaceholder = () => {
    if (!ruler) return; // no canvas: the tests
    const css = getComputedStyle(input), room = input.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - 2;
    ruler.font = `${css.fontSize} ${css.fontFamily}`;
    const text = ["Search a place or a topic", "Search places"].find((t) => ruler.measureText((lang() === "hi" && toHindi(t)) || t).width <= room) || "Search";
    if (input.dataset.hint !== text) { input.dataset.hint = text; input.placeholder = text; }
  };
  setPlaceholder();
  if (typeof ResizeObserver === "function") new ResizeObserver(setPlaceholder).observe(input);

  const entries = [];
  let loading = 0, asked = false; // files on their way; whether the places were asked for
  for (const c of opts.cities || []) {
    entries.push({ kind: "city", city: c, name: c.name, n: norm(c.name), full: norm(c.full), pop: c.population || 0,
      sub: c.full || "", label: c.name });
  }
  (opts.states || []).forEach((s, index) => {
    if (!s) return;
    entries.push({ kind: "state", index, name: s.name, n: norm(s.name), full: norm(s.abbr), abbr: (s.abbr || "").toLowerCase(),
      pop: s.population || 0, sub: s.type === "ut" ? "Union territory" : "State", label: s.name });
  });

  (opts.districts || []).forEach((d, index) => {
    if (!d?.name) return;
    entries.push({ kind: "district", index, name: d.name, state: d.state, n: norm(d.name), full: "", pop: 0, sub: `District · ${d.state || ""}`, label: d.name });
  });
  for (const e of entries) {
    const st = e.kind === "district" ? e.state : null;
    e.alias = norm(`${aliasOf(e.name, st)} ${hindiAliasOf(e.name, st)}`);
    e.also2 = [aliasOf(e.name, st), ...hindiAliasOf(e.name, st).split(" ")].join(",");
  }
  // Every entry also knows its state, so "aurangabad bihar" and "taj mahal uttar pradesh" find the right one.
  const stateNames = new Map((opts.states || []).filter(Boolean).map((s) => [s.abbr, s.name]));
  let names = null, written = {}; // names_hi.json, and the Hindi names written by hand (i18n/places.hi.js), once loaded
  const hindiName = (e) => e.hiName || HI_NAMES[e.name] || (e.kind === "lens" ? UI_HI[e.name] : null) || (!names ? null
    : e.kind === "district" ? names.districts[e.index] : e.kind === "city" ? names.cities[e.city.id]
      : e.place?.kind === "river" || e.place?.kind === "canal" ? names.rivers[e.name] : e.id != null && !e.place?.resource ? names.places[e.id] : null) || (e.kind === "place" && written[e.name]) || null;
  const finish = (e, more = e.more || "") => {
    e.more = more;
    e.hiLabel = hindiName(e);
    e.hi = norm(e.hiLabel || "");
    e.exact = new Set([e.n, e.alias, e.hi, ...String(e.also2 || "").split(",").map(norm)].filter(Boolean));
    e.words = ` ${[e.n, e.full, e.alias, e.hi, norm(more)].filter(Boolean).join(" ")}`;
    return e;
  };
  // The Hindi names: at once in the Hindi interface, else when somebody types Hindi.
  let namesAsked = false;
  function loadNames() {
    if (namesAsked || !opts.loadNames) return;
    namesAsked = true;
    loading++;
    Promise.all([opts.loadNames(), import("../i18n/places.hi.js")]).then(([d, m]) => {
      written = m.SITES_HI;
      names = d;
      if (d) for (const e of entries) finish(e);
    }).catch((err) => console.warn("the Hindi names failed to load", err)).finally(loaded);
  }
  for (const e of entries) finish(e, e.kind === "city" ? `city शहर ${(e.city.states || []).map((a) => `${stateNames.get(a) || a} ${HI_NAMES[stateNames.get(a)] || ""}`).join(" ")}` : e.kind === "district" ? `${e.state} district zila jila जिला ${HI_NAMES[e.state] || ""}` : e.kind === "state" ? "state राज्य प्रदेश" : "");
  for (const l of opts.lenses || []) {
    entries.push(finish({ kind: "lens", lens: l, icon: l.icon, name: l.name, n: norm(l.name), full: "", alias: "", asked: norm(LENS_WORDS[l.id]), pop: 0, sub: "Lens: colours the map", label: l.name }, `lens map लेंस ${LENS_WORDS[l.id] || ""}`));
  }
  const KIND = { state: 0, city: 1, lens: 2, district: 3, place: 4 };
  const KIND2 = { city: 0, state: 1, district: 3 }; // of two places somebody travels between
  // A great river (some 400 km and more) typed by its whole name comes before the district named after it: Narmada, Krishna.
  // A peak or a pass comes after the temple or the town of its name: Kedarnath.
  const order = ([s, e, , q]) => (s === 0 && e.place?.layer === "peaks" ? 4.5 : s === 0 && e.place?.kind === "river" && e.place.weight > 0.8 && e.exact.has(q) ? 2.5 : KIND[e.kind]);
  const asksFor = (e, q) => (!!e.kindWord && (e.kindWord === q || `${e.kindWord}s` === q || `${e.kindWord}es` === q || e.kindWordHi === q)) || !!e.asks?.includes(q);
  const HILL = HILL_WORDS.split(",").map(norm);
  for (const e of entries) if (e.kind === "city" && HILL_CITIES.has(e.name)) e.asks = HILL;
  // Temples, forts and hill stations: the famous first, not the nearest. A hill station that is a city comes first of all.
  const fame = (e) => (e.place?.kind === "topic" ? 9 : e.kind === "place" ? e.pop + (e.place.noted ? 0.3 : 0) : 2 + e.pop / 1e9);
  const byFame = (e) => e.kind !== "place" || e.place.layer === "heritage" || e.place.resource || e.place.kind === "topic" || e.asks === HILL || e.asks?.includes(HILL[0]);

  let results = [];
  let nearest = false; // the query names a kind of thing
  let guessed = false; // nothing matched as typed: the results are close spellings
  let sure = false; // the first close spelling is good enough for Enter
  let sel = -1;

  // "चना" is the pulse before the Chenab (चनाब), "bajra" the millet before Bajranggarh; but "dal" is Dal Lake before the lentils.
  function score(e, q, tokens) {
    const s = byName(e, q, tokens);
    if (e.kind !== "lens" || nearest || !` ${e.asked} `.includes(` ${q} `)) return s;
    return q.length > 3 && e.lens.id.startsWith("crop_") ? Math.min(s < 0 ? 9 : s, 0.9) : s < 0 || s > 1.2 ? 1.2 : s;
  }
  function byName(e, q, tokens) {
    if (e.abbr && e.abbr === q) return 0;
    if (nearest) return asksFor(e, q) ? 0 : -1;
    // A power plant or a mine named after a place comes after the place itself.
    if (e.exact.has(q)) return e.place?.resource ? 1 : 0;
    // "kashi" is Varanasi before Kashipur: a whole word of a city's, district's or state's other names.
    if (q.length > 3 && e.kind !== "place" && e.alias && ` ${e.alias} `.includes(` ${q} `)) return 0.5;
    // "elephant" is the animal before Elephanta: a whole word counts for more than the start of one.
    if (e.place?.kind === "animal" && ` ${e.n} `.includes(` ${q} `)) return 0;
    if (e.n.startsWith(q)) return e.kind === "place" && e.n[q.length] !== " " ? 1.5 : 1;
    if ((" " + e.n).includes(" " + q)) return 2;
    if (e.alias && (" " + e.alias).includes(" " + q)) return 2;
    if ((" " + e.full).includes(" " + q)) return 3;
    if (e.code && e.code === q) return 0; // a station's or an airport's code
    if (e.hi && (" " + e.hi).includes(" " + q)) return e.kind === "place" && !` ${e.hi} `.includes(` ${q} `) ? 1.4 : 1;
    if (tokens.length > 1 && tokens.every((t) => e.words.includes(" " + t))) return tokens.some((t) => !KIND_WORDS.has(t) && (` ${e.n} `.includes(` ${t} `) || e.exact.has(t))) ? 3.5 : 4; // "sehore station" is Sehore's own before the others of its district
    if (tokens.length === 1 && (e.kind === "place" || e.kind === "lens") && e.words.includes(" " + q)) return 5;
    if (e.n.includes(q)) return 6;
    if (e.full.includes(q)) return 7;
    return -1;
  }

  // Words that say what a place is, not what it is called: "mundra port" finds the town of Mundra when no port has the name.
  const wordSet = (s) => new Set(s.split(" ").map(norm));
  const KIND_WORDS = wordSet("port station railway junction jn temple mandir fort dam lake river airport city town district state beach park जिला शहर मंदिर नदी");
  const PRAISE = wordSet("best top famous good great popular list of in the all near biggest largest tallest highest in with near what are which सबसे बड़ा बड़े बड़ी ऊंचा ऊंचे अच्छे प्रसिद्ध मशहूर में के की का सभी");

  // "best beaches", "Ramsar sites in Kerala", "केरल के मंदिर": the best known of a kind, in a state, district or city when one is named.
  function kindIn(q) {
    const words = q.split(" ").filter((t) => !PRAISE.has(t)), said = words.join(" ");
    if ((words.length === q.split(" ").length && words.length < 2) || entries.some((e) => e.exact.has(q))) return [];
    const kindOf = (w) => w && entries.some((e) => asksFor(e, w));
    let kind = "", at = "";
    for (let n = words.length; n > 0 && !kind; n--) {
      if (kindOf(words.slice(0, n).join(" "))) [kind, at] = [words.slice(0, n), words.slice(n)].map((a) => a.join(" "));
      else if (kindOf(words.slice(-n).join(" "))) [kind, at] = [words.slice(-n), words.slice(0, -n)].map((a) => a.join(" "));
    }
    if (!kind || (kind === said && said === q)) return [];
    const where = at && entries.filter((e) => e.kind !== "place" && e.kind !== "lens" && (e.exact.has(at) || e.abbr === at || (e.kind === "state" && at.length > 4 && ` ${e.n} ${e.hi}`.includes(` ${at} `)))).sort((a, b) => KIND[a.kind] - KIND[b.kind])[0];
    if (at && at !== "india" && at !== norm("भारत") && !where) return [];
    const inside = (e) => !where || (e.kind === "city" ? where.kind === "state" && e.city.states?.includes(where.abbr.toUpperCase())
      : where.kind === "state" ? e.place.state === where.name || e.place.through?.includes(where.abbr.toUpperCase()) || String(e.place.sub).includes(where.name) : e.place.district === where.name);
    return entries.filter((e) => (e.kind === "place" || e.kind === "city") && asksFor(e, kind) && inside(e)).sort((a, b) => fame(b) - fame(a)).slice(0, MAX);
  }

  // "Kochi to Goa", "उज्जैन से पुणे तक": [the first place, the second], or null.
  function twoPlaces(text) {
    const q = norm(text).replace(/^(?:how far is|(?:distance|trains?|bus|flights?|route|road)(?: between| from)?) /, "").replace(/ (?:distance|trains?|bus|flights?|route|road|कीतनी दूर|कीतनी दूरी|की दूरी|दूरी)$/, "").replace(/ तक$/, "");
    // "Jammu and Kashmir" is one name: "and" joins two places only when a distance is asked for.
    const m = (/distance|between|दूर/.test(norm(text)) ? / (?:to|se|from|and|से|और) / : / (?:to|se|से) /).exec(q);
    if (!m || entries.some((e) => e.exact.has(q))) return null;
    const one = (t) => entries.filter((e) => (e.exact.has(t) || (t && e.alias && ` ${e.alias} `.includes(` ${t} `) && e.kind !== "place")) && opts.placeAt?.(e))
      .sort((a, b) => (KIND2[a.kind] ?? 2) - (KIND2[b.kind] ?? 2) || b.pop - a.pop)[0];
    const a = one(q.slice(0, m.index)), b = one(q.slice(m.index + m[0].length));
    return a && b && a !== b ? [a, b] : null;
  }
  let pair = null; // the two places asked for, for the line above the list

  // Of two that sound alike (सीहोर, सिहोर) the one spelled as typed comes first.
  let raw = "";
  const spelt = (e) => (raw && e.kind === "place" && e.hiLabel?.includes(raw) ? 1 : 0);

  // The small words of a question: "which states grow rice", "सबसे ज़्यादा साक्षरता कहां है". They block a match only where the whole text finds nothing.
  const SMALL = wordSet("which what where who whose how much many is are was were do does did has have had there here the a an of in on at for to from by with and or most least more less highest lowest top biggest largest best worst show me tell find list all state states district districts place places city cities india indian grow grows grown growing produce produces rate figure figures number percentage share कौन कौनसा कौनसे कौनसी सा से सी कहां कहाँ किस किन कितना कितने कितनी की के का को में पर है हैं था थे सबसे ज़्यादा ज्यादा अधिक कम राज्य राज्यों ज़िला ज़िले ज़िलों जगह शहर शहरों भारत उगता उगाता उगते उगाते उगती होता होती होते दिखाओ बताओ");
  const coreOf = (q) => q.split(" ").filter((t) => !SMALL.has(t)).join(" ");
  // "which states …": the lens then opens with its states in order.
  const ofStates = (text) => /\b(which|what|top|best) (\S+ )?states?\b|\bstates? (that|which|with|grow|by)\b|(कौन|किस|किन)\S*( से| सा)? राज्य/.test(text.toLowerCase());
  const topic = (name) => entries.find((e) => e.place?.kind === "topic" && e.name === name);
  const stateIn = (q) => entries.find((e) => e.kind === "state" && [...e.exact].some((n) => n.length > 2 && ` ${q} `.includes(` ${n} `)));

  // "outline map of Maharashtra": Map to print, set to that state.
  function printOf(q) {
    const map = /\b(outline|blank|printable|print)\b|छापने|रेखा मानचित्र|खाली नक्शा/.test(q) && topic("Map to print"), state = map && stateIn(q);
    if (!state) return [];
    const abbr = state.abbr.toUpperCase(), go = (app) => app.explore?.print.open(abbr);
    return [{ ...map, label: `${map.name}: ${state.name}`, hiLabel: `${map.hiLabel}: ${state.hiLabel || state.name}`, place: { ...map.place, pick: go } }, state];
  }
  // "electricity Bihar": the lens with the place's card beside it.
  function together(parts) {
    const lens = parts.find((e) => e.kind === "lens"), at = parts.find((e) => ["state", "district", "city"].includes(e.kind));
    if (!lens || !at || !parts.slice(0, 2).includes(lens)) return [];
    const go = (app) => { app.setLens(lens.lens); at.kind === "city" ? app.selectCity(at.city, { fly: true }) : at.kind === "state" ? app.selectState(at.index, { fly: true }) : app.selectState(at.index >= 0 ? app.w.raw.counties[at.index].state : null, { district: at.index, fly: true }); };
    return [{ kind: "place", name: `${lens.name}, ${at.name}`, label: `${lens.name}: ${at.label}`, hiLabel: `${lens.hiLabel || lens.name}: ${at.hiLabel || at.name}`, sub: "The lens, with the card of the place", icon: lens.icon, pop: 0, exact: new Set(), place: { kind: "both", name: `${lens.name}: ${at.name}`, pick: go } }];
  }

  // "compare A and B", "places near X", "Ahmedabad growth", "richest states", "crops" (searchAsks.js), or null.
  const LEVELS = { city: 0, state: 1, district: 2 };
  function named(text, kinds) {
    const q = norm(text), fits = (e) => kinds.includes(e.kind) && (e.kind !== "place" || e.place.x != null);
    if (!q) return [];
    const whole = entries.filter((e) => fits(e) && (e.exact.has(q) || e.abbr === q));
    const list = whole.length ? whole : entries.filter((e) => fits(e) && e.kind !== "place" && fuzzyDistance(q, isHindi(q) ? [e.hi] : [e.n, e.alias]) >= 0);
    return list.sort((a, b) => (LEVELS[a.kind] ?? 3) - (LEVELS[b.kind] ?? 3) || b.pop - a.pop);
  }
  const own = (name, hi, sub, ic, go) => ({ kind: "place", name, label: name, hiLabel: hi, sub, icon: ic, pop: 0, exact: new Set(), place: { kind: "both", name, hi, pick: go } });
  function asked2(text) {
    const ask = asksOf(text);
    if (!ask) return null;
    if (ask.kind === "lenses") {
      const list = ask.first.map((id) => entries.find((e) => e.lens?.id === id) || topic(id)).filter(Boolean);
      return ask.table ? list.map((e) => (e.kind === "lens" ? { ...e, sub: "Lens, with the states in order", table: ask.table } : e)) : list;
    }
    if (ask.kind === "compare") {
      const a = named(ask.a, ["city", "state", "district"]), b = named(ask.b, ["city", "state", "district"]);
      // Both at one level: that of the words, else the first that both have.
      const level = [ask.level, "city", "state", "district"].find((k) => k && a.some((e) => e.kind === k) && b.some((e) => e.kind === k));
      const x = a.find((e) => !level || e.kind === level), y = b.find((e) => e !== x && (!level || e.kind === level));
      if (!x || !y) return null;
      const hi = (e) => e.hiLabel || e.name, go = (app) => app.explore?.compare.show([x, y].map((e) => (e.kind === "city" ? `c:${e.city.id}` : e.kind === "state" ? `s:${e.abbr.toUpperCase()}` : `d:${app.w.raw.counties[e.index].code}`)));
      return [own(`Compare ${x.name} and ${y.name}`, `${hi(x)} और ${hi(y)} की तुलना`, "Side by side, every figure", "table", go), x, y];
    }
    if (ask.kind === "near") {
      const at = named(ask.at, ["city", "state", "district", "place"]);
      return at.length ? at.slice(0, 3).map((e, i) => (i ? e : { ...e, sub: [e.sub, pick("sights on its card", "देखने की जगहें कार्ड में")].filter(Boolean).join(" · ") })) : null;
    }
    const city = named(ask.at, ["city"])[0];
    if (!city || !(city.exact.has(norm(ask.at)))) return null;
    return [own(`${city.name}: growth since 1975`, `${city.hiLabel || city.name}: 1975 से बढ़त`, "The ground under buildings, year by year", "l-developed", (app) => app.explore?.grow.open(city.city.id)), city];
  }

  function query(text) {
    const got = loading ? null : asked2(text);
    if (got) { guessed = nearest = false; pair = null; return got.slice(0, MAX); }
    const out = answer(text), hint = loading ? null : hintOn(text.toLowerCase());
    if (!hint) return out;
    const first = hint.first.map((id) => entries.find((e) => e.lens?.id === id) || topic(id)).filter(Boolean);
    const q = norm(text), rest = guessed === true ? [] : out.filter((e) => !first.includes(e) && (e.kind !== "place" || ["topic", "both"].includes(e.place.kind) || e.exact.has(q)));
    guessed = false;
    return [...first, ...rest].slice(0, MAX);
  }
  function answer(text) {
    const q = norm(text), core = coreOf(q), print = printOf(q);
    pair = null;
    if (print.length) { guessed = nearest = false; return print; }
    const out = exactly(text);
    if (loading || guessed === false || guessed === "pair" || !core || core === q) return out;
    const said = guessed, again = exactly(core);
    if (again.length && guessed !== true) return ofStates(text) ? again.map((e) => (e.kind === "lens" && !isLive(e.lens) ? { ...e, sub: "Lens, with the states in order", table: "states" } : e)) : again;
    guessed = said;
    return out;
  }
  const isLive = (l) => l.live;

  function exactly(text) {
    raw = isHindi(text) ? text.trim().split(/\s+/)[0] : "";
    const q = norm(text);
    pair = loading ? null : twoPlaces(text);
    if (pair) { guessed = "pair"; return [...pair]; }
    const some = loading ? [] : kindIn(q);
    if (some.length) { guessed = nearest = false; return some; }
    const out = famousFirst(q, find(q));
    if (out.length && !guessed) return out;
    const rest = q.split(" ").filter((t) => !KIND_WORDS.has(t)).join(" ");
    if (loading) return out;
    if (!rest || rest === q) {
      const parts = byWord(q);
      if (parts.length) return inParts(parts);
      guessed = out.length > 0;
      return out;
    }
    const more = find(rest), near = guessed;
    guessed = more.length > 0 || out.length > 0;
    if (more.length && !near) return more;
    // "literacy rate bihar", "train from Delhi to Agra": nothing has all the words, so what each of them names.
    const parts = byWord(q);
    if (parts.length) return inParts(parts);
    guessed = more.length > 0 || out.length > 0;
    return out.length ? out : more;
  }

  // "tigr" is a slip for the tiger before it is the start of Tigra Dam: an animal one letter away comes before places that only start so.
  function famousFirst(q, out) {
    if (guessed || nearest || q.length < 4 || q.includes(" ") || !out.length || out[0].kind !== "place" || out.some((e) => e.exact.has(q))) return out;
    const slip = entries.filter((e) => e.place?.kind === "animal" && !out.includes(e) && e.n.split(" ").some((w) => Math.abs(w.length - q.length) < 2 && fuzzyDistance(q, [w]) === 1))
      .concat(out.filter((e) => e.place?.kind === "animal"));
    return [...slip, ...out.filter((e) => !slip.includes(e))].slice(0, MAX);
  }

  const FILLER = wordSet("rate rates map of the in from to for and by near nearby where is are what which how many much best top list all train trains bus flight route road distance between with on at a an show me my का की के में से तक और कहां क्या है दर नक्शा सबसे");
  function inParts(parts) {
    const both = together(parts);
    guessed = both.length ? "both" : "parts";
    return [...both, ...parts].slice(0, MAX);
  }
  function byWord(q) {
    const words = q.split(" ").filter((t) => (t.length > 2 || entries.some((e) => e.abbr === t)) && !FILLER.has(t));
    if (q.split(" ").length < 2) return [];
    const out = [];
    for (const t of words) {
      const hits = [];
      for (const e of entries) { const s = score(e, t, [t]); if ((s >= 0 && s < 1) || (e.kind === "lens" && s >= 0 && s <= 1.2)) hits.push([s, e]); }
      hits.sort((a, b) => a[0] - b[0] || KIND[a[1].kind] - KIND[b[1].kind] || b[1].pop - a[1].pop);
      out.push(...hits.slice(0, 2).map((x) => x[1]).filter((e) => !out.includes(e)));
    }
    return out.slice(0, MAX);
  }

  function find(q) {
    guessed = false;
    if (!q) return [];
    const out = [], tokens = q.split(" ");
    // The name of a kind of thing ("waterfall", "झरना"): the ones nearest to the middle of the map.
    nearest = !!opts.distance && entries.some((e) => asksFor(e, q));
    const famous = nearest && entries.some((e) => asksFor(e, q) && byFame(e));
    // "मूंग" is the lentil before Munger (मुंगेर): a crop's whole name counts for more than the start of a longer one.
    const crop = !nearest && entries.some((e) => e.kind === "lens" && ` ${e.asked} `.includes(` ${q} `));
    for (const e of entries) {
      let s = score(e, q, tokens);
      if (crop && s === 1 && !(e.kind === "lens" && ` ${e.asked} `.includes(` ${q} `)) && !` ${e.n} ${e.hi} `.includes(` ${q} `)) s = 1.3;
      if (s >= 0) out.push([s, e, 0, q]);
    }
    if (!out.length && !loading) {
      for (const e of entries) {
        const d = fuzzyDistance(q, isHindi(q) ? [e.hi] : [e.n, e.alias]);
        if (d >= 0) out.push([d, e]);
      }
      guessed = out.length > 0;
      // A close spelling is opened by Enter only when it is a state, city, district, lens or a well-known place, and really close.
      sure = out.some(([d, e]) => d <= 1 && (e.kind !== "place" || e.pop >= 0.7));
      if (sure) out.forEach((x) => { if (x[1].kind === "place" && x[1].pop < 0.7) x[0] += 1; });
    }
    if (nearest) out.forEach((x) => { x[2] = famous ? -fame(x[1]) : opts.distance(x[1].place); });
    out.sort((a, b) => nearest ? a[2] - b[2] : a[0] - b[0] || order(a) - order(b) || spelt(b[1]) - spelt(a[1]) || b[1].pop - a[1].pop);
    return out.slice(0, MAX).map((x) => x[1]);
  }

  function position() {
    const r = input.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
    box.style.top = r.bottom + 6 + "px";
    box.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left)) + "px";
    box.style.width = width + "px";
  }

  const WHERE = "a state, city, town, district, lens, river, lake, dam, peak, park, station, airport, port, factory, temple, fort, highway or other site";
  // Somebody who types Hindi is answered in Hindi, whatever the interface's language.
  const say = (en, hi) => (lang() === "hi" || isHindi(input.value) ? hi : en);
  const typed = () => esc(input.value.trim());
  const labelOf = (e) => ((lang() === "hi" || isHindi(input.value)) && e.hiLabel) || e.label;
  // The English name goes under the Hindi one (data-en: the page does not translate it back); a topic's says nothing more.
  const subOf = (e) => (labelOf(e) === e.label ? esc(e.sub) : [e.place?.kind === "topic" ? null : `<span data-en>${esc(e.label)}</span>`, esc(e.sub.split(" · ").map((p) => HI_NAMES[p] || toHindi(p) || p).join(" · "))].filter(Boolean).join(" · "));
  function distanceText() {
    const [a, b] = pair, p = opts.placeAt(a), q = opts.placeAt(b), km = int(Math.hypot(p.x - q.x, p.y - q.y));
    const name = (e) => esc(labelOf(e)), middle = (e) => (e.kind === "state" || e.kind === "district");
    return say(`${name(a)} to ${name(b)}: about ${km} km in a straight line, not by road.`, `${name(a)} से ${name(b)}: सीधी रेखा में लगभग ${km} किमी, सड़क से नहीं।`)
      + (middle(a) || middle(b) ? say(` Measured to the middle of ${name(middle(a) ? a : b)}${middle(a) && middle(b) ? ` and ${name(b)}` : ""}.`, ` ${name(middle(a) ? a : b)}${middle(a) && middle(b) ? ` और ${name(b)}` : ""} के बीच के बिंदु से नापी गई।`) : "");
  }
  const hintNote = () => { const n = hintOn(input.value.toLowerCase()); return n && say(...n.text); };
  const noNote = () => { const n = noDataOn(input.value.toLowerCase()); return n && say(n[0], n[1]); };
  function render() {
    if (!results.length && loading && input.value.trim()) {
      box.innerHTML = `<div class="sr-empty">${say("Looking through the places on the map…", "नक्शे की जगहों में खोज रहे हैं…")}</div>`;
      box.hidden = false;
      position();
      return;
    }
    if (!results.length) {
      box.innerHTML = input.value.trim() ? `<div class="sr-empty" data-en>${noNote() || say(`Nothing here matches “${typed()}”. You can search for ${WHERE}.`,
        `“${typed()}” से मिलता यहां कुछ नहीं है। आप राज्य, शहर, कस्बा, ज़िला, लेंस, नदी, झील, बांध, चोटी, उद्यान, स्टेशन, मंदिर, किला या कोई और जगह खोज सकते हैं।`)}</div>` : "";
      box.hidden = !input.value.trim();
      input.setAttribute("aria-expanded", String(!box.hidden));
      input.removeAttribute("aria-activedescendant");
      if (!box.hidden) position();
      return;
    }
    const none = hintNote() || noNote();
    const gone = GONE.test(norm(input.value)) ? `<div class="sr-guess" role="note">${say(NO_DROUGHT[0], NO_DROUGHT[1])}</div>` : none ? `<div class="sr-guess" role="note">${none}</div>` : "";
    box.innerHTML = gone + (guessed === "pair" ? `<div class="sr-guess" role="note">${distanceText()}</div>` : guessed === "parts" ? `<div class="sr-guess" role="presentation">${say("Nothing has all these words. What each one finds:", "इन सब शब्दों वाला कुछ नहीं है। हर शब्द से यह मिलता है:")}</div>` : guessed === "both" ? "" : guessed ? `<div class="sr-guess" role="presentation">${say(`Nothing is spelled “${typed()}”. Did you mean:`, `“${typed()}” नाम का कुछ नहीं मिला। क्या आप यह खोज रहे हैं:`)}</div>` : "") + results
      .map((e, i) => `<div class="sr-item ${i === sel ? "sel" : ""}" role="option" id="sr-${i}" aria-selected="${i === sel}" data-i="${i}">
        <span class="sr-ic">${e.kind !== "city" ? icon(e.icon || "terrain", "🗺️", { size: 16 }) : icon("pop", "🏙️", { size: 16 })}</span>
        <span class="sr-main"><b>${esc(labelOf(e))}</b><span class="sr-sub">${subOf(e)}</span></span>
        <span class="sr-pop">${e.pop && e.kind !== "place" ? popShort(e.pop) : ""}</span></div>`)
      .join("");
    box.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (sel >= 0) input.setAttribute("aria-activedescendant", `sr-${sel}`);
    else input.removeAttribute("aria-activedescendant");
    position();
  }

  function choose(i) {
    const e = results[i];
    if (!e) return;
    close();
    input.value = "";
    input.blur();
    if (e.kind === "place" || e.kind === "lens") opts.onPick(e); // (a lens with `table`: its table opens, too)
    else opts.onPick(e.kind === "city" ? { kind: "city", city: e.city } : { kind: e.kind, index: e.index });
  }

  function close() {
    box.hidden = true;
    results = [];
    sel = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  // The names of everything else on the map, once.
  function loadPlaces() {
    if (asked || !opts.loadPlaces) return;
    asked = true;
    loading++;
    opts.loadPlaces().then((list) => {
      for (const e of list || []) entries.push(finish({ ...e, kind: "place", place: e, n: norm(e.name), full: "", alias: norm(e.otherNames), also2: e.otherNames, pop: e.weight, label: e.name,
        code: norm(e.code), kindWord: norm(e.label), kindWordHi: norm(UI_HI[e.label]), asks: String(e.asks || "").split(",").map(norm).filter(Boolean) }, `${(e.kind !== "river" && e.also) || ""} ${e.district || ""} ${e.state} ${HI_NAMES[e.state] || ""} ${e.label} ${UI_HI[e.label] || ""} ${e.words || ""}`));
    }).catch((err) => console.warn("the search index failed to load", err)).finally(loaded);
  }
  // What was found, read out once the typing stops: the list itself says nothing to a screen reader until it is entered.
  let sayT = 0;
  function readOut() {
    clearTimeout(sayT);
    if (!opts.announce || !input.value.trim()) return;
    sayT = setTimeout(() => {
      if (loading || box.hidden || !input.value.trim()) return;
      const n = results.length, note = box.querySelector(".sr-guess, .sr-empty")?.textContent || "";
      opts.announce([note, n ? say(`${n} result${n === 1 ? "" : "s"}. First: ${labelOf(results[0])}.`, `${n} ${n === 1 ? "नतीजा" : "नतीजे"}। पहला: ${labelOf(results[0])}।`) : ""].filter(Boolean).join(" "));
    }, 700);
  }
  function ask() {
    results = query(input.value);
    // No guesses at a word the map has nothing on ("jute" is not Jude's Church), only at what else was typed ("crime rate bihar").
    // Nor does it open a place that only starts like the word ("खाद" is not Khadda).
    const q = norm(input.value), first = results[0], other = first && first.kind !== "lens" && !first.exact.has(q) && !asksFor(first, q);
    if ((guessed || other) && !loading && noNote()) {
      const rest = withoutNoData(input.value.toLowerCase());
      results = rest && rest !== input.value.toLowerCase().trim() ? query(rest) : [];
      if (guessed === true) results = [];
    }
    sel = results.length && (guessed !== true || sure) ? 0 : -1; // Enter does not open a wild guess
    render();
    readOut();
  }
  function loaded() {
    loading--;
    if (document.activeElement !== input || !input.value.trim()) return;
    ask();
  }
  input.addEventListener("input", () => {
    loadPlaces();
    if (isHindi(input.value)) loadNames();
    ask();
  });
  let from = null; // what had the focus before the box, for Esc
  input.addEventListener("focus", (e) => {
    from = e.relatedTarget;
    loadPlaces();
    if (input.value.trim()) {
      ask();
    }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      render();
      box.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (sel >= 0) choose(sel);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!box.hidden && input.value) { input.value = ""; close(); }
      else { close(); refocus(from); }
    }
  });
  input.addEventListener("blur", () => setTimeout(() => {
    if (document.activeElement !== input) close();
  }, 150));
  box.addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus in the input
  box.addEventListener("click", (e) => {
    const it = e.target.closest(".sr-item");
    if (it) choose(+it.dataset.i);
  });
  box.addEventListener("pointermove", (e) => {
    const it = e.target.closest(".sr-item");
    if (it && +it.dataset.i !== sel) {
      sel = +it.dataset.i;
      box.querySelectorAll(".sr-item").forEach((x, i) => {
        x.classList.toggle("sel", i === sel);
        x.setAttribute("aria-selected", String(i === sel));
      });
    }
  });
  window.addEventListener("resize", () => !box.hidden && position());
  if (lang() === "hi") loadNames();

  return {
    /** Add entries of an extension's own: [{name, hiName, sub, size, otherNames (commas between), pick(app); label, asks: what kind of thing it is, so that "beach" lists the nearest}]. */
    add(list) {
      for (const e of list) entries.push(finish({ ...e, kind: "place", place: e, n: norm(e.name), full: "", alias: norm(e.otherNames), also2: e.otherNames, pop: e.size ?? 0.3, label: e.name,
        ...((e.label || e.asks) && { kindWord: norm(e.label), kindWordHi: norm(UI_HI[e.label]), asks: String(e.asks || "").split(",").map(norm).filter(Boolean) }) }, `${e.sub} ${e.words || ""}`));
    },
    loadPlaces,
    loadNames,
    focus() {
      input.focus();
      input.select();
    },
    close() {
      close();
      input.blur();
    },
    query,
    get isOpen() { return document.activeElement === input || !box.hidden; },
  };
}
