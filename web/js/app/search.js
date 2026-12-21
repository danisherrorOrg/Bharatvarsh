// Top-bar search over cities, districts, states and named water: prefix matches first, then word-prefix, then substring, then other
// names; if nothing matches, close spellings (fuzzy.js); ties go to states, then cities by population, then districts.
import { esc, popShort } from "../format.js";
import { icon } from "../ui/icon.js";
import { fuzzyDistance } from "./fuzzy.js";

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const MAX = 8;

// Other names people type: former official names, and common spellings. Key: the name on the map (city, district or
// state; "name, state" for a district whose name two states share); value: what else finds it. Renamed cities whose Census name differs are found by that name too (`full`).
const ALIASES = {
  Mumbai: "Bombay", Kolkata: "Calcutta", Chennai: "Madras", Bengaluru: "Bangalore", Bangalore: "Bengaluru Urban",
  "Bangalore Rural": "Bengaluru Rural", Gurugram: "Gurgaon", Gurgaon: "Gurugram", Mewat: "Nuh", Prayagraj: "Allahabad", Allahabad: "Prayagraj",
  Varanasi: "Banaras Benares Kashi", Vadodara: "Baroda", Pune: "Poona", Kochi: "Cochin Ernakulam", Thiruvananthapuram: "Trivandrum",
  Kozhikode: "Calicut", Kollam: "Quilon", Alappuzha: "Alleppey", Thrissur: "Trichur", Palakkad: "Palghat", Kannur: "Cannanore",
  Changanassery: "Changanacherry", Mysuru: "Mysore", Mysore: "Mysuru", Mangaluru: "Mangalore", "Dakshina Kannada": "Mangalore Mangaluru South Canara",
  Belagavi: "Belgaum", Belgaum: "Belagavi", Ballari: "Bellary", Bellary: "Ballari", Kalaburagi: "Gulbarga", Gulbarga: "Kalaburagi",
  Shivamogga: "Shimoga", Shimoga: "Shivamogga", Tumakuru: "Tumkur", Tumkur: "Tumakuru", Hosapete: "Hospet", Chikmagalur: "Chikkamagaluru",
  "Hubballi-Dharwad": "Hubli", "Robertson Pet": "KGF Kolar Gold Fields", Kodagu: "Coorg", Udhagamandalam: "Ooty Ootacamund Nilgiris", "The Nilgiris": "Ooty",
  Tiruchirappalli: "Trichy Tiruchi Trichinopoly", Thoothukkudi: "Tuticorin Thoothukudi", Thanjavur: "Tanjore", Kanniyakumari: "Kanyakumari Cape Comorin",
  Puducherry: "Pondicherry Pondy", Visakhapatnam: "Vizag Vishakhapatnam", Vijayawada: "Bezawada", Rajamahendravaram: "Rajahmundry",
  Machilipatnam: "Masulipatnam", Kadapa: "Cuddapah YSR", Anantapur: "Anantapuramu", Hyderabad: "Secunderabad", Odisha: "Orissa",
  Uttarakhand: "Uttaranchal", Brahmapur: "Berhampur", Baharampur: "Berhampore", Baleshwar: "Balasore", Kendujhar: "Keonjhar", Khordha: "Khurda Bhubaneswar",
  "Chhatrapati Sambhajinagar": "Aurangabad", Dharashiv: "Osmanabad", Osmanabad: "Dharashiv", Ahilyanagar: "Ahmednagar", Ahmadnagar: "Ahilyanagar Ahmednagar",
  Ahmedabad: "Amdavad", Ahmadabad: "Ahmedabad Amdavad", Nashik: "Nasik", Bid: "Beed", Bharuch: "Broach", Kachchh: "Kutch",
  Morvi: "Morbi", Dohad: "Dahod", Mahesana: "Mehsana", Vijayapura: "Bijapur", Narmadapuram: "Hoshangabad", Hoshangabad: "Narmadapuram",
  Murwara: "Katni", Ayodhya: "Faizabad", Faizabad: "Ayodhya", Kanpur: "Cawnpore", Hathras: "Mahamaya Nagar", "Mahamaya Nagar": "Hathras",
  Amroha: "Jyotiba Phule Nagar", "Jyotiba Phule Nagar": "Amroha", Kasganj: "Kanshiram Nagar", "Kanshiram Nagar": "Kasganj", Samli: "Shamli",
  "Sant Ravidas Nagar (Bhadohi)": "Bhadohi", "Pt. Deen Dayal Upadhyaya Nagar": "Mughalsarai DDU Nagar", "Gautam Buddha Nagar": "Noida Greater Noida",
  Hardwar: "Haridwar", Garhwal: "Pauri Garhwal", Shimla: "Simla", Mohali: "SAS Nagar", "Sahibzada Ajit Singh Nagar": "Mohali SAS Nagar",
  Rupnagar: "Ropar", "Shahid Bhagat Singh Nagar": "Nawanshahr", Muktsar: "Sri Muktsar Sahib", Jalandhar: "Jullundur", Firozpur: "Ferozepur",
  Badgam: "Budgam", Baramula: "Baramulla", Punch: "Poonch", "Leh(Ladakh)": "Leh Ladakh", Delhi: "New Delhi Dilli",
  Guwahati: "Gauhati", Sivasagar: "Sibsagar", Nagaon: "Nowgong", "Dima Hasao": "North Cachar Hills", Haora: "Howrah", Hugli: "Hooghly Chinsurah",
  Barddhaman: "Burdwan Bardhaman", "Paschim Barddhaman": "Asansol Burdwan Bardhaman", "Koch Bihar": "Cooch Behar", Darjiling: "Darjeeling",
  "English Bazar": "Malda", Maldah: "Malda", Puruliya: "Purulia", Medinipur: "Midnapore", "Paschim Medinipur": "West Midnapore", "Purba Medinipur": "East Midnapore",
  Gaya: "Bodh Gaya", Motihari: "East Champaran", "Purba Champaran": "East Champaran Motihari", "Pashchim Champaran": "West Champaran Bettiah",
  Arrah: "Ara Bhojpur", Chapra: "Chhapra Saran", Munger: "Monghyr", Jamshedpur: "Tatanagar", Medininagar: "Daltonganj",
  "Purbi Singhbhum": "East Singhbhum Jamshedpur", "Pashchimi Singhbhum": "West Singhbhum Chaibasa", Panaji: "Panjim", Mormugao: "Vasco da Gama", Margao: "Madgaon",
  "Raigarh, Maharashtra": "Raigad", "Aurangabad, Maharashtra": "Chhatrapati Sambhajinagar", "Kadapa(YSR)": "Cuddapah",
  Shupiyan: "Shopian", Bandipore: "Bandipora", Anugul: "Angul", Balangir: "Bolangir", Kheri: "Lakhimpur Kheri",
  "Port Blair": "Sri Vijaya Puram", "Sri Vijaya Puram": "Port Blair", Haridwar: "Hardwar", Chikkamagaluru: "Chikmagalur", "South Andaman": "Port Blair", "Durg-Bhilainagar": "Bhilai", "Bokaro Steel City": "Bokaro", "Warangal (U)": "Hanamkonda",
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
  for (const e of entries) e.alias = norm(ALIASES[e.kind === "district" && ALIASES[`${e.name}, ${e.state}`] ? `${e.name}, ${e.state}` : e.name]);
  const KIND = { state: 0, city: 1, district: 2, water: 3 };

  let results = [];
  let guessed = false; // nothing matched as typed: the results are close spellings
  let sel = -1;

  function score(e, q) {
    if (e.abbr && e.abbr === q) return 0;
    if (e.n.startsWith(q)) return e.n === q ? 0 : 1;
    if ((" " + e.n).includes(" " + q)) return 2;
    if (e.alias && (" " + e.alias).includes(" " + q)) return e.alias === q ? 0 : 2;
    if ((" " + e.full).includes(" " + q)) return 3;
    if (e.n.includes(q)) return 4;
    if (e.full.includes(q)) return 5;
    return -1;
  }

  function query(q) {
    q = norm(q);
    guessed = false;
    if (!q) return [];
    const out = [];
    for (const e of entries) {
      const s = score(e, q);
      if (s >= 0) out.push([s, e]);
    }
    if (!out.length) {
      for (const e of entries) {
        const d = fuzzyDistance(q, [e.n, e.alias]);
        if (d >= 0) out.push([d, e]);
      }
      guessed = out.length > 0;
    }
    out.sort((a, b) => a[0] - b[0] || KIND[a[1].kind] - KIND[b[1].kind] || b[1].pop - a[1].pop);
    return out.slice(0, MAX).map((x) => x[1]);
  }

  function position() {
    const r = input.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
    box.style.top = r.bottom + 6 + "px";
    box.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, r.left)) + "px";
    box.style.width = width + "px";
  }

  function render() {
    if (!results.length) {
      box.innerHTML = input.value.trim() ? `<div class="sr-empty">No city, district, state, river, lake or dam matches “${esc(input.value.trim())}”</div>` : "";
      box.hidden = !input.value.trim();
      input.setAttribute("aria-expanded", String(!box.hidden));
      input.removeAttribute("aria-activedescendant");
      if (!box.hidden) position();
      return;
    }
    box.innerHTML = (guessed ? `<div class="sr-guess" role="presentation">Nothing is spelled “${esc(input.value.trim())}”. Did you mean:</div>` : "") + results
      .map((e, i) => `<div class="sr-item ${i === sel ? "sel" : ""}" role="option" id="sr-${i}" aria-selected="${i === sel}" data-i="${i}">
        <span class="sr-ic">${e.kind !== "city" ? icon(e.icon || (e.kind === "water" ? "r-hydro" : "terrain"), "🗺️", { size: 16 }) : icon("pop", "🏙️", { size: 16 })}</span>
        <span class="sr-main"><b>${esc(e.label)}</b><span class="sr-sub">${esc(e.sub)}</span></span>
        <span class="sr-pop">${e.pop && e.kind !== "water" ? popShort(e.pop) : ""}</span></div>`)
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
    if (e.kind === "water") opts.onPick(e);
    else opts.onPick(e.kind === "city" ? { kind: "city", city: e.city } : { kind: e.kind, index: e.index });
  }

  function close() {
    box.hidden = true;
    results = [];
    sel = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  input.addEventListener("input", () => {
    results = query(input.value);
    sel = results.length ? 0 : -1;
    render();
  });
  input.addEventListener("focus", () => {
    if (input.value.trim()) {
      results = query(input.value);
      sel = results.length ? 0 : -1;
      render();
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

  return {
    /** Add rivers and lakes once their file has loaded: [{name, sub, size, pick(app)}]. `size` breaks ties. */
    add(waters) {
      for (const e of waters) entries.push({ ...e, kind: "water", n: norm(e.name), full: "", alias: "", pop: e.size, label: e.name });
    },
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
