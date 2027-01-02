// "Lists to remember" in Study: national parks, peaks, dams, rivers, passes and tiger reserves, each to filter by state, with every row on the map
// and with memory cards and questions of its own (index.js runs those as it does a chapter's). No DOM: tests/test_facts_js.py runs it in Node.
import { int } from "../../format.js";
import { pick, placeName, placeOf } from "../../i18n/index.js";
import { passFact, passStates } from "../mountains/passFacts.js";

const W = "https://en.wikipedia.org/wiki/";
const p = (en, hi) => [en, hi];
// India's 58 tiger reserves by their first year under Project Tiger: [name, Hindi, year, state, its outline or its park in nature.json].
// https://en.wikipedia.org/wiki/Tiger_reserves_of_India (read in January 2027)
export const RESERVES = [
  ["Bandipur", "बांदीपुर", 1973, "KA", "Bandipur National Park"], ["Corbett", "कॉर्बेट", 1973, "UK", "Corbett Tiger Reserve"], ["Kanha", "कान्हा", 1973, "MP", "Kanha National Park"], ["Manas", "मानस", 1973, "AS", "Manas Tiger Reserve"],
  ["Melghat", "मेलघाट", 1973, "MH", "Melghat Tiger Reserve"], ["Palamau", "पलामू", 1973, "JH", "Palamau WLS/Tiger Reserve"], ["Ranthambore", "रणथंभौर", 1973, "RJ", "Ranthambhore National Park"], ["Similipal", "सिमलीपाल", 1973, "OD", "Simlipal National Park"],
  ["Sundarbans", "सुंदरबन", 1973, "WB", "Sunderban Tiger Reserve"], ["Periyar", "पेरियार", 1978, "KL", "Periyar National Park"], ["Sariska", "सरिस्का", 1978, "RJ", "Sariska Tiger Reserve"], ["Buxa", "बक्सा", 1982, "WB", "Buxa National Park"],
  ["Indravati", "इंद्रावती", 1982, "CG", "Indravati National Park/Tiger Reserve"], ["Namdapha", "नमदाफा", 1982, "AR", "Namdapha National Park / Tiger Reserve"], ["Nagarjunsagar-Srisailam", "नागार्जुनसागर-श्रीशैलम", 1982, "AP", "Nagarjuna Sagar-Srisailam Tiger Reserve"],
  ["Dudhwa", "दुधवा", 1987, "UP", "Dudhwa Tiger Reserve"], ["Kalakad-Mundanthurai", "कलक्कड़-मुंडनतुरई", 1988, "TN", "Kalakkad Mundanthurai Tiger Reserve"], ["Valmiki", "वाल्मीकि", 1989, "BR", "Valmiki WLS/Tiger Reserve"], ["Pench (Madhya Pradesh)", "पेंच (मध्य प्रदेश)", 1992, "MP", "Pench National Park"],
  ["Tadoba-Andhari", "ताडोबा-अंधारी", 1993, "MH", "Tadoba Andhari National Park/Tiger Reserve"], ["Bandhavgarh", "बांधवगढ़", 1993, "MP", "Bandhavgarh National Park"], ["Panna", "पन्ना", 1994, "MP", "Panna National Park"], ["Dampa", "डंपा", 1994, "MZ", "Dampa"],
  ["Bhadra", "भद्रा", 1998, "KA", "Bhadra WLS/Tiger Reserve"], ["Pench (Maharashtra)", "पेंच (महाराष्ट्र)", 1998, "MH", "Pench National Park"], ["Pakke", "पक्के", 1999, "AR", "Pakhui Tiger Reserve"], ["Nameri", "नमेरी", 1999, "AS", "Nameri National Park/Tiger Reserve"],
  ["Satpura", "सतपुड़ा", 1999, "MP", "Satpura National Park"], ["Anamalai", "अन्नामलाई", 2008, "TN", "Anamalai Tiger Reserve"], ["Udanti-Sitanadi", "उदंती-सीतानदी", 2008, "CG", "Udanti-Sitanadi Tiger Reserve"], ["Satkosia", "सतकोसिया", 2008, "OD", "Satkosia Tiger Reserve"],
  ["Kaziranga", "काज़ीरंगा", 2008, "AS", "Kaziranga National Park"], ["Achanakmar", "अचानकमार", 2008, "CG", "Achanakmar WLS/Tiger Reserve"], ["Kali", "काली", 2008, "KA", "Kali Tiger Reserve"], ["Sanjay Dubri", "संजय दुबरी", 2008, "MP", "Sanjay Dubri WLS/Tiger Reserve"],
  ["Mudumalai", "मुदुमलै", 2008, "TN", "Mudumalai National Park"], ["Nagarhole", "नागरहोल", 2008, "KA", "Nagarahole National Park"], ["Parambikulam", "परंबिकुलम", 2008, "KL", "Parambikulam Tiger Reserve"], ["Sahyadri", "सह्याद्रि", 2009, "MH", "Chandoli National Park"],
  ["Biligiri Ranganatha Temple", "बिलिगिरि रंगनाथ मंदिर", 2010, "KA", "Biligiri Ranganatha Swamy Temple (BRT) Wildlife Sanctuary"], ["Kawal", "कवल", 2012, "TS", "Kawal WLS/Tiger Reserve"], ["Sathyamangalam", "सत्यमंगलम", 2013, "TN", "Sathyamangalam WLS/Tiger Reserve"],
  ["Mukundra Hills", "मुकुंदरा हिल्स", 2013, "RJ", "Mukundra Tiger Reserve"], ["Nawegaon-Nagzira", "नवेगांव-नागझिरा", 2013, "MH", "Nawegaon-Nagzira Tiger Reserve"], ["Amrabad", "अमराबाद", 2014, "TS", "Nagarjuna Sagar-Srisailam WLS"], ["Pilibhit", "पीलीभीत", 2014, "UP", "Pilibhit Tiger Reserve"],
  ["Bor", "बोर", 2014, "MH", "Bor Tiger Reserve"], ["Rajaji", "राजाजी", 2015, "UK", "Rajaji National Park/Tiger Reserve"], ["Orang", "ओरांग", 2016, "AS", "Orang National Park"], ["Kamlang", "कमलांग", 2016, "AR", "Kamlang WLS/Tiger Reserve"],
  ["Srivilliputhur-Megamalai", "श्रीविल्लिपुथुर-मेगामलाई", 2021, "TN", "Megamalai WLS"], ["Ramgarh Vishdhari", "रामगढ़ विषधारी", 2022, "RJ", "Ramgarh Vishdhari WLS"], ["Ranipur", "रानीपुर", 2022, "UP", "Ranipur WLS"],
  ["Veerangana Durgavati", "वीरांगना दुर्गावती", 2023, "MP", "Veerangana Durgavati Wildlife Sanctuary"], ["Dholpur-Karauli", "धौलपुर-करौली", 2023, "RJ", "Dhaulpur-Karauli Tiger Reserve"], ["Guru Ghasidas-Tamor Pingla", "गुरु घासीदास-तमोर पिंगला", 2024, "CG", "Guru Ghasidas National Park"],
  ["Ratapani", "रातापानी", 2024, "MP", "Ratapani Wildlife Sanctuary"], ["Madhav", "माधव", 2024, "MP", "Madhav National Park"],
];

