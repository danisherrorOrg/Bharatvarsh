// What people type in the search box that is not a name on the map: a topic ("GDP", "World Heritage"), a part of the site
// ("quiz"), a region without borders (the Thar, Vidarbha), a beach; and the things the map has no data on, with the nearest
// thing it does have. No DOM but the marker's canvas, so tests/test_search_js.py reads the lists in Node.
import { project } from "../ext/live/model.js";
import { lang } from "../i18n/index.js";

const advisor = (id) => (app) => app.setMode("advisor", { id });
const explore = (id) => (app) => app.explore?.[id].open();
const lens = (id) => (app) => app.setLens(app.lensById.get(id));

// [name, Hindi, what it is, other words with commas between them, what it does]
const TOPICS = [
  ["GDP and income", "GDP और आय", "Economy advisor", "gdp, gsdp, income, per capita income, economy, richest state, अर्थव्यवस्था, जीडीपी, आय, आमदनी", advisor("economy")],
  ["Jobs and work", "काम और रोज़गार", "Economy advisor", "jobs, work, employment, workers, occupation, रोज़गार, नौकरी, काम", advisor("economy")],
  ["Power and electricity", "बिजली", "Energy advisor", "power, energy, power plants, solar, wind power, coal, thermal power, बिजलीघर, ऊर्जा, कोयला, सौर ऊर्जा", advisor("energy")],
  ["World Heritage Sites", "विश्व धरोहर स्थल", "Culture advisor", "unesco, world heritage, unesco sites, heritage sites, monuments, यूनेस्को, धरोहर, विश्व धरोहर", advisor("culture")],
  ["Universities", "विश्वविद्यालय", "Culture advisor", "university, universities, colleges, nirf, iit, iits, विश्वविद्यालय, कॉलेज", advisor("culture")],
  ["Population and census", "जनसंख्या और जनगणना", "People advisor", "census, people, population of india, census 2011, जनगणना, आबादी, जनसंख्या", advisor("people")],
  ["Poverty and homes", "ग़रीबी और घर", "Prosperity advisor", "poverty, poor, housing, homes, standard of living, ग़रीबी, गरीबी, घर", advisor("prosperity")],
  ["Education and literacy", "शिक्षा और साक्षरता", "Knowledge advisor", "education, schools, school, graduates, students, शिक्षा, पढ़ाई, स्कूल", advisor("knowledge")],
  ["Farming and land", "खेती और ज़मीन", "Land advisor", "farming, agriculture, land use, soil, crops, खेती, कृषि, ज़मीन, मिट्टी", advisor("land")],
  ["Trade, ports and airports", "व्यापार, बंदरगाह और हवाई अड्डे", "Commerce advisor", "trade, commerce, exports, ports, airports, व्यापार, निर्यात", advisor("commerce")],
  ["Rank and filter every number", "हर संख्या का क्रम और छंटाई", "Explorer advisor", "table, tables, data, ranking, rank, statistics, data table, आंकड़े, तालिका", advisor("explorer")],
  ["The highest mountains", "सबसे ऊंचे पहाड़", "A guided story", "mountain, mountains, highest mountain, highest peak, himalaya, himalayas, पहाड़, हिमालय, सबसे ऊंचा पहाड़", (app) => app.explore?.stories.open("peaks")],
  ["Quiz: find the place", "प्रश्नोत्तरी: जगह खोजें", "Explore", "quiz, game, games, test, play, क्विज़, खेल, प्रश्नोत्तरी", explore("quiz")],
  ["Guided stories", "कहानियां", "Explore", "story, stories, tour, trip, trips, itinerary, tourism, travel, कहानी, कहानियां, यात्रा, घूमना, पर्यटन", explore("stories")],
  ["Compare two places", "दो जगहों की तुलना", "Explore", "compare, comparison, vs, versus, तुलना", explore("compare")],
  ["Find the animals", "जानवर खोजें", "Explore", "animals, animal, wildlife, जानवर, पशु, वन्यजीव", explore("animals")],
  ["Map to print", "छापने का नक्शा", "Explore", "print, outline map, blank map, worksheet, map to print, outline, छापना, प्रिंट", explore("print")],
  ["Almanac", "ज्ञानकोश", "What every number means and where it comes from", "almanac, sources, data sources, help, about, licence, स्रोत, मदद", (app) => app.pedia?.open()],
  ["India", "भारत", "The whole country", "bharat, bharatvarsh, hindustan, whole india, भारत, हिंदुस्तान, इंडिया, भारतवर्ष", (app) => { app.clearSelection(); app.home(); }],
  ["Weather now", "अभी का मौसम", "Rain, temperature and air, live", "weather, weather today, forecast, aqi, air quality, pollution, मौसम, प्रदूषण, वायु प्रदूषण", (app) => {
    const l = [...app.lensById.values()].find((x) => x.live);
    l ? app.setLens(l) : lens("temperature")(app);
  }],
];

