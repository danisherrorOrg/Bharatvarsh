// What "India in 3D" says: the names on the ground, the viewpoints, the ways across India and the menu of figures. Every text is in
// English and Hindi. Numbers in the texts are the map's own (relief.json, mountains.json) or from the page named beside them.
// No DOM, so tests/test_india3d_js.py can check each of them against the data.

// The names of the big landforms. from: where the place is taken from: "range:<name>" of mountains.json, "region:<name>" of
// app/regionList.js, or [lon, lat] where the middle of the range is not in India. big: 1 (named first) … 3.
export const LANDFORMS = [
  { en: "Himalaya", hi: "हिमालय", at: [78.75, 30.95], big: 1 }, // the range's own middle is in Nepal; here: the Gangotri group, https://en.wikipedia.org/wiki/Gangotri_Group
  { en: "Karakoram", hi: "काराकोरम", from: "region:Siachen Glacier", big: 2 },
  { en: "Eastern Himalaya", hi: "पूर्वी हिमालय", at: [94.2, 28.4], big: 2 }, // https://en.wikipedia.org/wiki/Eastern_Himalaya
  { en: "Northern Plains", hi: "उत्तरी मैदान", from: "region:Indo-Gangetic Plain", big: 1 },
  { en: "Thar Desert", hi: "थार मरुस्थल", from: "region:Thar Desert", big: 1 },
  { en: "Aravalli", hi: "अरावली", from: "range:Aravalli Range", big: 2 },
  { en: "Rann of Kutch", hi: "कच्छ का रण", from: "region:Great Rann of Kutch", big: 2 },
  { en: "Vindhya", hi: "विंध्य", from: "range:Vindhya Range", big: 2 },
  { en: "Satpura", hi: "सतपुड़ा", from: "range:Satpura Range", big: 2 },
  { en: "Chota Nagpur Plateau", hi: "छोटा नागपुर पठार", from: "range:Chota Nagpur Plateau", big: 2 },
  { en: "Deccan Plateau", hi: "दक्कन का पठार", from: "range:Deccan Plateau", big: 1 },
  { en: "Western Ghats", hi: "पश्चिमी घाट", from: "range:Western Ghats", big: 1 },
  { en: "Eastern Ghats", hi: "पूर्वी घाट", from: "range:Eastern Ghats", big: 1 },
  { en: "Khasi Hills", hi: "खासी पहाड़ियां", from: "range:Khasi Hills", big: 2 },
  { en: "Naga Hills", hi: "नागा पहाड़ियां", from: "range:Naga hills", big: 3 },
  { en: "Malabar Coast", hi: "मालाबार तट", from: "region:Malabar Coast", big: 2 },
  { en: "Coromandel Coast", hi: "कोरोमंडल तट", from: "region:Coromandel Coast", big: 2 },
];

// Great peaks, by their ids in mountains.json, which has their names, heights and places; the best known of each part of the country.
export const PEAKS = ["Q43512", "Q82019", "Q213262", "Q130736", "Q6382543", "Q485550", "Q3533921", "Q3629166", "Q8536271", "Q5269900", "Q24935574"]; // K2, Kanchenjunga, Nanda Devi, Nanga Parbat, Kedarnath, Anamudi, Guru Shikhar, Kalsubai, Saramati, Dhupgarh, Arma Konda

export const STRETCH = [10, 20, 40];

