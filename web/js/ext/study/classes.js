// "Pick your class" (issue 24): the chapters on geography in the NCERT books of Classes 6 to 12, and what this map has for each.
// Only the titles of the books and chapters are NCERT's. The matching is ours, and no teacher has checked it: the page says so.
//
// The lists are those of the session 2026–27 (read on 2 January 2027). ncert.nic.in could not be opened from where this was written, so each
// list stands on two or more of the pages in its `src`, the board's (cbseacademic.nic.in), NCERT's audio books (ciet.ncert.gov.in) and the
// Delhi government's syllabus (edustud.nic.in) first. New books of Classes 10 and 11 are due for 2027–28: look at the lists again in April 2027
// (https://www.learnify.bh/blog/new-ncert-textbooks-class-1-to-12).
// What the chapters of Classes 6 to 9 are about was read in summaries, not in the books: https://www.teachoo.com/subjects/social-science/class-7,
// https://www.teachoo.com/subjects/social-science/class-8 and https://smartachievers.online/ncert-books/class-8-social-science.
//
// A class: {n, books: [{name, part, chapters: [[number, title, [what the map has]]]}], left: what is not listed, quiz: [kinds of ../explore/quiz.js], src}
// What the map has is one of
//   L("climate", 4)          the chapter of Study, or the fourth step of it
//   M("rainfall")            a lens
//   Y([en, hi], [switches])  layers of the map; mines and plants are switches, too
//   X([en, hi], part, what)  another part of Explore: app.explore[part].open(what)
// An empty list: this map, which is of India, has nothing for the chapter, and the page says so. tests/test_study_js.py checks every one of them.
const L = (id, step = 0) => ({ kind: "lesson", id, step });
const M = (id) => ({ kind: "lens", id });
const Y = (t, layers) => ({ kind: "layers", t, layers });
const X = (t, part, what) => ({ kind: "open", t, part, what });

export const SESSION = { name: "2026–27", ends: "2027-04-01" };

const DRIFT = X(["India drifts to Asia", "भारत एशिया तक खिसकता है"], "drift", 66);
const CYCLONES = X(["Cyclones year by year", "साल-दर-साल चक्रवात"], "cyclones", "");
const DROP = X(["Follow a raindrop", "बारिश की बूंद के साथ"], "rain");
const TRAINS = X(["Trains through a day", "दिन भर की ट्रेनें"], "moving");
const PRINT = X(["Map to print", "छापने का नक्शा"], "print");
const HILLS = X(["India in 3D", "3D में भारत"], "3d");
const DAMS = Y(["Dams", "बांध"], ["dams"]);
const ORES = Y(["Mines and oil fields", "खदानें और तेल क्षेत्र"], ["mine-iron", "mine-coal", "mine-bauxite", "mine-manganese", "mine-metals", "mine-oil"]);
const PLANTS = Y(["Power plants", "बिजलीघर"], ["plants"]);
const PORTS = Y(["Seaports", "बंदरगाह"], ["ports"]), AIRPORTS = Y(["Airports", "हवाई अड्डे"], ["airports"]);
const ROADS = Y(["Roads and railways", "सड़कें और रेल"], ["roads", "rail"]);
const PARKS = Y(["Protected areas", "संरक्षित क्षेत्र"], ["protected", "wildlife"]);
const PEAKS = Y(["Peaks and passes", "चोटियां और दर्रे"], ["mountains", "passes"]);

const CBSE = "https://cbseacademic.nic.in/web_material/CurriculumMain27/", DELHI = "https://edustud.nic.in/edu/Syllabus_2026_27/";
const EXPLORING = "Exploring Society: India and Beyond", UNDERSTANDING = "Understanding Society: India and Beyond";
const SOCIAL = ["Its chapters on history, civics and most of those on economics are not listed.", "इतिहास, नागरिक शास्त्र और अर्थशास्त्र के ज़्यादातर अध्याय यहां नहीं हैं।"];
const PRACTICAL = ["The book of practical work is not listed.", "प्रायोगिक कार्य की किताब यहां नहीं है।"];