// Regions and physical features without a line round them: [name, Hindi, what and where, other names, lon, lat, about how far
// the middle is from the edge in km]. Positions are those of their Wikipedia articles, sizes by eye: the marker says "roughly".
const REGIONS = [
  ["Siachen Glacier", "सियाचिन हिमनद", "Glacier · Ladakh", "siachen, सियाचिन", 77.11, 35.42, 38], ["Gangotri Glacier", "गंगोत्री हिमनद", "Glacier · Uttarakhand", "gomukh, गोमुख", 79.08, 30.92, 15],
  ["Thar Desert", "थार मरुस्थल", "Desert · Rajasthan", "thar, great indian desert, marusthal, थार, मरुस्थल, रेगिस्तान, desert", 71.5, 27.0, 240],
  ["Great Rann of Kutch", "कच्छ का बड़ा रण", "Salt desert · Gujarat", "rann of kutch, rann, white desert, rann of kachchh, कच्छ का रण, रण", 69.9, 23.95, 110],
  ["Little Rann of Kutch", "कच्छ का छोटा रण", "Salt marsh · Gujarat", "little rann, छोटा रण", 71.35, 23.6, 45], ["Cold desert of Spiti", "स्पीति का शीत मरुस्थल", "Cold desert · Himachal Pradesh", "spiti, spiti valley, cold desert, स्पीति", 78.05, 32.25, 45],
  ["Kashmir Valley", "कश्मीर घाटी", "Valley · Jammu and Kashmir", "kashmir, vale of kashmir, कश्मीर", 74.8, 34.03, 65], ["Nubra Valley", "नुब्रा घाटी", "Valley · Ladakh", "nubra, नुब्रा", 77.55, 34.68, 35],
  ["Kangra Valley", "कांगड़ा घाटी", "Valley · Himachal Pradesh", "कांगड़ा घाटी", 76.3, 32.1, 40], ["Araku Valley", "अराकू घाटी", "Valley · Andhra Pradesh", "araku, अराकू", 82.87, 18.33, 15],
  ["Doon Valley", "दून घाटी", "Valley · Uttarakhand", "doon, दून", 78.03, 30.32, 30],
  ["Konkan", "कोंकण", "Coast · Maharashtra and Goa", "konkan coast, कोंकण", 73.4, 17.0, 230], ["Malabar Coast", "मालाबार तट", "Coast · Keralam", "malabar, मालाबार", 75.8, 11.2, 170],
  ["Coromandel Coast", "कोरोमंडल तट", "Coast · Tamil Nadu and Andhra Pradesh", "coromandel, कोरोमंडल", 80.0, 12.8, 250], ["Sundarbans", "सुंदरबन", "Mangrove delta · West Bengal", "sunderbans, mangroves, सुंदरवन", 88.85, 21.9, 50],
  ["Indo-Gangetic Plain", "गंगा का मैदान", "Plain · Punjab to West Bengal", "gangetic plain, ganga plain, northern plains, north indian plain, उत्तरी मैदान", 81.0, 26.8, 560], ["Terai", "तराई", "Wet plain below the Himalaya · Uttar Pradesh", "tarai", 81.2, 28.1, 190],
  ["Doab", "दोआब", "Land between the Ganga and the Yamuna · Uttar Pradesh", "ganga yamuna doab", 78.8, 27.7, 190], ["Awadh", "अवध", "Region · Uttar Pradesh", "oudh", 81.3, 26.8, 120], ["Purvanchal", "पूर्वांचल", "Region · Uttar Pradesh", "eastern up", 83.2, 26.0, 110],
  ["Bundelkhand", "बुंदेलखंड", "Region · Uttar Pradesh and Madhya Pradesh", "", 79.5, 25.0, 140], ["Baghelkhand", "बघेलखंड", "Region · Madhya Pradesh", "", 81.4, 24.3, 90], ["Mithila", "मिथिला", "Region · Bihar", "mithilanchal, मिथिलांचल", 86.0, 26.2, 90],
  ["Vidarbha", "विदर्भ", "Region · Maharashtra", "", 78.6, 20.7, 190], ["Marathwada", "मराठवाड़ा", "Region · Maharashtra", "", 76.3, 19.1, 150], ["Khandesh", "ख़ानदेश", "Region · Maharashtra", "", 74.9, 21.0, 80],
  ["Saurashtra", "सौराष्ट्र", "Peninsula · Gujarat", "kathiawar, काठियावाड़", 70.8, 21.9, 150], ["Malwa", "मालवा", "Region · Madhya Pradesh", "", 75.9, 23.3, 140], ["Mewar", "मेवाड़", "Region · Rajasthan", "", 74.0, 24.8, 100], ["Marwar", "मारवाड़", "Region · Rajasthan", "", 72.8, 26.3, 130],
  ["Shekhawati", "शेखावाटी", "Region · Rajasthan", "", 75.2, 28.0, 65], ["Bastar region", "बस्तर अंचल", "Region · Chhattisgarh", "", 81.6, 19.3, 110], ["Rayalaseema", "रायलसीमा", "Region · Andhra Pradesh", "", 78.4, 14.5, 130], ["Coastal Andhra", "तटीय आंध्र", "Region · Andhra Pradesh", "", 81.6, 16.8, 180],
  ["Telangana Plateau", "तेलंगाना पठार", "Plateau · Telangana", "", 78.9, 17.7, 150], ["Kongu Nadu", "कोंगु नाडु", "Region · Tamil Nadu", "", 77.4, 11.1, 90], ["Barak Valley", "बराक घाटी", "Valley · Assam", "", 92.8, 24.8, 45], ["Seven Sisters", "सात बहनें", "The north-eastern states", "north east india, northeast, north east, ne india, पूर्वोत्तर", 93.4, 26.0, 330],
  ["Black cotton soil belt", "काली मिट्टी का इलाक़ा", "Soil · Maharashtra, Madhya Pradesh and Gujarat", "black soil, regur, deccan trap, काली मिट्टी", 75.8, 20.4, 290], ["Lakshadweep Sea islands", "लक्षद्वीप के द्वीप", "Coral islands · Lakshadweep", "coral reef, coral reefs, atolls", 72.6, 10.8, 110],
  ["Ram Setu", "राम सेतु", "Shoals between India and Sri Lanka · Tamil Nadu", "adam's bridge, adams bridge, रामसेतु", 79.5, 9.12, 22], ["Loktak wetlands", "लोकटक की आर्द्रभूमि", "Ramsar wetland · Manipur", "phumdis", 93.8, 24.55, 14],
];
// Beaches: positions of their Wikipedia articles.
const BEACHES = [
  ["Baga Beach", "बागा बीच", "Goa", 73.7517, 15.5553], ["Calangute Beach", "कलंगुट बीच", "Goa", 73.7553, 15.5439], ["Palolem Beach", "पालोलेम बीच", "Goa", 74.0232, 15.01], ["Radhanagar Beach", "राधानगर बीच", "Andaman and Nicobar Islands", 92.951, 11.9844],
  ["Marina Beach", "मरीना बीच", "Tamil Nadu", 80.2824, 13.05], ["Dhanushkodi Beach", "धनुषकोडी बीच", "Tamil Nadu", 79.4183, 9.1794], ["Puri Beach", "पुरी बीच", "Odisha", 85.8245, 19.7983], ["Kovalam Beach", "कोवलम बीच", "Keralam", 76.9787, 8.4004],
  ["Varkala Beach", "वर्कला बीच", "Keralam", 76.703, 8.7357], ["Juhu Beach", "जुहू बीच", "Maharashtra", 72.8267, 19.0988], ["Om Beach", "ओम बीच", "Karnataka", 74.3237, 14.519], ["Ramakrishna Beach", "रामकृष्ण बीच", "Andhra Pradesh", 83.3237, 17.7142],
  ["Rushikonda Beach", "ऋषिकोंडा बीच", "Andhra Pradesh", 83.3853, 17.7825], ["Digha Beach", "दीघा बीच", "West Bengal", 87.5074, 21.6266],
];
const TROPIC = 23.4364; // °N, https://en.wikipedia.org/wiki/Tropic_of_Cancer