const km = (n) => p(`${int(n)} km`, `${int(n)} किमी`), m = (n) => p(`${int(n)} m`, `${int(n)} मी`);
const own = (id, name) => [name, placeOf(id, name)];
const columns = (cols, rows) => { const at = Object.fromEntries(cols.map((c, k) => [c, k])); return rows.map((r) => (c) => r[at[c]]); };

// A list: {id, icon, t, about, file: what app.loadData() fetches, layers: the switches of its rows, sort: a word for the order, src, rows(data) → [row], ask: how a row
// is asked}. A row: {id, name: [en, hi], states: [abbr], value: [en, hi] (beside the name), note: [en, hi] (below it), x, y (null: not on the map), size: for "which is the …"}.
// Niti Pass and Jelep La have no height or article of their own in Wikidata's list: they are places of app/regionList.js.
// Heights: https://en.wikipedia.org/wiki/List_of_mountain_passes_of_India (Jelep La, 14,300 ft); none is given for Niti.
const BORDER_PASSES = (d) => d.passes.some((x) => x.name === "Jelep La") ? [] : [
  { id: "jelep-la", name: "Jelep La", hi: "जेलेप ला", state: "SK", elev_m: 4400, x: 2482.5, y: 1222 }, { id: "niti-pass", name: "Niti Pass", hi: "नीति दर्रा", state: "UK", elev_m: null, x: 1584, y: 845 }];
