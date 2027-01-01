// A title for a city or a district from its work: "Silk sari town", "Coconut district" (issue 43). The best known are written by hand, each
// read on the Wikipedia page named beside it (December 2026 and 1 January 2027); the others follow from the crops and the workers of the
// place itself, by the rules below. No DOM, so tests/test_places_js.py runs it in Node.
import { drawn, pick } from "../i18n/index.js";

// name on the map | English | Hindi | page of en.wikipedia.org (left out: the same as the name). Every name is on the map once.
const CITIES = `
Surat|Textile and diamond city|कपड़े और हीरों का शहर
Moradabad|Brass city|पीतल नगरी
Firozabad|Glass and bangle city|कांच और चूड़ियों का शहर
Tiruppur|Knitwear city|होज़री और बुने कपड़ों का शहर
Kancheepuram|Silk sari town|रेशमी साड़ियों का शहर|Kanchipuram
Sivakasi|Fireworks and matches town|पटाखों और माचिस का शहर
Panipat|City of weavers|बुनकरों का शहर
Ichalkaranji|Power-loom town|पावरलूम का शहर
Bhiwandi|Power-loom city|पावरलूम का शहर
Malegaon|Power-loom city|पावरलूम का शहर
Aligarh|Lock city|तालों का शहर
Agra|Leather goods city|चमड़े के सामान का शहर
Jamshedpur|Steel city|इस्पात नगरी
Bokaro Steel City|Steel city|इस्पात नगरी
Durgapur|Steel city|इस्पात नगरी
Durg-Bhilainagar|Steel city|इस्पात नगरी|Bhilai
Rourkela|Steel city|इस्पात नगरी
Salem|Steel and textile city|इस्पात और कपड़े का शहर|Salem, Tamil Nadu
Dhanbad|Coal city|कोयला नगरी
Varanasi|Silk-weaving city|रेशम की बुनाई का शहर
Mirzapur-cum-Vindhyachal|Carpet and brassware town|क़ालीन और पीतल के बर्तनों का शहर|Mirzapur
Saharanpur|Wood-carving city|लकड़ी की नक्काशी का शहर
Karur|Textile town|कपड़े का शहर
Kollam|Cashew city|काजू का शहर
Sangli|Turmeric city|हल्दी का शहर
Erode|Turmeric and textile city|हल्दी और कपड़े का शहर
Meerut|Sports goods city|खेल के सामान का शहर
Jalandhar|Sports goods city|खेल के सामान का शहर
Ranipet|Leather town|चमड़े का शहर
Ambur|Leather town|चमड़े का शहर
Vaniyambadi|Leather town|चमड़े का शहर
Bhagalpur|Silk city|रेशम नगरी
Korba|Coal and power city|कोयले और बिजली का शहर|Korba, Chhattisgarh
Singrauli|Coal and power city|कोयले और बिजली का शहर
Neyveli|Lignite town|लिग्नाइट का शहर
Jaipur|City of gems and jewellery|रत्नों और गहनों का शहर
Lucknow|City of chikan embroidery|चिकनकारी का शहर
Khurja|Pottery town|चीनी मिट्टी के बर्तनों का शहर
Kota|Coaching city|कोचिंग नगरी|Kota, Rajasthan
Hosur|Factory city|कारख़ानों का शहर
Gurugram|IT city|आईटी का शहर|Gurgaon
Bengaluru|IT city|आईटी का शहर|Bangalore
Hyderabad|City of pearls, medicines and IT|मोतियों, दवाओं और आईटी का शहर
Visakhapatnam|Port and heavy industry city|बंदरगाह और भारी उद्योग का शहर
Bhuj|Handicraft town|हस्तशिल्प का शहर
Robertson Pet|Town of the old gold mines|सोने की पुरानी खदानों का शहर|Kolar Gold Fields
Bhilwara|Textile city|कपड़े का शहर
Burhanpur|Textile city|कपड़े का शहर
Beawar|Cement town|सीमेंट का शहर
Batala|Iron foundry town|लोहे की ढलाई का शहर
Dindigul|Lock city|तालों का शहर
Madurai|Jasmine city|चमेली का शहर
Gaya|City of pilgrims|तीर्थयात्रियों का शहर|Gaya, India
Morvi|Ceramics town|सिरेमिक टाइलों का शहर|Morbi
Alappuzha|Coir town|कॉयर (नारियल की जटा) का शहर
Guntur|Chilli city|मिर्च का शहर
Jalgaon|Banana city|केले का शहर
Solapur|City of chadars and towels|चादरों और तौलियों का शहर
Anklesvar|Chemicals town|रसायन उद्योग का शहर|Ankleshwar
Jamnagar|Brass parts and oil refining city|पीतल के पुर्ज़ों और तेलशोधन का शहर
Eluru|Carpet town|क़ालीनों का शहर`;
const DISTRICTS = `
Tinsukia|Tea district|चाय का ज़िला|Tinsukia district
Jorhat|Tea district|चाय का ज़िला
The Nilgiris|Tea district|चाय का ज़िला|Nilgiris district
Idukki|Spice district|मसालों का ज़िला|Idukki district
Kodagu|Coffee and pepper district|कॉफ़ी और काली मिर्च का ज़िला|Kodagu district
Chikkamagaluru|Coffee district|कॉफ़ी का ज़िला|Chikmagalur
Kottayam|Rubber district|रबड़ का ज़िला
Shupiyan|Apple district|सेब का ज़िला|Shopian
Pashchimi Singhbhum|Iron ore district|लौह अयस्क का ज़िला|West Singhbhum district
Anugul|Coal and industry district|कोयले और उद्योग का ज़िला|Angul
Koraput|Bauxite district|बॉक्साइट का ज़िला|Koraput district
Kachchh|Salt and craft district|नमक और हस्तशिल्प का ज़िला|Kutch district
Muzaffarnagar|Sugar district|चीनी और गुड़ का ज़िला
Muzaffarpur|Litchi district|लीची का ज़िला
Dhanbad|Coal district|कोयले का ज़िला|Dhanbad district
Singrauli|Coal and power district|कोयले और बिजली का ज़िला|Singrauli district
Namakkal|Egg district|अंडों का ज़िला
Kannauj|Perfume district|इत्र का ज़िला
Bhadohi|Carpet district|क़ालीनों का ज़िला`;
const read = (text) => new Map(text.trim().split("\n").map((l) => l.split("|")).map(([name, en, hi, page]) => [name, { en, hi, page: page || name }]));
export const WRITTEN = { city: read(CITIES), district: read(DISTRICTS) };

