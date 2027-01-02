// How much of India each source covers, and whether a newer edition is due (issue 43), for the Almanac's Sources page. Checked on
// 1 January 2027; what was read then is linked. A source that is not listed here shows neither line. No DOM: Node tests it.
import { pick } from "../i18n/index.js";

export const CHECKED = "2027-01-01";
const CENSUS = { kind: "due", en: "A new one is due: people are counted for Census 2027 in February 2027, and the first results are expected later that year.",
  hi: "नई आने वाली है: जनगणना 2027 में लोगों की गिनती फ़रवरी 2027 में है, और पहले नतीजे उसी साल अपेक्षित हैं।", url: "https://www.devdiscourse.com/article/headlines/3999733-mha-notifies-census-2027-population-enumeration-schedule-house-to-house-exercise-from-january-25" };
const LIVING = { kind: "living", en: "It changes all the time; this is a copy from the date above.", hi: "यह बदलता रहता है; यह ऊपर लिखी तारीख़ की प्रति है।" };
const FIXED = { kind: "fixed", en: "A finished work: we know of no newer edition.", hi: "पूरा हो चुका काम: इसके नए संस्करण की जानकारी नहीं है।" };
const YEARLY = { kind: "due", en: "It comes out every year, so look for a newer one.", hi: "यह हर साल आता है, इसलिए नया आ चुका हो सकता है।" };
const NEWEST = { kind: "newest", en: "The newest there is, as far as we know.", hi: "जहां तक पता है, यही सबसे नया है।" };
const SURVEY = { kind: "out", en: "The next survey, NFHS-6 (2023–24), is out. This map uses it for stunting and births in hospital.", hi: "अगला सर्वेक्षण, NFHS-6 (2023–24), आ चुका है। नाटेपन और अस्पताल में जन्म के लिए यह नक्शा उसी को लेता है।" };