export const LISTS = [
  { id: "list-parks", icon: "l-forest", file: "nature", layers: ["protected"], t: p("National parks by state", "राज्यों के राष्ट्रीय उद्यान"), about: p("All the national parks of India and their states.", "भारत के सभी राष्ट्रीय उद्यान और उनके राज्य।"),
    src: [`${W}List_of_national_parks_of_India`], ask: "state", fact: p("Pench lies in two states, and the country's count has it twice.", "पेंच दो राज्यों में है, और देश की गिनती में यह दो बार आता है।"),
    rows: (d) => (d.parks || []).map((x) => ({ id: x.name, name: [x.name, x.hi], states: x.states, value: null, note: null, x: x.x, y: x.y })).sort((a, b) => a.name[0].localeCompare(b.name[0])) },
  { id: "list-peaks", icon: "terrain", file: "mountains", layers: ["mountains"], t: p("Highest peaks", "सबसे ऊंची चोटियां"), about: p("The highest mountains, in India and in each state.", "सबसे ऊंचे पहाड़, भारत के और हर राज्य के।"), src: [`${W}List_of_mountains_in_India`],
    fact: p("K2 is the highest on India's official map; it lies in the part of Ladakh that Pakistan holds. Kanchenjunga, in Sikkim, is the highest where India governs.", "भारत के आधिकारिक नक्शे पर K2 सबसे ऊंची है; यह लद्दाख के उस हिस्से में है जो पाकिस्तान के क़ब्ज़े में है। जहां भारत का शासन है, वहां सबसे ऊंची सिक्किम की कंचनजंगा है।"),
    ask: "most", most: p("Which of these peaks is the highest?", "इनमें से कौन-सी चोटी सबसे ऊंची है?"), first: 40, each: 6,
    rows: (d) => d.peaks.filter((x) => x.elev_m).map((x) => ({ id: x.id, name: own(x.id, x.name), states: [x.state], value: m(x.elev_m), note: null, x: x.x, y: x.y, size: x.elev_m })).sort((a, b) => b.size - a.size) },
  { id: "list-rivers", icon: "r-hydro", file: "waters", layers: ["waters"], t: p("Major rivers", "बड़ी नदियां"), about: p("Where each river begins and ends, and its length from source to mouth.", "हर नदी कहां से निकलती है, कहां मिलती है, और उद्गम से मुहाने तक लंबाई।"), src: [`${W}List_of_major_rivers_of_India`],
    fact: p("The lengths are those of the whole river, also where it runs outside India.", "लंबाई पूरी नदी की है, भारत के बाहर के हिस्से सहित।"), ask: "most", most: p("Which of these rivers is the longest?", "इनमें से कौन-सी नदी सबसे लंबी है?"), also: "source",
    rows(d) {
      const best = new Map();
      for (const r of d.rivers) if (r.full_km && d.river_facts[r.name] && (best.get(r.name)?.length_km ?? -1) < (r.length_km ?? 0)) best.set(r.name, r);
      return [...best.values()].map((r) => {
        const f = d.river_facts[r.name], long = r.parts.reduce((a, b) => (b.length > a.length ? b : a)), half = Math.floor(long.length / 4) * 2;
        let x = 0, y = 0;
        for (let k = 0; k <= half; k += 2) { x += long[k]; y += long[k + 1]; }
        return { id: r.name, name: [r.name, placeName(r.name)], states: f.states, value: km(r.full_km), note: p(`From ${f.source[0]}. Ends: ${f.ends[0]}.`, `उद्गम: ${f.source[1]}। अंत: ${f.ends[1]}।`), source: f.source, x: x * d.unit, y: y * d.unit, size: r.full_km };
      }).sort((a, b) => b.size - a.size);
    } },
  { id: "list-dams", icon: "t-dam", file: "waters", layers: ["waters", "dams"], t: p("Big dams and their rivers", "बड़े बांध और उनकी नदियां"), about: p("The highest dams and those with the biggest reservoirs, with river and state.", "सबसे ऊंचे बांध और सबसे बड़े जलाशय वाले बांध, नदी और राज्य के साथ।"), src: [`${W}List_of_dams_and_reservoirs_in_India`], ask: "river", fact: p("The dams at the end of the list have no height in our sources: that does not make them the lowest.", "सूची के अंत वाले बांधों की ऊंचाई हमारे स्रोतों में नहीं है: इसका मतलब यह नहीं कि वे सबसे नीचे हैं।"),
    rows(d) {
      const held = new Map(columns(d.lake_columns, d.lakes).map((g) => [g("id"), g("volume_mcm")]));
      const all = d.dams.filter((x) => x.name && x.river && !x.building && x.state), water = (x) => held.get(x.lake) ?? 0;
      const big = new Set([...all].sort((a, b) => water(b) - water(a)).slice(0, 60));
      return all.filter((x) => x.height_m >= 75 || big.has(x)).map((x) => ({ id: x.id, name: own(x.id, x.name), states: [x.state], value: x.height_m ? m(x.height_m) : p("height not recorded", "ऊंचाई दर्ज नहीं"), note: p(`River: ${x.river}`, `नदी: ${placeName(x.river)}`), river: [x.river, placeName(x.river)], x: x.x, y: x.y, size: x.height_m ?? 0 }))
        .sort((a, b) => b.size - a.size);
    } },
  { id: "list-passes", icon: "terrain", file: "mountains", layers: ["mountains", "passes"], t: p("Mountain passes", "पहाड़ी दर्रे"), about: p("The best-known passes, what they join and their height.", "सबसे जाने-माने दर्रे, वे किसे जोड़ते हैं और उनकी ऊंचाई।"), src: [`${W}List_of_mountain_passes_of_India`], ask: "state",
    rows: (d) => [...d.passes, ...BORDER_PASSES(d)].filter((x) => passFact(x)).map((x) => ({ id: x.id, name: x.hi ? [x.name, x.hi] : own(x.id, x.name), states: passStates(x), value: x.elev_m ? m(x.elev_m) : null, note: passFact(x), x: x.x, y: x.y, size: x.elev_m ?? 0 })).sort((a, b) => b.size - a.size) },
  { id: "list-tigers", icon: "l-forest", file: "nature", layers: ["protected"], t: p("Tiger reserves", "बाघ अभयारण्य"), about: p("All 58 tiger reserves, their state and first year.", "सभी 58 बाघ अभयारण्य, उनका राज्य और पहला साल।"), src: [`${W}Tiger_reserves_of_India`], ask: "state",
    rows(d) {
      const at = new Map(columns(d.area_columns, d.areas).map((g) => [g("name"), g]));
      return RESERVES.map(([en, hi, year, state, area]) => { const g = at.get(area); return { id: en, name: [en, hi], states: [state], value: p(`since ${year}`, `${year} से`), note: null, x: g?.("x") ?? null, y: g?.("y") ?? null }; });
    } },
];
export const listOf = (id) => LISTS.find((l) => l.id === id) || null;