// A district's leading crop, in the words of a title. The everyday grains ask for more: see cropTitle().
const CROPS = { Rice: ["Rice", "चावल"], Wheat: ["Wheat", "गेहूं"], Maize: ["Maize", "मक्का"], Cotton: ["Cotton", "कपास"], Soybean: ["Soybean", "सोयाबीन"], Coconut: ["Coconut", "नारियल"], Sugarcane: ["Sugarcane", "गन्ने"],
  "Pearl millet (bajra)": ["Bajra", "बाजरे"], "Sorghum (jowar)": ["Jowar", "ज्वार"], "Finger millet (ragi)": ["Ragi", "रागी"], "Rapeseed and mustard": ["Mustard", "सरसों"], Groundnut: ["Groundnut", "मूंगफली"],
  "Chickpea (gram)": ["Gram", "चने"], Arecanut: ["Arecanut", "सुपारी"], "Green gram (moong)": ["Moong", "मूंग"], Castor: ["Castor", "अरंडी"], "Pigeon pea (arhar)": ["Arhar", "अरहर"], "Black pepper": ["Pepper", "काली मिर्च"],
  "Black gram (urad)": ["Urad", "उड़द"], Guar: ["Guar", "ग्वार"], Cashew: ["Cashew", "काजू"], Potato: ["Potato", "आलू"], Barley: ["Barley", "जौ"] };