export const CLASSES = [
  { n: 6, left: SOCIAL, quiz: ["states", "rivers_easy", "cities_easy", "whoami"],
    books: [{ name: EXPLORING, chapters: [
      [1, "Locating Places on the Earth", [L("location"), PRINT]],
      [2, "Oceans and Continents", [L("location", 5), DRIFT]],
      [3, "Landforms and Life", [L("physical"), M("divisions"), M("forest"), M("farmland"), M("density"), HILLS]]] }],
    src: ["https://ciet.ncert.gov.in/audio-book/168", `${DELHI}6/6_SOCIALSCIENCE_ANNUAL_SYLLABUS_2026_27_EM.pdf`, "https://smartachievers.online/ncert-books/class-6-social-science"] },
  { n: 7, left: SOCIAL, quiz: ["states", "rivers", "ports", "parks"],
    books: [{ name: EXPLORING, part: 1, chapters: [
      [1, "Geographical Diversity of India", [L("physical"), M("divisions"), PEAKS, HILLS]],
      [2, "Understanding the Weather", [M("temperature"), M("rainfall")]],
      [3, "Climates of India", [L("climate"), M("monsoon"), M("hottest"), M("coldest"), CYCLONES]]] },
    { name: EXPLORING, part: 2, chapters: [
      [1, "The Story of Indian Farming", [L("farming"), M("main_crop"), M("irrigated")]],
      [2, "India and Her Neighbours", [L("location", 4)]],
      [7, "Infrastructure: Engine of India’s Development", [ROADS, PORTS, AIRPORTS, PLANTS, TRAINS]]] }],
    src: ["https://ciet.ncert.gov.in/audio-book/150", "https://smartachievers.online/ncert-books/class-7-social-science", "https://www.extramarks.com/studymaterials/cbse/cbse-class-7-social-science-syllabus"] },
  { n: 8, left: SOCIAL, quiz: ["minerals", "cities", "people_states", "literacy_states"],
    books: [{ name: EXPLORING, part: 1, chapters: [
      [1, "Natural Resources and Their Use", [L("minerals"), L("forests"), M("groundwater"), M("forest"), ORES]]] },
    { name: EXPLORING, part: 2, chapters: [
      [1, "World Geography: Some Glimpses", []],
      [6, "Dynamics of Population", [L("people"), M("density"), M("decadal_growth"), M("age_under15"), M("age_over60"), X(["India among all countries", "सभी देशों के बीच भारत"], "world", "population")]],
      [7, "India’s Urban Landscape", [L("people", 6), M("urban"), M("night_lights")]]] }],
    src: ["https://ciet.ncert.gov.in/audio-book/134", `${DELHI}8/8_SOCIALSCIENCE_SYLLABUS_2026_27_EM.pdf`, "https://www.esaral.com/ncert-class-8-social-science-book-pdf/", "https://smartachievers.online/ncert-books/class-8-social-science"] },
  { n: 9, left: SOCIAL, quiz: ["rivers", "peaks", "parks", "higher_peaks"],
    books: [{ name: UNDERSTANDING, part: 1, chapters: [
      [2, "Shaping of the Earth’s Surface", [L("physical"), L("rivers"), M("earthquakes"), M("landslides"), DRIFT, HILLS]],
      [3, "Atmosphere and Climate", [L("climate"), M("rainfall"), M("monsoon"), M("temperature")]]] },
    { name: UNDERSTANDING, part: 2, chapters: [
      [1, "Oceans and Life", [L("location", 5), PORTS, M("cyclones"), CYCLONES]],
      [2, "Life on Earth", [L("forests"), M("forest"), PARKS, X(["Find the animals", "जानवर खोजें"], "animals")]]] }],
    src: ["https://www.learnify.bh/materials/cbse-materials/ncert-textbooks/class-9/social-science", "https://bharatnotes.com/ncert/new-ncert/class-9/understanding-society/", "https://invincibleedge.com/ncert-books/class-9/social-science-part-2/"] },
  { n: 10, quiz: ["ports", "steel", "minerals", "parks"],
    books: [{ name: "Contemporary India II", chapters: [
      [1, "Resources and Development", [L("farming", 2), M("farmland")]],
      [2, "Forest and Wildlife Resources", [L("forests"), M("forest"), PARKS]],
      [3, "Water Resources", [L("rivers", 7), DAMS, M("groundwater"), M("rainfall")]],
      [4, "Agriculture", [L("farming"), M("crop_rice"), M("crop_wheat"), M("crop_cotton"), M("crop_sugarcane"), M("crop_millets")]],
      [5, "Minerals and Energy Resources", [L("minerals"), ORES, PLANTS]],
      [6, "Manufacturing Industries", [L("minerals", 6)]],
      [7, "Lifelines of National Economy", [ROADS, PORTS, AIRPORTS, TRAINS]]] }],
    src: [`${CBSE}SecPart1/SocialScience_SecP1X_2026-27.pdf`, "https://www.successcds.net/class10/sst/cbse-class-10-social-science-syllabus.html"] },
  { n: 11, left: PRACTICAL, quiz: ["rivers", "peaks", "passes", "longer_rivers"],
    books: [{ name: "Fundamentals of Physical Geography", chapters: [
      [1, "Geography as a Discipline", []],
      [2, "The Origin and Evolution of the Earth", []],
      [3, "Interior of the Earth", [M("earthquakes")]],
      [4, "Distribution of Oceans and Continents", [DRIFT]],
      [5, "Geomorphic Processes", [M("landslides")]],
      [6, "Landforms and Their Evolution", [HILLS]],
      [7, "Composition and Structure of Atmosphere", []],
      [8, "Solar Radiation, Heat Balance and Temperature", [M("temperature")]],
      [9, "Atmospheric Circulation and Weather Systems", [L("climate", 6), CYCLONES]],
      [10, "Water in the Atmosphere", [L("climate", 4), M("rainfall")]],
      [11, "World Climate and Climate Change", [L("climate", 8), M("warming"), X(["Your city in 2050", "2050 में आपका शहर"], "future", "")]],
      [12, "Water (Oceans)", []],
      [13, "Movements of Ocean Water", []],
      [14, "Biodiversity and Conservation", [L("forests", 6), PARKS]]] },
    { name: "India: Physical Environment", chapters: [
      [1, "India: Location", [L("location"), PRINT]],
      [2, "Structure and Physiography", [L("physical"), M("divisions"), PEAKS, HILLS]],
      [3, "Drainage System", [L("rivers"), DROP]],
      [4, "Climate", [L("climate"), M("rainfall"), M("hottest"), M("coldest")]],
      [5, "Natural Vegetation", [L("forests"), M("forest"), PARKS]],
      [6, "Natural Hazards and Disasters", [M("earthquakes"), M("floods"), M("landslides"), M("cyclones")]]] }],
    src: [`${CBSE}SecPart2/Geography_SecP2_2026-27.pdf`, `${DELHI}11/11_geography_SYLLABUS_2026_27_EM.pdf`, "https://schools.aglasem.com/ncert-books-class-11-geography/"] },
  { n: 12, left: PRACTICAL, quiz: ["ports", "minerals", "people_states", "literacy_states"],
    books: [{ name: "Fundamentals of Human Geography", chapters: [
      [1, "Human Geography: Nature and Scope", []],
      [2, "The World Population: Distribution, Density and Growth", [X(["India among all countries", "सभी देशों के बीच भारत"], "world", "population")]],
      [3, "Human Development", [M("life_expectancy"), M("literacy"), M("mpi_poor"), X(["Life expectancy by country", "देशों में जीवन प्रत्याशा"], "world", "life")]],
      [4, "Primary Activities", [L("farming", 1), M("main_crop")]],
      [5, "Secondary Activities", [L("minerals", 6)]],
      [6, "Tertiary and Quaternary Activities", [M("phone"), M("internet_home")]],
      [7, "Transport and Communication", [TRAINS]],
      [8, "International Trade", [X(["Exports by country", "देशों के निर्यात"], "world", "exports")]]] },
    { name: "India: People and Economy", chapters: [
      [1, "Population: Distribution, Density, Growth and Composition", [L("people"), M("density"), M("decadal_growth"), M("sex_ratio")]],
      [2, "Human Settlements", [L("people", 6), M("urban")]],
      [3, "Land Resources and Agriculture", [L("farming"), M("farmland"), M("main_crop"), M("crop_rice"), M("crop_wheat"), M("crop_cotton")]],
      [4, "Water Resources", [M("groundwater"), M("irrigated"), DAMS]],
      [5, "Mineral and Energy Resources", [L("minerals"), ORES, PLANTS]],
      [6, "Planning and Sustainable Development in Indian Context", []],
      [7, "Transport and Communication", [ROADS, AIRPORTS, M("near_station"), TRAINS]],
      [8, "International Trade", [PORTS, AIRPORTS, M("near_port")]],
      [9, "Geographical Perspective on Selected Issues and Problems", []]] }],
    src: [`${CBSE}SecPart2/Geography_SecP2_2026-27.pdf`, `${DELHI}12/12_geography_SYLLABUS_2026_27_EM.pdf`, "https://schools.aglasem.com/ncert-books-class-12-geography"] },
];