// Asked for, and not here: what the nearest thing is. The words are matched whole, anywhere in what was typed.
const NO_DATA = [
  [/\b(elections?|votes?|voting|politics|political|party|parties|mp|mla|chief minister|parliament|constituency)\b|चुनाव|राजनीति|मुख्यमंत्री|सांसद|विधायक/, "elections and politics", "People and Economy, in Advisors, are the nearest.", "चुनाव और राजनीति", "सलाहकारों में लोग और अर्थव्यवस्था सबसे पास हैं।"],
  [/\b(crimes?|murders?|theft|safety|police)\b|अपराध|पुलिस|सुरक्षा/, "crime", "A place's card has its people, homes and schools.", "अपराध", "जगह के कार्ड में लोग, घर और शिक्षा के आंकड़े हैं।"],
  [/\b(unemployment|unemployed|jobless)\b|बेरोज़?गारी/, "unemployment", "What people work at is in the Economy advisor.", "बेरोज़गारी", "लोग क्या काम करते हैं, यह अर्थव्यवस्था सलाहकार में है।"],
  [/\b(hospitals?|doctors?|clinics?|medical)\b|अस्पताल|डॉक्टर/, "hospitals", "The nearest lenses are Institutional births, Stunting and Improved sanitation.", "अस्पताल", "सबसे पास के लेंस संस्थागत प्रसव, ठिगनापन और बेहतर शौचालय हैं।"],
  [/\b(rents?|salary|salaries|wages?|house prices?|property|cost of living)\b|किराया|वेतन|तनख़?्वाह/, "rents or wages", "Compare two places shows what the open data has on cities.", "किराया या वेतन", "दो जगहों की तुलना में शहरों के उपलब्ध आंकड़े हैं।"],
  [/\b(festivals?|food|cuisine|recipes?|dance|music|cricket|stadiums?|hotels?|restaurants?)\b|त्योहार|त्यौहार|खाना|नृत्य|संगीत|क्रिकेट|होटल/, "festivals, food, sport or hotels", "The Culture advisor and Guided stories are the nearest.", "त्योहार, खाना, खेल या होटल", "संस्कृति सलाहकार और कहानियां सबसे पास हैं।"],
  [/\b(caste census|obc|brahmin|jati|gotra)\b|जाति/, "single castes", "The census counts Scheduled Castes and Scheduled Tribes: both are lenses.", "अलग-अलग जातियां", "जनगणना अनुसूचित जाति और जनजाति गिनती है: दोनों लेंस हैं।"],
];
/** [English, Hindi] on a thing the map has no data on, or null. `q`: what was typed, in lower case. */
export function noDataOn(q) {
  const hit = NO_DATA.find(([re]) => re.test(q));
  return hit ? [`There is no data on ${hit[1]} here. ${hit[2]}`, `यहां ${hit[3]} के आंकड़े नहीं हैं। ${hit[4]}`] : null;
}

