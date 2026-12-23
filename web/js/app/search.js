// Top-bar search over states, cities, districts, the lenses and every named thing on the map (search.json, loaded when the
// box is first used; searchIndex.js): prefix matches first, then word-prefix, then all the words in any order ("taj mahal
// agra", "temple madurai"), then substring; if nothing matches, close spellings (fuzzy.js). Hindi works for the names of
// names_hi.json (loaded when somebody types Hindi) and i18n/names.hi.js, the lenses, and the words of LENS_WORDS. "waterfall"
// lists the nearest ones. Ties go to states, then cities by population, then districts, then the more important place.
import { esc, popShort } from "../format.js";
import { icon } from "../ui/icon.js";
import { fuzzyDistance } from "./fuzzy.js";
import { HI_NAMES } from "../i18n/names.hi.js";
import { UI_HI } from "../i18n/ui.hi.js";
import { lang, toHindi } from "../i18n/index.js";
import { aliasOf, hindiAliasOf } from "./aliases.js";
import { noDataOn, withoutNoData } from "./topics.js";

// Hindi is written with a half nasal letter or a dot (इन्दौर, इंदौर; मुम्बई, मुंबई): both are read as the dot.
export const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f\u093c\u200c\u200d]/g, "").replace(/\u0901/g, "\u0902")
  .replace(/\u0919\u094d(?=[\u0915-\u0918])|\u091e\u094d(?=[\u091a-\u091d])|\u0923\u094d(?=[\u091f-\u0922])|\u0928\u094d(?=[\u0924-\u0927])|\u092e\u094d(?=[\u092a-\u092d])/g, "\u0902").toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim();
const MAX = 8;
// A lens that was taken out, and why (pipeline/build/lenses.py HIDDEN).
const GONE = /^(droughts?|drought lens|\u0938\u0942\u0916\u093e)$/;
export const NO_DROUGHT = ["There is no drought lens: the open rainfall data misses about two dry years in three, so it was taken out. Rainfall and Rain change are the nearest.",
  "सूखे का लेंस नहीं है: खुले वर्षा आंकड़े तीन में से लगभग दो सूखे साल नहीं पकड़ते, इसलिए उसे हटा दिया गया। वर्षा और वर्षा में बदलाव सबसे पास के लेंस हैं।"];
const isHindi = (s) => /[\u0900-\u097f]/.test(s);

// Words people type for a lens that its name does not have, in both languages: a crop inside a group, an everyday word.
const LENS_WORDS = {
  crop_rice: "paddy dhan धान चावल", crop_wheat: "gehu गेहूं", crop_millets: "bajra jowar ragi बाजरा ज्वार रागी मोटा अनाज", crop_pulses: "dal gram chana tur arhar moong urad lentil दाल चना अरहर तूर मूंग उड़द मसूर",
  crop_oilseeds: "soybean soyabean soya groundnut mustard sesame sunflower सोयाबीन सोया मूंगफली सरसों तिल सूरजमुखी", crop_cotton: "kapas कपास रुई", crop_sugarcane: "ganna ईख गन्ना",
  main_crop: "farming agriculture फसल खेती", rainfall: "drought dry सूखा rain बारिश बरसात वर्षा", monsoon: "rain बारिश बरसात मानसून", floods: "flood बाढ़", temperature: "weather heat तापमान मौसम", warming: "climate change global warming जलवायु बदलाव गर्मी", rainfall_change: "climate change drought जलवायु बदलाव सूखा", rainfall_recent: "rain बारिश", temperature_recent: "weather heat मौसम", hottest: "summer heat गर्मी लू", coldest: "winter frost सर्दी ठंड",
  stunting: "malnutrition nutrition hunger children health undernourished कुपोषण पोषण भूख बच्चे स्वास्थ्य", literacy: "education school read reading शिक्षा पढ़ाई", language: "languages speak spoken mother tongue भाषा बोली", religion: "religions faith धर्म", urban: "urbanisation urbanization cities शहरीकरण", decadal_growth: "population growth जनसंख्या वृद्धि",
  phone: "mobile internet फोन मोबाइल", electricity: "power light बिजली", banking: "bank account बैंक", clean_fuel: "lpg gas cylinder ujjwala गैस", institutional_births: "hospital births maternal health अस्पताल", st: "tribal tribe tribes adivasi आदिवासी जनजाति", sc: "dalit अनुसूचित जाति", sex_ratio: "gender women लिंगानुपात महिला",
  forest: "tree cover trees jungle जंगल पेड़", tap_water: "drinking water पानी पेयजल", latrine: "toilet शौचालय", sanitation: "toilet शौचालय", mpi_poor: "poor गरीब गरीबी", density: "people आबादी", earthquakes: "भूकंप", cyclones: "storm तूफान",
};

/**
 * opts: {cities, states (list of {name, abbr, population?}), districts (list of {name, state}, in world.json order),
 *        onPick({kind:'city'|'district'|'state', city?, index?})}
 */