// source → [what it covers, in Hindi, its edition]. "districts" is counted from the districts' own figures: see coverage().
const ALL = ["All of India", "पूरा भारत"], DISTRICTS = ["districts", ""];
const LIST = {
  census2011_pca: [...DISTRICTS, CENSUS], census2011_a02: [...DISTRICTS, CENSUS], census2011_b04: [...DISTRICTS, CENSUS], census2011_c01: [...DISTRICTS, CENSUS], census2011_c16: [...DISTRICTS, CENSUS],
  census2011_hl: [...DISTRICTS, CENSUS], census2011_houses: [...DISTRICTS, CENSUS], census2011_subdistricts: [...DISTRICTS, CENSUS],
  census2011_cities: ["505 towns of 1 lakh people or more", "1 लाख या ज़्यादा लोगों के 505 शहर", CENSUS],
  nfhs5_districts: [...DISTRICTS, SURVEY], nfhs5_anaemia: [...DISTRICTS, { kind: "newest", en: "The newest with this figure: the next survey, NFHS-6, prints none.", hi: "इस आंकड़े के लिए यही सबसे नया है: अगले सर्वेक्षण NFHS-6 में यह छपा नहीं।" }],
  nfhs6_districts: [...DISTRICTS, { ...NEWEST, en: "The newest there is, still provisional.", hi: "यही सबसे नया है, पर अभी अंतिम नहीं।" }], nfhs6_more: [...DISTRICTS, { ...NEWEST, en: "The newest there is, still provisional.", hi: "यही सबसे नया है, पर अभी अंतिम नहीं।" }],
  nfhs6_women_paid: ["35 of 36 states and territories (not Manipur)", "36 में से 35 राज्य और प्रदेश (मणिपुर नहीं)", { ...NEWEST, en: "The newest there is, still provisional.", hi: "यही सबसे नया है, पर अभी अंतिम नहीं।" }],
  niti_mpi: [...DISTRICTS, { ...NEWEST, url: "https://ophi.org.uk/node/3714" }], des_apy: [...DISTRICTS, YEARLY], worldcover: [...DISTRICTS, FIXED], flood_severity: [...DISTRICTS, FIXED], landslide_atlas: [...DISTRICTS, FIXED], lgd: [...DISTRICTS, YEARLY],
  population_projections: ["All 36 states and territories", "सभी 36 राज्य और केंद्र शासित प्रदेश", { ...CENSUS, en: "It starts from the census of 2011, so a new one can only follow Census 2027.", hi: "यह 2011 की जनगणना से शुरू होता है, इसलिए नया जनगणना 2027 के बाद ही आएगा।" }],
  rbi_gsdp: ["34 of 36 states and territories", "36 में से 34 राज्य और प्रदेश", YEARLY],
  rbi_social: ["23 to 36 states and territories, by the measure", "माप के हिसाब से 23 से 36 राज्य और प्रदेश", YEARLY],
  mopsw_ports: ["The 12 Major Ports; the smaller ports are not in it", "12 प्रमुख बंदरगाह; छोटे इसमें नहीं", { kind: "out", en: "The figures of 2025–26 are out; this map still has those of 2024–25.", hi: "2025–26 के आंकड़े आ चुके हैं; इस नक्शे पर अभी 2024–25 के हैं।", url: "https://shipmin.gov.in/sites/default/files/Cargo%20handled%20at%20Major%20Ports%20March%202026.pdf" }],
  aai_airports: ["The 140 airports that AAI reports", "140 हवाई अड्डे, जिनके आंकड़े AAI देता है", YEARLY], flight_airports: ["Airports with 1,000 passengers or more in a year", "साल में 1,000 या ज़्यादा यात्रियों वाले हवाई अड्डे", YEARLY],
  coal_directory: ["Every coalfield it lists; the map shows the largest", "इसके सभी कोयला क्षेत्र; नक्शे पर सबसे बड़े", YEARLY], ppac_oil_gas: ["Every state that produces oil or gas", "तेल या गैस निकालने वाले सभी राज्य", YEARLY], ppac_refineries: ["All 23 refineries", "सभी 23 रिफ़ाइनरी", YEARLY],
  nirf: ["The top 100 of those that applied to be ranked", "रैंकिंग में शामिल हुए संस्थानों में पहले 100", YEARLY], national_parks: ["Every national park in its table", "इसकी तालिका के सभी राष्ट्रीय उद्यान", YEARLY],
  unesco_whc: ["All 45 World Heritage Sites of India", "भारत के सभी 45 विश्व धरोहर स्थल", { ...NEWEST, en: "Up to date: the newest site, Sarnath, was added in July 2026.", hi: "ताज़ा: सबसे नया स्थल सारनाथ जुलाई 2026 में जुड़ा।", url: "https://ddnews.gov.in/en/sarnath-joins-unesco-world-heritage-list-taking-indias-heritage-tally-to-45/" }],
  wri_gppd: ["1,589 power plants", "1,589 बिजलीघर", { kind: "fixed", en: "The last edition is of June 2021, so plants built since are missing.", hi: "आख़िरी संस्करण जून 2021 का है, इसलिए बाद में बने बिजलीघर नहीं हैं।", url: "https://www.github.com/wri/global-power-plant-database" }],
  industry_centres: ["The main centres only: a list made by hand", "केवल मुख्य केंद्र: हाथ से बनी सूची", FIXED], metal_mines: ["Nineteen centres only: a list made by hand", "केवल 19 केंद्र: हाथ से बनी सूची", FIXED],
  cru_cl2: [...ALL, FIXED], cru_ts_rain: [...ALL, YEARLY], etopo: [...ALL, FIXED], relief_tiles: [...ALL, FIXED], terrain_tiles: ["Around each peak with a 3D view", "3D दृश्य वाली हर चोटी के आसपास", FIXED],
  india_boundaries: ["All 36 states and territories and 735 districts of 2021", "सभी 36 राज्य और प्रदेश, और 2021 के 735 ज़िले", { kind: "out", en: "States have made new districts since 2021; they are not drawn yet.", hi: "2021 के बाद राज्यों ने नए ज़िले बनाए हैं; वे अभी नक्शे पर नहीं हैं।" }],
  country_outlines: ["The countries of the world, with India's official boundary", "दुनिया के देश, भारत की आधिकारिक सीमा के साथ", FIXED], plate_model: ["The whole Earth", "पूरी पृथ्वी", FIXED],
  world_bank: ["India as a whole, among the countries that have a figure", "पूरा भारत, उन देशों के बीच जिनके आंकड़े हैं", YEARLY], more_seaports: ["Four seaports", "चार बंदरगाह", LIVING],
  night_lights: ["districts", "", { kind: "out", en: "The satellite takes new pictures every month; this map uses those of 2024.", hi: "उपग्रह हर महीने नई तस्वीरें लेता है; इस नक्शे में 2024 की हैं।" }],
  ghs_pop: ["districts", "", { ...CENSUS, en: "It is worked out from the census of 2011; the people counted for Census 2027 will replace it.", hi: "यह 2011 की जनगणना से निकाला गया है; जनगणना 2027 की गिनती इसकी जगह लेगी।" }],
  census_ages: ["The 640 districts of 2011", "2011 के 640 ज़िले", CENSUS],
  tourist_visits: ["All 36 states and territories", "सभी 36 राज्य और केंद्र शासित प्रदेश", { kind: "out", en: "The table has 2025 too, but its foreign visits of 2025 are only an estimate for every state.", hi: "तालिका में 2025 भी है, पर उसमें 2025 के विदेशी पर्यटक हर राज्य के लिए केवल अनुमान हैं।" }],
  plfs_2025: ["All 36 states and territories", "सभी 36 राज्य और केंद्र शासित प्रदेश", YEARLY],
  city_growth: ["Cities whose area stayed the same between the two censuses", "वे शहर जिनका इलाक़ा दोनों जनगणनाओं में एक ही रहा", CENSUS],
  people_1901: ["The 640 districts of 2011; 68 to 69 of them have no count of their own before 1951", "2011 के 640 ज़िले; 1951 से पहले इनमें 68 से 69 की अलग गिनती नहीं है", CENSUS],
  climate_2050: ["All of India, in squares of about 28 km", "पूरा भारत, लगभग 28 किमी के चौकोर में", FIXED],
  built_up: ["All of India, and 468 cities up close", "पूरा भारत, और पास से 468 शहर", FIXED],
  language_voices: ["Languages in which a volunteer has given a recording", "वे भाषाएं जिनमें किसी स्वयंसेवक ने रिकॉर्डिंग दी है", LIVING],
  osm_hospitals: ["42,823 hospitals drawn by volunteers; the list is not complete", "स्वयंसेवकों के दर्ज किए 42,823 अस्पताल; सूची पूरी नहीं है", LIVING],
  train_timetable: ["5,208 trains, without most suburban ones", "5,208 ट्रेनें, ज़्यादातर लोकल ट्रेनों के बिना", { kind: "out", en: "Trains run to newer timetables now; this is the one of 2016.", hi: "ट्रेनें अब नई समय-सारणी से चलती हैं; यह 2016 की है।" }],
  datameet_districts_2011: ["The 640 districts of 2011", "2011 के 640 ज़िले", FIXED],
  hydrolakes: ["Lakes of 10 hectares or more", "10 हेक्टेयर या बड़ी झीलें", FIXED], natural_earth: [...ALL, FIXED], natural_earth_regions: [...ALL, FIXED], natural_earth_roads: ["The main roads and railways only", "केवल मुख्य सड़कें और रेल लाइनें", FIXED],
  ibtracs_ni: ["Every cyclone of the two seas since 1990", "1990 से दोनों समुद्रों के सभी चक्रवात", YEARLY], usgs_earthquakes: ["Every quake of magnitude 5 or more since 1976", "1976 से 5 या ज़्यादा तीव्रता के सभी भूकंप", LIVING],
  capitals: ["All 36 states and territories", "सभी 36 राज्य और केंद्र शासित प्रदेश", LIVING], gbif_wildlife: ["Where people have recorded an animal: few records where few go", "जहां लोगों ने जानवर देखकर दर्ज किया: जहां कम लोग जाते हैं, वहां कम", LIVING],
  dams: ["What volunteers have recorded, not every dam", "जो स्वयंसेवकों ने दर्ज किया, हर बांध नहीं", LIVING],
  ...Object.fromEntries(["osm_canals_falls", "osm_highways", "osm_nature", "osm_rivers", "osm_transport", "city_maps", "wikidata_all_stations", "wikidata_heritage", "wikidata_hindi_names", "wikidata_mountains", "wikidata_stations", "geonames_cities"]
    .map((id) => [id, ["What volunteers have recorded; some places are missing", "जो स्वयंसेवकों ने दर्ज किया; कुछ जगहें छूटी हैं", LIVING]])),
};
export const LISTED = Object.keys(LIST);

/** source → the most districts that one of its figures is there for. counties: counties.json with the columns of the other files. */
export function coverage(counties) {
  const out = {};
  for (const f of counties?.fields || []) {
    const i = counties.columns.indexOf(f.key), n = i < 0 ? 0 : counties.rows.filter((r) => r[i] != null).length;
    if (f.source) out[f.source] = Math.max(out[f.source] || 0, n);
  }
  return out;
}
/** What to say of a source: {covers, edition, kind, url} (covers null while the districts are not loaded), or null. */
export function statusOf(id, counties = null) {
  const [en, hi, e] = LIST[id] || [];
  if (!e) return null;
  const n = en === "districts" && counties ? coverage(counties)[id] : null, of = counties?.rows?.length;
  const covers = en !== "districts" ? pick(en, hi) : n == null ? null : pick(`${n} of ${of} districts have a figure from it`, `${of} में से ${n} ज़िलों के आंकड़े इसी से हैं`);
  return { covers, edition: pick(e.en, e.hi), kind: e.kind, url: e.url || null };
}