// Viewpoints. at: the point looked at (lon, lat); km: how far the eye is; az, tilt: degrees, az 0 looks north, 90 east.
export const LOOKS = [
  { id: "himalaya", en: "The Himalayan wall", hi: "हिमालय की दीवार", at: [79.2, 30.2], km: 1150, az: 12, tilt: 21,
    // Heights: https://en.wikipedia.org/wiki/Haridwar (314 m) and mountains.json. The cold air and the rain: https://en.wikipedia.org/wiki/Himalayas (Climate)
    text: ["The ground climbs from about 300 m at Haridwar to 7,816 m at Nanda Devi, only about 180 km away. This wall holds back the cold air of Central Asia and makes the monsoon drop its rain on its southern slopes.",
      "हरिद्वार में ज़मीन लगभग 300 मीटर ऊंची है, और बस 180 किमी दूर नंदा देवी 7,816 मीटर। यह दीवार मध्य एशिया की ठंडी हवा को रोकती है और मानसून की बारिश अपनी दक्षिणी ढलानों पर गिरवाती है।"] },
  { id: "ganga", en: "Ganga plain", hi: "गंगा का मैदान", at: [82.6, 26.2], km: 1350, az: 4, tilt: 30,
    // Heights: the model at Delhi and Kolkata; the silt: app/regionList.js, https://en.wikipedia.org/wiki/Indo-Gangetic_Plain
    text: ["A flat plain of river silt between the Himalaya and the Deccan. From Delhi (about 220 m) to Kolkata (about 10 m) the land falls only some 210 m in 1,300 km.",
      "हिमालय और दक्कन के बीच नदियों की लाई मिट्टी का सपाट मैदान। दिल्ली (लगभग 220 मीटर) से कोलकाता (लगभग 10 मीटर) तक 1,300 किमी में ज़मीन बस 210 मीटर के आसपास उतरती है।"] },
  { id: "northeast", en: "North-east", hi: "पूर्वोत्तर", at: [92.3, 26.4], km: 1250, az: 14, tilt: 30,
    // https://en.wikipedia.org/wiki/Siliguri_Corridor ; https://en.wikipedia.org/wiki/Mawsynram ; https://en.wikipedia.org/wiki/Shillong_Plateau
    text: ["The Siliguri corridor, 20 to 22 km wide at its narrowest, joins the north-east to the rest of India. South of the Brahmaputra stands the Shillong plateau, with Mawsynram, reportedly the wettest place on Earth.",
      "सिलीगुड़ी गलियारा, जो सबसे संकरी जगह पर 20 से 22 किमी चौड़ा है, पूर्वोत्तर को बाक़ी भारत से जोड़ता है। ब्रह्मपुत्र के दक्षिण में शिलांग पठार है, जिस पर मौसिनराम है: कहा जाता है कि दुनिया में सबसे ज़्यादा बारिश यहीं होती है।"] },
  { id: "ghats", en: "Western Ghats", hi: "पश्चिमी घाट", at: [77.6, 15.7], km: 1050, az: 58, tilt: 23,
    // https://en.wikipedia.org/wiki/Western_Ghats
    text: ["The Western Ghats run beside the Arabian Sea for about 1,600 km. They stop the rain clouds of the monsoon: the coast below them is wet, and the Deccan behind them is dry.",
      "पश्चिमी घाट अरब सागर के साथ-साथ लगभग 1,600 किमी तक चलते हैं। ये मानसून के बादलों को रोक लेते हैं: नीचे का तट ख़ूब भीगता है और पीछे का दक्कन सूखा रह जाता है।"] },
  { id: "deccan", en: "Deccan", hi: "दक्कन", at: [77.6, 16.6], km: 1500, az: 332, tilt: 31,
    // Heights: the model along 16°N. The slope and the rivers: https://en.wikipedia.org/wiki/Deccan_Plateau
    text: ["The plateau leans to the east. Along 16° N the ground is about 700 m high just behind the Western Ghats and about 300 m high 400 km further on, so most of its big rivers run east to the Bay of Bengal.",
      "यह पठार पूरब की ओर झुका है। 16° उत्तर पर पश्चिमी घाट के ठीक पीछे ज़मीन लगभग 700 मीटर ऊंची है और 400 किमी आगे लगभग 300 मीटर। इसीलिए इसकी ज़्यादातर बड़ी नदियां पूरब में बंगाल की खाड़ी की ओर बहती हैं।"] },
];

// Ways across India. way: [lon, lat], …; names: what the way crosses, with a point of each on it or beside it ([lon, lat]). Rivers are found from relief.json.
// az, tilt: from where the cut is seen best.
export const CUTS = [
  { id: "north-south", en: "Himalaya to Kanyakumari", hi: "हिमालय से कन्याकुमारी", az: 68, tilt: 34,
    way: [[78, 35.6], [78, 10], [77.55, 8.08]],
    names: [["Karakoram", "काराकोरम", 78, 34.7], ["Ladakh", "लद्दाख", 78, 33.8], ["Himalaya", "हिमालय", 78, 31.75], ["Northern Plains", "उत्तरी मैदान", 78, 28.1], ["Vindhya", "विंध्य", 78, 23.6], ["Satpura", "सतपुड़ा", 78, 21.75],
      ["Deccan Plateau", "दक्कन का पठार", 78, 18.2], ["Mysore plateau", "मैसूर पठार", 78, 13.1], ["Kanyakumari", "कन्याकुमारी", 77.55, 8.08]],
    text: ["South along about 78° E: the high ranges, a sudden drop to plains as flat as water, the Narmada and the Satpura, the long Deccan, and the low plain of Tamil Nadu down to Kanyakumari.",
      "लगभग 78° पूर्व पर दक्षिण की ओर: ऊंचे पहाड़, फिर अचानक पानी जैसे सपाट मैदान, नर्मदा और सतपुड़ा, लंबा दक्कन, और कन्याकुमारी तक तमिलनाडु का नीचा मैदान।"] },
  { id: "peninsula", en: "Coast to coast", hi: "तट से तट", az: 0, tilt: 34,
    way: [[73.2, 16], [81.6, 16]],
    names: [["Konkan coast", "कोंकण तट", 73.6, 16], ["Western Ghats", "पश्चिमी घाट", 74.15, 16], ["Deccan Plateau", "दक्कन का पठार", 76, 16], ["Eastern Ghats (Nallamala Hills)", "पूर्वी घाट (नल्लमला पहाड़ियां)", 78.85, 16], ["Coastal plain", "तटीय मैदान", 80.4, 16]], // Nallamala: https://en.wikipedia.org/wiki/Nallamala_Hills
    text: ["East along 16° N. Within about 60 km of the Arabian Sea the ground is up at 700 m: the wall of the Western Ghats. From there the Deccan slopes gently down to the east; the Eastern Ghats are lower and broken.",
      "16° उत्तर पर पूरब की ओर। अरब सागर से लगभग 60 किमी के भीतर ज़मीन 700 मीटर पर पहुंच जाती है: यही पश्चिमी घाट की दीवार है। वहां से दक्कन पूरब की ओर धीरे-धीरे उतरता है; पूर्वी घाट नीचे और टूटे-टूटे हैं।"] },
  { id: "plains", en: "Thar to Meghalaya", hi: "थार से मेघालय", az: 0, tilt: 34,
    way: [[70, 27], [74.6, 26.5], [78, 27.1], [81, 26.7], [85.2, 25.9], [88.35, 26.55], [90.6, 26.1], [91.75, 25.2]],
    names: [["Thar Desert", "थार मरुस्थल", 71.6, 26.83], ["Aravalli", "अरावली", 74.6, 26.5], ["Northern Plains", "उत्तरी मैदान", 81, 26.7], ["Siliguri corridor", "सिलीगुड़ी गलियारा", 88.35, 26.55], ["Khasi Hills", "खासी पहाड़ियां", 91.6, 25.35]],
    text: ["East along the plains: the desert, the worn-down Aravalli, then some 1,300 km of flat river land that sinks towards the east, and past the Siliguri corridor the steep Khasi Hills.",
      "मैदानों के साथ पूरब की ओर: मरुस्थल, घिसी हुई अरावली, फिर लगभग 1,300 किमी की सपाट नदी-भूमि जो पूरब की ओर नीची होती जाती है, और सिलीगुड़ी गलियारे के आगे खड़ी खासी पहाड़ियां।"] },
];