export function initSearch(opts) {
  const input = document.getElementById("search-input");
  const box = document.getElementById("search-results");
  if (!input || !box) return { focus() {}, close() {}, get isOpen() { return false; } };
  // The full placeholder only fits the widest search box.
  const medium = matchMedia("(max-width: 1620px)"), narrow = matchMedia("(max-width: 1120px)");
  const setPlaceholder = () => (input.placeholder = narrow.matches ? "Search" : medium.matches ? "Search places" : "Search cities, districts, rivers");
  setPlaceholder();
  for (const q of [medium, narrow]) q.addEventListener?.("change", setPlaceholder);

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
  let names = null; // names_hi.json, once loaded
  const hindiName = (e) => e.hiName || HI_NAMES[e.name] || (e.kind === "lens" ? UI_HI[e.name] : null) || (!names ? null
    : e.kind === "district" ? names.districts[e.index] : e.kind === "city" ? names.cities[e.city.id]
      : e.place?.kind === "river" || e.place?.kind === "canal" ? names.rivers[e.name] : e.id != null && !e.place?.resource ? names.places[e.id] : null) || null;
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
    opts.loadNames().then((d) => {
      names = d;
      if (d) for (const e of entries) finish(e);
    }).catch((err) => console.warn("the Hindi names failed to load", err)).finally(loaded);
  }
  for (const e of entries) finish(e, e.kind === "city" ? `city शहर ${(e.city.states || []).map((a) => `${stateNames.get(a) || a} ${HI_NAMES[stateNames.get(a)] || ""}`).join(" ")}` : e.kind === "district" ? `${e.state} district zila jila जिला ${HI_NAMES[e.state] || ""}` : e.kind === "state" ? "state राज्य प्रदेश" : "");
  for (const l of opts.lenses || []) {
    entries.push(finish({ kind: "lens", lens: l, icon: l.icon, name: l.name, n: norm(l.name), full: "", alias: "", asked: norm(LENS_WORDS[l.id]), pop: 0, sub: "Lens: colours the map", label: l.name }, `lens map लेंस ${LENS_WORDS[l.id] || ""}`));
  }
  const KIND = { state: 0, city: 1, lens: 2, district: 3, place: 4 };
  // A great river (some 400 km and more) typed by its whole name comes before the district named after it: Narmada, Krishna.
  const order = ([s, e, , q]) => (s === 0 && e.place?.kind === "river" && e.place.weight > 0.8 && (e.n === q || e.hi === q) ? 2.5 : KIND[e.kind]);
  const asksFor = (e, q) => !!e.kindWord && (e.kindWord === q || `${e.kindWord}s` === q || `${e.kindWord}es` === q || e.kindWordHi === q || e.asks.includes(q));

  let results = [];
  let nearest = false; // the query names a kind of thing
  let guessed = false; // nothing matched as typed: the results are close spellings
  let sel = -1;

  // "चना" is the pulse before the Chenab (चनाब), "bajra" the millet before Bajranggarh; but "dal" is Dal Lake before the lentils.
  function score(e, q, tokens) {
    const s = byName(e, q, tokens);
    return e.kind === "lens" && !nearest && (s < 0 || s > 1.2) && ` ${e.asked} `.includes(` ${q} `) ? 1.2 : s;
  }
  function byName(e, q, tokens) {
    if (e.abbr && e.abbr === q) return 0;
    if (nearest) return asksFor(e, q) ? 0 : -1;
    // A power plant or a mine named after a place comes after the place itself.
    if (e.exact.has(q)) return e.place?.resource ? 1 : 0;
    // "elephant" is the animal before Elephanta: a whole word counts for more than the start of one.
    if (e.place?.kind === "animal" && ` ${e.n} `.includes(` ${q} `)) return 0;
    if (e.n.startsWith(q)) return e.kind === "place" && e.n[q.length] !== " " ? 1.5 : 1;
    if ((" " + e.n).includes(" " + q)) return 2;
    if (e.alias && (" " + e.alias).includes(" " + q)) return 2;
    if ((" " + e.full).includes(" " + q)) return 3;
    if (e.code && e.code === q) return 0; // a station's or an airport's code
    if (e.hi && (" " + e.hi).includes(" " + q)) return e.kind === "place" && !` ${e.hi} `.includes(` ${q} `) ? 1.4 : 1;
    if (tokens.length > 1 && tokens.every((t) => e.words.includes(" " + t))) return 4;
    if (tokens.length === 1 && (e.kind === "place" || e.kind === "lens") && e.words.includes(" " + q)) return 5;
    if (e.n.includes(q)) return 6;
    if (e.full.includes(q)) return 7;
    return -1;
  }

  // Words that say what a place is, not what it is called: "mundra port" finds the town of Mundra when no port has the name.
  const KIND_WORDS = new Set("port station railway junction jn temple mandir fort dam lake river airport city town district state beach park".split(" "));

  function query(text) {
    const q = norm(text), out = find(q);
    if (out.length && !guessed) return out;
    const rest = q.split(" ").filter((t) => !KIND_WORDS.has(t)).join(" ");
    if (loading) return out;
    if (!rest || rest === q) {
      const parts = byWord(q);
      if (parts.length) { guessed = "parts"; return parts; }
      guessed = out.length > 0;
      return out;
    }
    const more = find(rest), near = guessed;
    guessed = more.length > 0 || out.length > 0;
    if (more.length && !near) return more;
    // "literacy rate bihar", "train from Delhi to Agra": nothing has all the words, so what each of them names.
    const parts = byWord(q);
    if (parts.length) { guessed = "parts"; return parts; }
    guessed = more.length > 0 || out.length > 0;
    return out.length ? out : more;
  }

  const FILLER = new Set("rate rates map of the in from to for and by near nearby where is are what which how many much best top list all train trains bus flight route road distance between with on at a an show me my का की के में से तक और कहां क्या है दर नक्शा सबसे".split(" "));
  function byWord(q) {
    const words = q.split(" ").filter((t) => (t.length > 2 || entries.some((e) => e.abbr === t)) && !FILLER.has(t));
    if (q.split(" ").length < 2) return [];
    const out = [];
    for (const t of words) {
      const hits = [];
      for (const e of entries) { const s = score(e, t, [t]); if (s === 0 || (s <= 1 && s > 0 && e.kind !== "place")) hits.push([s, e]); }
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
    for (const e of entries) {
      const s = score(e, q, tokens);
      if (s >= 0) out.push([s, e, 0, q]);
    }
    if (!out.length && !loading) {
      for (const e of entries) {
        const d = fuzzyDistance(q, isHindi(q) ? [e.hi] : [e.n, e.alias]);
        if (d >= 0) out.push([d, e]);
      }
      guessed = out.length > 0;
    }
    if (nearest) out.forEach((x) => { x[2] = opts.distance(x[1].place); });
    out.sort((a, b) => nearest ? a[2] - b[2] : a[0] - b[0] || order(a) - order(b) || b[1].pop - a[1].pop);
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
  const subOf = (e) => (labelOf(e) === e.label ? e.sub : [e.label, e.sub.split(" · ").map((p) => HI_NAMES[p] || toHindi(p) || p).join(" · ")].filter(Boolean).join(" · "));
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
    const none = noNote();
    const gone = GONE.test(norm(input.value)) ? `<div class="sr-guess" role="note">${say(NO_DROUGHT[0], NO_DROUGHT[1])}</div>` : none ? `<div class="sr-guess" role="note">${none}</div>` : "";
    box.innerHTML = gone + (guessed === "parts" ? `<div class="sr-guess" role="presentation">${say("Nothing has all these words. What each one finds:", "इन सब शब्दों वाला कुछ नहीं है। हर शब्द से यह मिलता है:")}</div>` : guessed ? `<div class="sr-guess" role="presentation">${say(`Nothing is spelled “${typed()}”. Did you mean:`, `“${typed()}” नाम का कुछ नहीं मिला। क्या आप यह खोज रहे हैं:`)}</div>` : "") + results
      .map((e, i) => `<div class="sr-item ${i === sel ? "sel" : ""}" role="option" id="sr-${i}" aria-selected="${i === sel}" data-i="${i}">
        <span class="sr-ic">${e.kind !== "city" ? icon(e.icon || "terrain", "🗺️", { size: 16 }) : icon("pop", "🏙️", { size: 16 })}</span>
        <span class="sr-main"><b>${esc(labelOf(e))}</b><span class="sr-sub">${esc(subOf(e))}</span></span>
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
    if (e.kind === "place" || e.kind === "lens") opts.onPick(e);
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
        code: norm(e.code), kindWord: norm(e.label), kindWordHi: norm(UI_HI[e.label]), asks: String(e.asks || "").split(",").map(norm).filter(Boolean) }, `${e.also || ""} ${e.district || ""} ${e.state} ${HI_NAMES[e.state] || ""} ${e.label} ${UI_HI[e.label] || ""} ${e.words || ""}`));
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
      opts.announce([note, n ? say(`${n} result${n === 1 ? "" : "s"}. First: ${labelOf(results[0])}.`, `${n} नतीजे। पहला: ${labelOf(results[0])}।`) : ""].filter(Boolean).join(" "));
    }, 700);
  }
  function ask() {
    results = query(input.value);
    // No guesses at a word the map has nothing on ("jute" is not Jude's Church), only at what else was typed ("crime rate bihar").
    if (guessed && noNote()) {
      const rest = withoutNoData(input.value.toLowerCase());
      results = rest && rest !== input.value.toLowerCase().trim() ? query(rest) : [];
      if (guessed === true) results = [];
    }
    sel = results.length ? 0 : -1;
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
  input.addEventListener("focus", () => {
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
      if (results.length) choose(Math.max(0, sel));
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!box.hidden && input.value) { input.value = ""; close(); }
      else { close(); input.blur(); }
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
        ...(e.label && { kindWord: norm(e.label), kindWordHi: norm(UI_HI[e.label]), asks: String(e.asks || "").split(",").map(norm).filter(Boolean) }) }, `${e.sub} ${e.words || ""}`));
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