/** The names of the quizzes used here; what they ask is in ../explore/quiz.js. */
export const QUIZZES = {
  states: ["Find the states", "राज्य खोजें"], cities: ["Find the cities", "शहर खोजें"], rivers: ["Find the rivers", "नदियां खोजें"], peaks: ["Find the peaks", "चोटियां खोजें"],
  passes: ["Find the mountain passes", "दर्रे खोजें"], parks: ["Find the national parks", "राष्ट्रीय उद्यान खोजें"], ports: ["Find the major ports", "बड़े बंदरगाह खोजें"],
  steel: ["Find the steel plants", "इस्पात कारख़ाने खोजें"], minerals: ["Find mines and oil", "खदानें और तेल खोजें"], whoami: ["Which animal am I?", "मैं कौन-सा जानवर हूं?"],
  rivers_easy: ["The great rivers, easy", "बड़ी नदियां, आसान"], cities_easy: ["The famous cities, easy", "मशहूर शहर, आसान"], higher_peaks: ["Which peak is higher?", "कौन-सी चोटी ऊंची है?"],
  longer_rivers: ["Which river is longer?", "कौन-सी नदी लंबी है?"], people_states: ["Which state has more people?", "किस राज्य में ज़्यादा लोग हैं?"],
  literacy_states: ["Where can more people read?", "कहां ज़्यादा लोग पढ़ सकते हैं?"],
};

/** The class of an address ("class9", "9") or a number, or null. */
export const classOf = (v) => CLASSES.find((c) => String(v ?? "").replace(/^class/, "") === String(c.n)) || null;
const things = (c) => c.books.flatMap((b) => b.chapters.flatMap((ch) => ch[2]));
/** The lenses of a class, each once, in the order of its chapters: what runs by itself (../explore/kiosk.js).
 *  Not the landslides: their figure is a rank, and "highest: 1" would mislead. */
export const lensesOf = (c) => [...new Set(things(c).filter((x) => x.kind === "lens" && x.id !== "landslides").map((x) => x.id))];
