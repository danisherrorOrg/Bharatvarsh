// The story of "From Gondwana to the Himalaya", oldest first. age: million years ago, where the globe stops; t, text: [English, Hindi]; src: the pages
// it was checked against. The speeds are those of the model (tests/test_gondwana.py works them out again from gondwana.json).
const W = "https://en.wikipedia.org/wiki/";

export const STEPS = [
  { age: 300, t: ["India near the South Pole", "दक्षिणी ध्रुव के पास भारत"], mark: "ice",
    text: ["India was part of Gondwana, a great southern continent, side by side with Africa, Madagascar, Antarctica and Australia. It lay so far south that ice lay on it. The stones that the ice left behind are found in Odisha and Chhattisgarh. Gondwana has its name from the Gondwana region of central India.",
      "भारत गोंडवाना का हिस्सा था, दक्षिण का एक विशाल महाद्वीप, जिसमें अफ़्रीका, मेडागास्कर, अंटार्कटिका और ऑस्ट्रेलिया साथ-साथ थे। वह इतना दक्षिण में था कि उस पर बर्फ़ जमी थी। बर्फ़ के छोड़े पत्थर ओडिशा और छत्तीसगढ़ में मिलते हैं। गोंडवाना का नाम मध्य भारत के गोंडवाना क्षेत्र से आया है।"],
    src: [W + "Gondwana", "https://doi.org/10.1017/S0016756823000353"] },
  { age: 270, t: ["Forests that became coal", "जंगल जो कोयला बने"], mark: "coal",
    text: ["The ice melted, and swampy forests of Glossopteris trees grew in the valleys. Buried under mud and sand, they became coal. More than 99% of the coal known in India is from these Gondwana beds: Jharia, Raniganj, Talcher, Singareni. Leaves of the same trees are found in Africa, Australia and Antarctica, which helped to show that they were once one land.",
      "बर्फ़ पिघली और घाटियों में ग्लोसोप्टेरिस पेड़ों के दलदली जंगल उगे। कीचड़ और रेत के नीचे दबकर वे कोयला बन गए। भारत में ज्ञात 99% से ज़्यादा कोयला इन्हीं गोंडवाना परतों का है: झरिया, रानीगंज, तालचेर, सिंगरेनी। इन्हीं पेड़ों की पत्तियां अफ़्रीका, ऑस्ट्रेलिया और अंटार्कटिका में भी मिलती हैं, जिससे पता चला कि ये कभी एक ही ज़मीन थे।"],
    src: [W + "Glossopteris", "https://coal.gov.in/sites/default/files/2026-03/coaldirchap1-180326.pdf"] },
  { age: 150, t: ["Gondwana begins to break", "गोंडवाना टूटने लगता है"],
    text: ["About 17 crore years ago a crack opened between Africa on one side and Madagascar, India, Antarctica and Australia on the other, and sea water came in. India was now part of the eastern half.",
      "एक ओर अफ़्रीका और दूसरी ओर मेडागास्कर, भारत, अंटार्कटिका और ऑस्ट्रेलिया के बीच दरार खुली और उसमें समुद्र भर आया। भारत अब पूर्वी आधे हिस्से में था।"],
    src: [W + "Gondwana", W + "Madagascar"] },
  { age: 120, t: ["Away from Antarctica", "अंटार्कटिका से अलग"],
    text: ["About 13 crore years ago India, with Madagascar, came loose from Antarctica and Australia. The Indian Ocean began to open behind it.",
      "लगभग 13 करोड़ साल पहले भारत, मेडागास्कर के साथ, अंटार्कटिका और ऑस्ट्रेलिया से अलग हुआ। उसके पीछे हिंद महासागर खुलने लगा।"],
    src: [W + "Gondwana", W + "Kerguelen_Plateau"] },
  { age: 80, t: ["Madagascar stays behind", "मेडागास्कर पीछे छूटा"],
    text: ["About 9 crore years ago India left Madagascar too. It was now an island continent, alone in the ocean, and soon began to race north.",
      "लगभग 9 करोड़ साल पहले भारत मेडागास्कर से भी अलग हो गया। अब वह समुद्र के बीच अकेला द्वीप महाद्वीप था, और जल्दी ही तेज़ी से उत्तर की ओर बढ़ने लगा।"],
    src: [W + "Madagascar", W + "Geology_of_the_Himalaya"] },
  { age: 66, t: ["Lava builds the Deccan", "लावा से बना दक्कन"], mark: "lava",
    text: ["Lava poured out of long cracks, flow upon flow, and may have covered 15 lakh km², about half of today's India. These are the Deccan Traps: the flat-topped hills of Maharashtra and its black soil are made of them. The dinosaurs died out at about the same time.",
      "लंबी दरारों से परत पर परत लावा निकला और शायद 15 लाख किमी² में फैल गया, यानी आज के भारत के लगभग आधे हिस्से जितना। यही दक्कन ट्रैप है: महाराष्ट्र की चपटी चोटियों वाली पहाड़ियां और काली मिट्टी इसी से बनी हैं। लगभग उसी समय डायनासोर भी ख़त्म हुए।"],
    src: [W + "Deccan_Traps"] },
  { age: 50, t: ["India meets Asia", "भारत एशिया से मिला"], mark: "hills",
    text: ["In this model India went north by about 14 cm a year for 2 crore years, among the fastest that any continent is known to have moved. About 5 crore years ago its front edge ran into Asia. The sea between them, the Tethys, closed. Scientists still argue about the date: some say 6 crore years ago, some 3.5 crore.",
      "इस मॉडल में भारत 2 करोड़ साल तक हर साल लगभग 14 सेमी उत्तर की ओर बढ़ा, जो किसी महाद्वीप की सबसे तेज़ ज्ञात चालों में है। लगभग 5 करोड़ साल पहले उसका अगला किनारा एशिया से टकराया। बीच का समुद्र, टेथिस, बंद हो गया। समय पर वैज्ञानिक अब भी एकमत नहीं: कोई 6 करोड़ साल पहले कहता है, कोई 3.5 करोड़।"],
    src: [W + "Indian_plate", W + "Himalayas"] },
  { age: 20, t: ["The Himalaya rises", "हिमालय उठता है"], mark: "hills",
    text: ["India did not stop. Its northern edge was pressed together, pushed under Asia and folded up into mountains. The top of Everest is limestone from the floor of an old sea, with pieces of sea animals in it.",
      "भारत रुका नहीं। उसका उत्तरी किनारा दबता गया, एशिया के नीचे धंसा और मोड़ खाकर पहाड़ बन गया। एवरेस्ट की चोटी एक पुराने समुद्र के तल का चूना पत्थर है, जिसमें समुद्री जीवों के टुकड़े हैं।"],
    src: [W + "Geology_of_the_Himalaya", "https://www.montana.edu/everest/facts/summit-limestone.html"] },
  { age: 0, t: ["Today, and still moving", "आज, और अब भी गतिमान"], mark: "hills", last: true,
    text: ["India still moves north-east by about 5 cm a year, and the Himalaya still rises by about 5 mm a year. The push builds up in the rocks and lets go in earthquakes: the one of 1950 in Assam and Tibet had magnitude 8.6.",
      "भारत अब भी हर साल लगभग 5 सेमी उत्तर-पूर्व की ओर बढ़ता है, और हिमालय हर साल लगभग 5 मिमी उठता है। यह दबाव चट्टानों में जमा होता है और भूकंप बनकर निकलता है: असम और तिब्बत के 1950 के भूकंप की तीव्रता 8.6 थी।"],
    src: [W + "Indian_plate", W + "Himalayas", "https://earthquake.usgs.gov/earthquakes/eventpage/official19500815140934_30/executive"] },
];

export const NAMES = { africa: ["Africa", "अफ़्रीका"], antarctica: ["Antarctica", "अंटार्कटिका"], australia: ["Australia", "ऑस्ट्रेलिया"], madagascar: ["Madagascar", "मेडागास्कर"],
  south_america: ["South America", "दक्षिण अमेरिका"], asia: ["Asia", "एशिया"], north_america: ["North America", "उत्तर अमेरिका"] };

/** "30 crore years ago" and, for readers from elsewhere, "300 million". */
export function ageText(age) {
  const n = Math.round(age), crore = String(Math.round(n) / 10);
  return n ? [`${crore} crore years ago (${n} million)`, `${crore} करोड़ साल पहले`] : ["Today", "आज"];
}
/** "Middle of India: 59° south". */
export function latText(lat) {
  const n = Math.round(Math.abs(lat));
  return n ? [`Middle of India: ${n}° ${lat < 0 ? "south" : "north"}`, `भारत का मध्य: ${n}° ${lat < 0 ? "दक्षिण" : "उत्तर"}`] : ["Middle of India: on the equator", "भारत का मध्य: भूमध्य रेखा पर"];
}
