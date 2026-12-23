// What people type in the search box that is not a name on the map: a topic ("GDP", "World Heritage"), a part of the site
// ("quiz"), a region without borders or a beach (regionCards.js); and the things the map has no data on, with the nearest
// thing it does have. No DOM, so tests/test_search_js.py reads the lists in Node.
import { HILL_WORDS } from "./aliases.js";
import { regionItems } from "./regionCards.js";

const advisor = (id) => (app) => app.setMode("advisor", { id });
const explore = (id) => (app) => app.explore?.[id].open();
const lens = (id) => (app) => app.setLens(app.lensById.get(id));

// [name, Hindi, what it is, other words with commas between them, what it does]
const TOPICS = [
  ["GDP and income", "GDP और आय", "Economy advisor", "gdp, gsdp, income, per capita income, economy, richest state, अर्थव्यवस्था, जीडीपी, आय, आमदनी", advisor("economy")],
  ["Jobs and work", "काम और रोज़गार", "Economy advisor", "jobs, work, employment, workers, occupation, software, startup, startups, it jobs, it sector, it industry, सॉफ्टवेयर, स्टार्टअप, रोज़गार, नौकरी, काम", advisor("economy")],
  ["Power and electricity", "बिजली", "Energy advisor", "power, energy, power plants, installed capacity, installed capacity by state, power sites by state, sites, solar, wind power, thermal power, बिजलीघर, ऊर्जा, सौर ऊर्जा", advisor("energy")],
  ["Minerals and mines", "खनिज और खदानें", "Coalfields, mines and oil on the map", "minerals, mineral, mines, mine, mining, coal, iron ore, bauxite, manganese, copper, mica, ore, ores, natural resources, resources, खनिज, खनिज संपदा, खदान, खदानें, खान, खानें, खनन, कोयला, लौह अयस्क, बॉक्साइट, अभ्रक, अयस्क, संसाधन, प्राकृतिक संसाधन", (app) => {
    app.clearSelection(); app.home();
    app.ui.setMapToggle("plants", false); // the power plants would hide the mines
    for (const m of ["iron", "coal", "bauxite", "manganese", "metals", "oil"]) app.ui.setMapToggle(`mine-${m}`, true);
  }],
  ["World Heritage Sites", "विश्व धरोहर स्थल", "Culture advisor", "unesco, world heritage, unesco sites, heritage sites, monuments, यूनेस्को, धरोहर, विश्व धरोहर", advisor("culture")],
  ["Universities", "विश्वविद्यालय", "Culture advisor", "university, universities, colleges, nirf, iit, iits, विश्वविद्यालय, कॉलेज", advisor("culture")],
  ["Population and census", "जनसंख्या और जनगणना", "People advisor", "census, people, population of india, census 2011, जनगणना, आबादी, जनसंख्या", advisor("people")],
  ["Poverty and homes", "ग़रीबी और घर", "Prosperity advisor", "poverty, poor, housing, homes, standard of living, ग़रीबी, गरीबी, घर", advisor("prosperity")],
  ["Education and literacy", "शिक्षा और साक्षरता", "Knowledge advisor", "education, schools, school, graduates, students, शिक्षा, पढ़ाई, स्कूल", advisor("knowledge")],
  ["Farming and land", "खेती और ज़मीन", "Land advisor", "farming, agriculture, land use, soil, crops, tea, tea gardens, coffee, rubber, spices, खेती, कृषि, ज़मीन, मिट्टी, चाय, चाय बागान, कॉफ़ी, रबड़, मसाले", advisor("land")],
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

// Asked for, and not here: what the nearest thing is. The words are matched whole, anywhere in what was typed.
const NO_DATA = [
  [/\b(elections?|votes?|voting|politics|political|party|parties|mp|mla|chief minister|parliament|constituency)\b|चुनाव|राजनीति|मुख्यमंत्री|सांसद|विधायक/, "elections and politics", "People and Economy, in Advisors, are the nearest.", "चुनाव और राजनीति", "सलाहकारों में लोग और अर्थव्यवस्था सबसे पास हैं।"],
  [/\b(crimes?|murders?|theft|safety|police)\b|अपराध|पुलिस|सुरक्षा/, "crime", "A place's card has its people, homes and schools.", "अपराध", "जगह के कार्ड में लोग, घर और शिक्षा के आंकड़े हैं।"],
  [/\b(unemployment|unemployed|jobless)\b|बेरोज़?गारी/, "unemployment", "What people work at is in the Economy advisor.", "बेरोज़गारी", "लोग क्या काम करते हैं, यह अर्थव्यवस्था सलाहकार में है।"],
  [/\b(hospitals?|doctors?|clinics?|medical)\b|अस्पताल|डॉक्टर/, "hospitals", "The nearest lenses are Institutional births, Stunting and Improved sanitation.", "अस्पताल", "सबसे पास के लेंस संस्थागत प्रसव, ठिगनापन और बेहतर शौचालय हैं।"],
  [/\b(rents?|salary|salaries|wages?|house prices?|property|cost of living)\b|किराया|वेतन|तनख़?्वाह/, "rents or wages", "Compare two places shows what the open data has on cities.", "किराया या वेतन", "दो जगहों की तुलना में शहरों के उपलब्ध आंकड़े हैं।"],
  [/\b(festivals?|food|cuisine|recipes?|dance|music|cricket|stadiums?|hotels?|restaurants?)\b|त्योहार|त्यौहार|खाना|नृत्य|संगीत|क्रिकेट|होटल/, "festivals, food, sport or hotels", "The Culture advisor and Guided stories are the nearest.", "त्योहार, खाना, खेल या होटल", "संस्कृति सलाहकार और कहानियां सबसे पास हैं।"],
  [/^(schools?|school list|school near me|स्कूल|विद्यालय)$/, "single schools", "Literacy is a lens, and the Knowledge advisor says how far people studied.", "अलग-अलग स्कूलों", "साक्षरता एक लेंस है, और लोग कहां तक पढ़े, यह ज्ञान सलाहकार में है।"],
  [/\b(irrigation|irrigated|tube ?wells?)\b|सिंचाई|नलकूप/, "irrigated land", "Canals, dams and reservoirs are on the map, under Waters and Dams.", "सिंचित ज़मीन", "नहरें, बांध और जलाशय नक्शे पर हैं।"],
  [/\b(ground ?water|water table|borewells?)\b|भूजल|भू-जल|जलस्तर/, "groundwater", "The Rainfall and Tap water lenses are the nearest.", "भूजल", "वर्षा और नल के पानी के लेंस सबसे पास हैं।"],
  [/\b(mandi (price|rate|bhav|bhaav)s?|crop prices?|msp|market prices?)\b|मंडी (के )?(भाव|दाम|रेट)|(^| )(भाव|दाम|मंडी रेट|समर्थन मूल्य)( |$)|^मंडी$|^मंडियां$|\b(wheat|rice|paddy|onion|tomato|soybean|cotton) (price|rate|bhav)s?\b/, "crop prices", "What grows where is in the crop lenses and the Land advisor.", "फसलों के भाव", "कहां क्या उगता है, यह फसल के लेंस और भूमि सलाहकार में है।"],
  [/\b(yields?|crop production|productivity)\b|उपज|पैदावार/, "crop yields", "The crop lenses show how much of the land each crop takes.", "उपज", "फसल के लेंस दिखाते हैं कि कितनी ज़मीन पर कौन सी फसल है।"],
  [/\b(fertili[sz]ers?|urea|dap|manure)\b|(^| )(खाद|यूरिया|उर्वरक|डीएपी)( |$)/, "fertiliser", "What grows where is in the crop lenses and the Land advisor.", "खाद", "कहां क्या उगता है, यह फसल के लेंस और भूमि सलाहकार में है।"],
  [/\b(tea|coffee|rubber|spices?)\b(?! coast)|(^| )(चाय|कॉफ़?ी|कॉफ़ी|रबड़|मसाले)( |$)/, "tea, coffee, rubber or spices", "The big field crops are lenses, and the Land advisor has them by state.", "चाय, कॉफ़ी, रबड़ या मसालों", "बड़ी फसलों के लेंस हैं, और भूमि सलाहकार में राज्यों के हिसाब से आंकड़े हैं।"],
  [/\bmica\b|अभ्रक/, "mica mines", "The other minerals have their mines on the map.", "अभ्रक की खदानों", "दूसरे खनिजों की खदानें नक्शे पर हैं।"],
  [/\bjute\b|जूट|पटसन/, "jute", "The other crops are lenses, and Main crop shows what grows most.", "जूट", "दूसरी फसलों के लेंस हैं, और मुख्य फसल दिखाता है कि सबसे ज़्यादा क्या उगता है।"],
  [/\b(peacocks?|peafowl|birds?(?! (sanctuary|park))|sparrows?|parrots?)\b|(^| )मोर($| )|^पक्षी$|^चिड़िया$/, "peacocks and most other birds", "Find the animals lists the animals that are here, and parks and wetlands are on the map.", "मोर और ज़्यादातर पक्षियों", "जो जानवर यहां हैं, वे जानवर खोजें में हैं। उद्यान और आर्द्रभूमि नक्शे पर हैं।"],
  [/\b(trek(king|s)?|hik(e|es|ing))\b|ट्रेक(िंग)?/, "treks and walking routes", "The peaks, passes and hill stations are on the map.", "ट्रेकिंग के रास्तों", "चोटियां, दर्रे और हिल स्टेशन नक्शे पर हैं।"],
  [/\b(best time to visit|when to visit)\b|घूमने का सही समय/, "the best time to visit", "These lenses show how wet, hot and cold each place gets.", "घूमने के सबसे अच्छे समय", "ये लेंस दिखाते हैं कि हर जगह कितनी बारिश, गर्मी और सर्दी होती है।"],
  [/\b(caste census|obc|brahmin|jati|gotra)\b|जाति/, "single castes", "The census counts Scheduled Castes and Scheduled Tribes: both are lenses.", "अलग-अलग जातियां", "जनगणना अनुसूचित जाति और जनजाति गिनती है: दोनों लेंस हैं।"],
];
const PVTG_WORDS = "pvtg, pvtgs, particularly vulnerable tribal group, particularly vulnerable tribal groups, primitive tribes, विशेष पिछड़ी जनजाति, विशेष रूप से कमज़ोर जनजातीय समूह";
const MINES = "mine, mines, mining, minerals, mineral, खनिज, खनिज संपदा, खदान, खदानें, खान, खानें, खनन";
/** The kinds of thing a region or town answers to: "hill stations" and "PVTG" list them. */
const asksOf = (r) => (r.beach ? "बीच, समुद्र तट, समुद्र तट बीच, seaside, sea beach" : r.town && /^(Hill|Mountain|Ski)/.test(r.sub) ? HILL_WORDS : r.pvtg ? PVTG_WORDS
  : /^Ghat /.test(r.sub) ? "ghats, varanasi ghats, ghats of varanasi, ghats in varanasi, banaras ghats, ghats of banaras, kashi ghats, वाराणसी के घाट, बनारस के घाट, काशी के घाट" : "");
/** [English, Hindi] on a thing the map has no data on, or null. `q`: what was typed, in lower case. */
export function noDataOn(q) {
  const hit = NO_DATA.find(([re]) => re.test(q));
  return hit ? [`There is no data on ${hit[1]} here. ${hit[2]}`, `यहां ${hit[3]} के आंकड़े नहीं हैं। ${hit[4]}`] : null;
}

/** What was typed without the words the map has no data on: "crime rate bihar" → "rate bihar". */
export const withoutNoData = (q) => NO_DATA.reduce((s, [re]) => s.replace(new RegExp(re, "g"), " "), q).replace(/\s+/g, " ").trim();

/** Search entries for initSearch().add(). `projection`: world.json's. */
export function topicEntries(projection) {
  return [
    ...TOPICS.map(([name, hi, sub, also, pick]) => ({ kind: "topic", name, hiName: hi, sub, otherNames: also, asks: name === "Minerals and mines" ? MINES : "", icon: "pedia", size: 0.9, pick })),
    ...regionItems(projection).map((r) => ({ kind: r.beach ? "beach" : r.town ? "town" : "region", name: r.name, hiName: r.hi, sub: r.sub, otherNames: r.also, icon: r.beach ? "r-hydro" : "terrain", size: r.town ? 0.9 : 0.5, x: r.x, y: r.y,
      label: r.beach ? "Beach" : null, asks: asksOf(r), pick: (app) => app.openSite("regions", r.id, { fly: true, focus: true }) })),
  ];
}