/** The marker of a region: a dashed ring with its name, until something else is chosen, the map is clicked or Esc. */
function marker(app) {
  if (app.regionMark) return app.regionMark;
  let at = null;
  const set = (v) => { const had = !!at; at = v; app.requestDraw(); return had; };
  app.registerOverlay({
    id: "region", z: 62, space: "screen",
    draw(ctx, cam) {
      if (!at) return;
      const [x, y] = cam.toScreen(at.x, at.y), r = at.r * cam.scale;
      ctx.beginPath();
      if (at.line) at.line.forEach((p, k) => { const [a, b] = cam.toScreen(...p); k ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
      else ctx.arc(x, y, Math.max(14, r), 0, Math.PI * 2);
      ctx.setLineDash([9, 6]);
      for (const [w, c] of [[6, "rgba(10,10,14,.6)"], [2.5, "#ffcf4d"]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.font = "600 17px Georgia, serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(10,10,14,.85)";
      const ty = at.line ? cam.toScreen(...at.line[at.line.length >> 1])[1] - 12 : y - Math.max(14, r) - 10 > 90 ? y - Math.max(14, r) - 10 : y;
      ctx.strokeText(at.name, x, ty);
      ctx.fillStyle = "#ffe9b0";
      ctx.fillText(at.name, x, ty);
    },
  });
  app.on("escape", () => set(null));
  app.on("select", (s) => { if (s) set(null); });
  app.on("mapclick", () => { set(null); return false; });
  return (app.regionMark = { set });
}
function show(app, name, sub, box, mark) {
  app.clearSelection();
  marker(app).set({ ...mark, name });
  app.fitBounds(...box, { maxScale: 5 });
  app.ui.toast?.(lang() === "hi" ? `${name}: गोला मोटे तौर पर जगह दिखाता है। Esc से हटाएं।` : `${name} (${sub}). The ring shows roughly where. Esc clears it.`, 5000);
}

/** Search entries for initSearch().add(). `projection`: world.json's. */
export function topicEntries(projection) {
  const said = (en, hi) => (lang() === "hi" ? hi : en);
  const round = (name, hi, sub, also, lon, lat, r, icon) => {
    const { x, y } = project(projection, lon, lat), pad = r * 1.35;
    return { kind: "region", name, hiName: hi, sub, otherNames: also, icon, size: 0.5, x, y, pick: (app) => show(app, said(name, hi), sub, [x - pad, y - pad, x + pad, y + pad], { x, y, r }) };
  };
  const line = Array.from({ length: 60 }, (_, k) => { const p = project(projection, 68.5 + k * 0.43, TROPIC); return [p.x, p.y]; });
  return [
    ...TOPICS.map(([name, hi, sub, also, pick]) => ({ kind: "topic", name, hiName: hi, sub, otherNames: also, icon: "pedia", size: 0.9, pick })),
    ...REGIONS.map(([name, hi, sub, also, lon, lat, r]) => round(name, hi, sub, also, lon, lat, r, "terrain")),
    ...BEACHES.map(([name, hi, state, lon, lat]) => round(name, hi, `Beach · ${state}`, `${hi.replace(" बीच", "")} समुद्र तट`, lon, lat, 4, "r-hydro")),
    { kind: "region", name: "Tropic of Cancer", hiName: "कर्क रेखा", sub: "Line at 23.4° N", otherNames: "kark rekha, कर्क रेखा", icon: "terrain", size: 0.6,
      pick: (app) => show(app, said("Tropic of Cancer", "कर्क रेखा"), "the sun stands overhead here at noon on the June solstice", [0, line[30][1] - 900, app.w.raw.width, line[30][1] + 900], { x: line[30][0], y: line[30][1], r: 0, line }) },
  ];
}