/** The rows of a state, or of the whole country: there only the first ones of a long list. */
export const rowsOf = (list, rows, state) => (state ? rows.filter((r) => r.states.includes(state)) : list.first ? rows.slice(0, list.first) : rows);

const shuffled = (a, rnd) => { const out = [...a]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
const same = (a, b) => a[0] === b[0];
/** A list as a chapter: {id, t, terms: the cards, ask: ten questions}. rows: those on the screen; all: every row, for the wrong answers; stateName(abbr) → English. */
export function asChapter(list, rows, all, stateName, rnd = Math.random) {
  const where = (r) => { const s = r.states.map(stateName); return p(s.join(" and "), s.map(placeName).join(" और ")); };
  const terms = rows.map((r) => { const d = [where(r), r.value, r.note].filter(Boolean); return { id: r.id, t: r.name, d: p(d.map((x) => x[0]).join(". "), d.map((x) => x[1]).join("। ")) }; });
  const others = (right, pool) => { const out = []; for (const x of shuffled(pool, rnd)) if (out.length < 3 && !same(x, right) && !out.some((o) => same(o, x))) out.push(x); return out; };
  const states = [...new Map(all.flatMap((r) => r.states).map((s) => [s, p(stateName(s), placeName(stateName(s)))])).values()];
  const near = list.first ? all.slice(0, Math.max(list.first, rows.length)) : all; // wrong answers that are known names too
  const one = (r, k) => {
    const why = terms[rows.indexOf(r)].d;
    if (list.ask === "river") return { q: p(`On which river is the ${r.name[0]}?`, `${r.name[1]} किस नदी पर है?`), a: [r.river, ...others(r.river, all.map((x) => x.river))], why };
    if (list.also === "source" && k % 2) return { q: p(`Which river begins here: ${r.source[0]}?`, `कौन-सी नदी यहां से निकलती है: ${r.source[1]}?`), a: [r.name, ...others(r.name, all.map((x) => x.name))], why };
    if (list.ask === "most") {
      const four = [r, ...shuffled(near.filter((x) => x !== r && x.size !== r.size), rnd).slice(0, 3)].sort((a, b) => b.size - a.size);
      return new Set(four.map((x) => x.size)).size === 4 ? { q: list.most, a: four.map((x) => x.name), why: p(four.map((x) => `${x.name[0]}: ${x.value[0]}`).join("; "), four.map((x) => `${x.name[1]}: ${x.value[1]}`).join("; ")) } : null;
    }
    const mine = r.states.map((s) => stateName(s)), right = where(r);
    return { q: p(`In which state is this: ${r.name[0]}?`, `यह किस राज्य में है: ${r.name[1]}?`), a: [right, ...others(right, states.filter((s) => !mine.includes(s[0])))], why };
  };
  return { id: list.id, t: list.t, list, terms, ask: shuffled(rows, rnd).slice(0, 10).map((r, k) => one(r, k)).filter((q) => q && q.a.length === 4) };
}
