// Who built it, and when: thirty monuments for the questions of chapters/history.js. Each is from the English Wikipedia article named in the
// last column (read 2026-12-23 to 2027-01-02). [monument, builder, when, article]
const p = (en, hi) => [en, hi];
const ca = (y) => p(`about ${y}`, `लगभग ${y}`), y = (n) => p(`${n}`, `${n}`);
const SHAH = p("Shah Jahan", "शाहजहां"), AKBAR = p("Akbar", "अकबर"), JAI = p("Sawai Jai Singh II", "सवाई जय सिंह द्वितीय");
export const MONUMENTS = [
  [p("the Taj Mahal", "ताजमहल"), SHAH, p("begun in 1631", "1631 में शुरू"), "Taj_Mahal"],
  [p("the Sun Temple of Konark", "कोणार्क का सूर्य मंदिर"), p("Narasingha Deva I of the Eastern Gangas", "पूर्वी गंग वंश के नरसिंह देव प्रथम"), ca(1250), "Konark_Sun_Temple"],
  [p("the Brihadisvara Temple of Thanjavur", "तंजावुर का बृहदीश्वर मंदिर"), p("Rajaraja Chola I", "राजराज चोल प्रथम"), p("finished in 1010", "1010 में पूरा"), "Brihadisvara_Temple,_Thanjavur"],
  [p("the temple of Gangaikonda Cholapuram", "गंगैकोंड चोलपुरम का मंदिर"), p("Rajendra Chola I", "राजेंद्र चोल प्रथम"), p("finished in 1035", "1035 में पूरा"), "Brihadisvara_Temple,_Gangaikonda_Cholapuram"],
  [p("the Gol Gumbaz of Bijapur", "बीजापुर का गोल गुंबद"), p("Mohammed Adil Shah", "मोहम्मद आदिल शाह"), p("work stopped in 1656", "1656 में काम रुका"), "Gol_Gumbaz"],
  [p("the Charminar of Hyderabad", "हैदराबाद की चारमीनार"), p("Muhammad Quli Qutb Shah", "मुहम्मद क़ुली क़ुतुब शाह"), y(1591), "Charminar"],
  [p("the Red Fort of Delhi", "दिल्ली का लाल क़िला"), SHAH, p("begun in 1639", "1639 में शुरू"), "Red_Fort"],
  [p("Fatehpur Sikri", "फ़तेहपुर सीकरी"), AKBAR, p("founded in 1571", "1571 में स्थापित"), "Fatehpur_Sikri"],
  [p("Humayun's Tomb", "हुमायूं का मक़बरा"), p("Bega Begum, his widow", "उनकी विधवा बेगा बेगम"), p("ordered in 1558", "1558 में आदेश"), "Humayun%27s_Tomb"],
  [p("the Hawa Mahal of Jaipur", "जयपुर का हवा महल"), p("Sawai Pratap Singh", "सवाई प्रताप सिंह"), y(1799), "Hawa_Mahal"],
  [p("the Jantar Mantar of Jaipur", "जयपुर का जंतर मंतर"), JAI, p("finished in 1734", "1734 में पूरा"), "Jantar_Mantar,_Jaipur"],
  [p("the Kailasa temple of Ellora", "एलोरा का कैलाश मंदिर"), p("Krishna I of the Rashtrakutas", "राष्ट्रकूट राजा कृष्ण प्रथम"), p("after 756", "756 के बाद"), "Kailasa_Temple,_Ellora"],
  [p("the Shore Temple of Mahabalipuram", "महाबलिपुरम का तट मंदिर"), p("Narasimhavarman II of the Pallavas", "पल्लव राजा नरसिंहवर्मन द्वितीय"), ca(725), "Shore_Temple"],
  [p("the Bibi Ka Maqbara of Aurangabad", "औरंगाबाद का बीबी का मक़बरा"), p("Azam Shah, son of Aurangzeb", "औरंगज़ेब के बेटे आज़म शाह"), y(1660), "Bibi_Ka_Maqbara"],
  [p("Kumbhalgarh", "कुंभलगढ़"), p("Rana Kumbha of Mewar", "मेवाड़ के राणा कुंभा"), p("in the 15th century", "15वीं सदी में"), "Kumbhalgarh"],
  [p("Mehrangarh of Jodhpur", "जोधपुर का मेहरानगढ़"), p("Rao Jodha", "राव जोधा"), p("begun in 1459", "1459 में शुरू"), "Mehrangarh"],
  [p("the Dakshineswar Kali Temple", "दक्षिणेश्वर काली मंदिर"), p("Rani Rashmoni", "रानी रासमणि"), y(1855), "Dakshineswar_Kali_Temple"],
  [p("Tughlaqabad", "तुग़लक़ाबाद"), p("Ghiyath al-Din Tughluq", "ग़यासुद्दीन तुग़लक़"), y(1321), "Tughlaqabad_Fort"],
  [p("the Alai Darwaza at the Qutb Minar", "क़ुतुब मीनार का अलाई दरवाज़ा"), p("Alauddin Khalji", "अलाउद्दीन ख़िलजी"), y(1311), "Alai_Darwaza"],
  [p("the Adhai Din Ka Jhonpra of Ajmer", "अजमेर का अढ़ाई दिन का झोंपड़ा"), p("Qutb al-Din Aibak", "क़ुतुबुद्दीन ऐबक"), p("begun in 1192", "1192 में शुरू"), "Adhai_Din_Ka_Jhonpra"],
  [p("the stone citadel of Golconda", "गोलकुंडा का पत्थर का क़िला"), p("Quli Qutb Shah, the first sultan", "पहले सुल्तान क़ुली क़ुतुब शाह"), p("begun in 1518", "1518 में शुरू"), "Golconda"],
  [p("Nishat Bagh in Srinagar", "श्रीनगर का निशात बाग़"), p("Asif Khan", "आसिफ़ ख़ान"), y(1633), "Nishat_Bagh"],
  [p("the tomb of I'timad-ud-Daula in Agra", "आगरा में एतमादुद्दौला का मक़बरा"), p("Nur Jahan, his daughter", "उनकी बेटी नूरजहां"), p("begun in 1622", "1622 में शुरू"), "Tomb_of_I%27tim%C4%81d-ud-Daulah"],
  [p("the Bara Imambara of Lucknow", "लखनऊ का बड़ा इमामबाड़ा"), p("Asaf-ud-Daula", "आसफ़ुद्दौला"), y(1784), "Bara_Imambara"],
  [p("the Chennakeshava Temple of Belur", "बेलूर का चेन्नकेशव मंदिर"), p("Vishnuvardhana of the Hoysalas", "होयसल राजा विष्णुवर्धन"), p("begun in 1117", "1117 में शुरू"), "Chennakeshava_Temple,_Belur"],
  [p("the Martand Sun Temple of Kashmir", "कश्मीर का मार्तंड सूर्य मंदिर"), p("Lalitaditya Muktapida", "ललितादित्य मुक्तापीड"), p("in the 8th century", "8वीं सदी में"), "Martand_Sun_Temple"],
  [p("the Airavatesvara Temple of Darasuram", "दारासुरम का ऐरावतेश्वर मंदिर"), p("Rajaraja Chola II", "राजराज चोल द्वितीय"), p("in the 12th century", "12वीं सदी में"), "Airavatesvara_Temple"],
  [p("Jaswant Thada of Jodhpur", "जोधपुर का जसवंत थड़ा"), p("Maharaja Sardar Singh", "महाराजा सरदार सिंह"), y(1899), "Jaswant_Thada"],
  [p("the university of Vikramashila", "विक्रमशिला विश्वविद्यालय"), p("Dharmapala of the Palas", "पाल राजा धर्मपाल"), p("about 1,200 years ago", "लगभग 1,200 साल पहले"), "Vikramashila"],
  [p("the university of Nalanda", "नालंदा विश्वविद्यालय"), p("Kumaragupta I of the Guptas", "गुप्त राजा कुमारगुप्त प्रथम"), ca(427), "Nalanda_mahavihara"],
  [p("the fort of Allahabad", "इलाहाबाद का क़िला"), AKBAR, y(1583), "Allahabad_Fort"],
  [p("Lalbagh garden in Bengaluru", "बेंगलुरु का लालबाग़"), p("Hyder Ali", "हैदर अली"), p("begun in 1760", "1760 में शुरू"), "Lal_Bagh"],
];
export const SOURCES = MONUMENTS.map((m) => `https://en.wikipedia.org/wiki/${m[3]}`);

/** A question on the builder of each, with three other builders of the list as the wrong answers: the same ones each time, so that a
 *  question missed today is the same question tomorrow. */
export function builderQuestions() {
  const all = [...new Map(MONUMENTS.map((m) => [m[1][0], m[1]])).values()];
  return MONUMENTS.map(([what, who, when], i) => {
    const others = all.filter((b) => b !== who), wrong = [3, 11, 19].map((d) => others[(i * 5 + d) % others.length]);
    return { q: p(`Who had ${what[0]} built?`, `${what[1]}: इसे किसने बनवाया?`), a: [who, ...wrong], why: p(`${who[0]}: ${when[0]}.`, `${who[1]}: ${when[1]}।`) };
  });
}