const GRAINS = ["Rice", "Wheat", "Maize"], TREES = ["Coconut", "Arecanut", "Cashew", "Black pepper"];
const FIELDS = 0.1; // of its land: where less is sown, the crops say little of a district

function cropTitle(d) {
  const [, crop, p] = /^([^;]+) (\d+)%/.exec(d.top_crops || "") || [], farm = d.employed ? d.food / d.employed : 0;
  if (!CROPS[crop] || d.crops_match === "parent" || d.crops_area / 100 < FIELDS * d.land_km2) return null;
  if (+p < (GRAINS.includes(crop) ? 50 : 25) || farm < (TREES.includes(crop) ? 0.05 : 0.4)) return null;
  const [en, hi] = CROPS[crop];
  return { text: pick(`${en} district`, `${hi} का ज़िला`), why: pick(`${drawn(crop)} has ${p}% of its crop area${d.crops_year ? ` (${d.crops_year})` : ""}`, `फ़सलों की ${p}% ज़मीन पर ${drawn(crop)}${d.crops_year ? ` (${d.crops_year})` : ""}`) };
}

// What the workers of a district do more than India's (districts.json `counties`): the kind, from how many times India's share, and the title.
// Teachers and nurses are a big share of the few salaried workers in the hills: only where they are many do they make a title.
const KINDS = [["industrial_zone", 1.8, "Workshop and factory district", "कारख़ानों और कारीगरों का ज़िला", "in workshops, factories and mines", "कारख़ानों और खदानों में हैं"],
  ["entertainment_complex", 2.5, "Hotels and travel district", "होटल और पर्यटन का ज़िला", "in hotels and restaurants", "होटलों और रेस्तरां में काम करते हैं"],
  ["commercial_hub", 1.6, "Trading district", "व्यापार का ज़िला", "in trade and finance", "व्यापार या वित्त में हैं"],
  ["campus", 2, "Schools, hospitals and IT district", "स्कूलों, अस्पतालों और आईटी का ज़िला", "in schools, hospitals and IT", "स्कूलों, अस्पतालों और आईटी में हैं"]];
function workTitle(d, kinds) {
  const farm = d.employed ? d.food / d.employed : null;
  if (farm == null) return null;
  const hit = farm < 0.5 && KINDS.map(([id, least, ...words]) => { const [, lq = 0, n = 0] = kinds?.find((x) => x[0] === id) || []; return { lq: id === "campus" && n < 30000 ? 0 : lq, least, words }; }).filter((x) => x.lq >= x.least).sort((a, b) => b.lq / b.least - a.lq / a.least)[0];
  if (hit) return { text: pick(hit.words[0], hit.words[1]), why: pick(`${hit.lq.toFixed(1)} times India's share of workers ${hit.words[2]} (2011)`, `भारत के मुक़ाबले ${hit.lq.toFixed(1)} गुना कामगार ${hit.words[3]} (2011)`) };
  const p = Math.round(farm * 100);
  return farm >= 0.5 ? { text: pick("Farming district", "खेती का ज़िला"), why: pick(`${p} of 100 main workers farm (2011)`, `100 में ${p} मुख्य कामगार खेती करते हैं (2011)`) } : null;
}

const written = (w) => w && { text: pick(w.en, w.hi), url: `https://en.wikipedia.org/wiki/${encodeURIComponent(w.page.replaceAll(" ", "_"))}` };

/** The title of a district: {text, why or url} or null. d: a counties.json row object; kinds: its `districts` in districts.json. */
export function districtTitle(d, kinds = null) {
  return written(WRITTEN.district.get(d.name)) || (d.method == null ? null : cropTitle(d) || workTitle(d, kinds));
}

/** … of a city. badge: its badge in districts.json ({label, text}). */
export function cityTitle(city, badge = null) {
  return written(WRITTEN.city.get(city.name)) || (badge ? { text: drawn(badge.label), why: drawn(badge.text) } : null);
}