// Hindi names of the rivers that names_hi.json does not have (their Hindi Wikipedia pages' titles, except the small Kunwari, Sengur and Rind).
export const RIVERS_HI = { Kaveri: "कावेरी", Manjira: "मंजीरा", Tapi: "ताप्ती", Penganga: "पैनगंगा", Ramganga: "रामगंगा", Rapti: "राप्ती", Kunwari: "क्वारी", Ghaggar: "घग्गर", Bagmati: "बागमती",
  Purna: "पूर्णा", Sengur: "सेंगुर", Rind: "रिंद", Sina: "सीना", Ghataprabha: "घटप्रभा" };

// The figures to start with, by the groups of lenses.json. Any other lens with numbers can be opened too (app.india3d.open).
export const FIGURES = ["density", "urban", "sex_ratio", "literacy", "mpi_poor", "stunting", "clean_fuel", "tap_water", "crop_rice", "crop_wheat", "crop_cotton", "rainfall", "temperature", "forest", "farmland"];

// Colours of the ground by height: [metres, colour]. The model, the legend and the profile of a cut all use them.
export const HEIGHTS = [[0, "#3c7a50"], [100, "#5f9a58"], [200, "#8db463"], [350, "#c3ca78"], [550, "#e3d283"], [800, "#dfb669"], [1200, "#c98f52"], [2000, "#a56c43"], [3000, "#875645"], [4000, "#8f7873"], [5000, "#bdb4b1"], [6000, "#eef1f4"], [7500, "#ffffff"]];
export const LEGEND_AT = [0, 200, 1000, 3000, 6000];

const hex = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
/** [r, g, b] of a height in metres. */
export function heightColor(h) {
  let k = 1;
  while (k < HEIGHTS.length - 1 && h > HEIGHTS[k][0]) k++;
  const [h0, a] = HEIGHTS[k - 1], [h1, b] = HEIGHTS[k], t = Math.max(0, Math.min(1, (h - h0) / (h1 - h0))), A = hex(a), B = hex(b);
  return A.map((v, i) => v + (B[i] - v) * t);
}

/** The address of a view: "land", "land.himalaya", "land.cut-peninsula", "figures.literacy", "figures.literacy.districts" ↔ {mode, look, section, lens, level}. */
export function readAddress(text) {
  const [mode, a, b] = String(text || "").split(".");
  if (mode === "figures") return { mode, lens: a || null, level: b === "districts" ? "districts" : "states" };
  if (mode !== "land") return null;
  const cut = a?.startsWith("cut-") ? a.slice(4) : null;
  return { mode, look: LOOKS.some((l) => l.id === a) ? a : null, section: CUTS.some((c) => c.id === cut) ? cut : null };
}
export const writeAddress = (s) => (s.mode === "figures" ? ["figures", s.lens, s.level === "districts" && "districts"] : ["land", s.section ? `cut-${s.section}` : s.look]).filter(Boolean).join(".");
