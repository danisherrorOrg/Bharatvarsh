// What people type for the lists of Study (ext/study/lists.js): "national parks", "highest peak", "मध्य प्रदेश की नदियां". Rows of app/topics.js.
const open = (id, state = "") => (app) => app.explore?.study.open(state ? `${id}.${state}` : id);
const NAMES = { AP: ["Andhra Pradesh", "आंध्र प्रदेश"], AR: ["Arunachal Pradesh", "अरुणाचल प्रदेश"], AS: ["Assam", "असम"], BR: ["Bihar", "बिहार"], CG: ["Chhattisgarh", "छत्तीसगढ़"], GA: ["Goa", "गोवा"], GJ: ["Gujarat", "गुजरात"], HR: ["Haryana", "हरियाणा"],
  HP: ["Himachal Pradesh", "हिमाचल प्रदेश"], JK: ["Jammu and Kashmir", "जम्मू और कश्मीर"], JH: ["Jharkhand", "झारखंड"], KA: ["Karnataka", "कर्नाटक"], KL: ["Keralam", "केरलम"], LA: ["Ladakh", "लद्दाख"], MP: ["Madhya Pradesh", "मध्य प्रदेश"], MH: ["Maharashtra", "महाराष्ट्र"],
  MN: ["Manipur", "मणिपुर"], ML: ["Meghalaya", "मेघालय"], MZ: ["Mizoram", "मिज़ोरम"], NL: ["Nagaland", "नागालैंड"], OD: ["Odisha", "ओडिशा"], PB: ["Punjab", "पंजाब"], RJ: ["Rajasthan", "राजस्थान"], SK: ["Sikkim", "सिक्किम"], TN: ["Tamil Nadu", "तमिलनाडु"], TS: ["Telangana", "तेलंगाना"],
  TR: ["Tripura", "त्रिपुरा"], UP: ["Uttar Pradesh", "उत्तर प्रदेश"], UK: ["Uttarakhand", "उत्तराखंड"], WB: ["West Bengal", "पश्चिम बंगाल"] };
const S = Object.keys(NAMES);
export const PARK_STATES = S.filter((s) => s !== "PB");
export const RIVER_STATES = S.filter((s) => !["GA", "MN", "ML", "MZ", "NL", "TR"].includes(s));
const SUB = "Lists to remember";
export const LIST_TOPICS = [
  ["National parks by state", "राज्यों के राष्ट्रीय उद्यान", SUB, "national parks, national park, list of national parks, national parks of india, राष्ट्रीय उद्यान, राष्ट्रीय उद्यानों की सूची, नेशनल पार्क", open("list-parks")],
  ["Highest peaks of India", "भारत की सबसे ऊंची चोटियां", SUB, "highest peak, highest peaks, highest peak of india, highest mountain in india, list of peaks, सबसे ऊंची चोटी, सबसे ऊंची चोटियां, भारत की सबसे ऊंची चोटी, सर्वोच्च शिखर", open("list-peaks")],
  ["Major rivers: source, mouth and length", "बड़ी नदियां: उद्गम, मुहाना और लंबाई", SUB, "longest river, longest rivers, major rivers, rivers of india, list of rivers, river lengths, origin of rivers, सबसे लंबी नदी, भारत की नदियां, नदियों की सूची, नदियों के उद्गम", open("list-rivers")],
  ["Big dams and their rivers", "बड़े बांध और उनकी नदियां", SUB, "dams of india, list of dams, big dams, highest dam, dams and rivers, भारत के बांध, बांधों की सूची, सबसे ऊंचा बांध", open("list-dams")],
  ["Mountain passes of India", "भारत के दर्रे", SUB, "passes, mountain passes, list of passes, passes of india, दर्रे, पहाड़ी दर्रे, भारत के दर्रे", open("list-passes")],
  ["Tiger reserves of India", "भारत के बाघ अभयारण्य", SUB, "tiger reserves, list of tiger reserves, project tiger, बाघ अभयारण्य, टाइगर रिज़र्व, बाघ परियोजना", open("list-tigers")],
  ["Lists to remember", "याद रखने की सूचियां", "Study", "lists, gk, general knowledge, gk lists, important lists, static gk, सामान्य ज्ञान, सूचियां, जीके", open("lists")],
  ...PARK_STATES.map((s) => [`National parks in ${NAMES[s][0]}`, `${NAMES[s][1]} के राष्ट्रीय उद्यान`, SUB, `national parks of ${NAMES[s][0].toLowerCase()}, ${NAMES[s][0].toLowerCase()} national parks, ${NAMES[s][1]} में राष्ट्रीय उद्यान${s === "KL" ? ", national parks in kerala, national parks of kerala, kerala national parks, केरल के राष्ट्रीय उद्यान" : ""}`, open("list-parks", s)]),
  ...RIVER_STATES.map((s) => [`Rivers of ${NAMES[s][0]}`, `${NAMES[s][1]} की नदियां`, SUB, `rivers in ${NAMES[s][0].toLowerCase()}, ${NAMES[s][0].toLowerCase()} rivers, ${NAMES[s][1]} में नदियां${s === "KL" ? ", rivers of kerala, rivers in kerala, kerala rivers, केरल की नदियां" : ""}`, open("list-rivers", s)]),
];
