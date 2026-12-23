// Guided stories: a few steps each, every step a view of the map (a place, a lens, layers) and a few lines about it. The
// statistics in the text are worked out from the map's own data when the step opens, so they cannot drift from what the map
// shows; a height is written out, and tests/test_explore_js.py checks it against the map's.
// A step: {t, text: [English, Hindi] or (h) => [English, Hindi], and what the map does:
//   (a trip also has `when`: the best months, shown on its first step)
//   site: [layer, id], at: [x, y, css px per km] | home: true | state: "TN", lens, lens2, layers: [switches], circuit}
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { lang, pick, placeName } from "../../i18n/index.js";
import { closeButton, frameBox, frameIndia } from "./touch.js";

const p = (en, hi) => [en, hi];
export const STORIES = [
  {
    id: "ganga", icon: "r-hydro", t: p("Follow the Ganga", "गंगा के साथ-साथ"), about: p("From the mountains to the sea, in six stops.", "पहाड़ों से समुद्र तक, छह पड़ाव।"),
    steps: [
      { t: p("Gangotri", "गंगोत्री"), site: ["heritage", "Q818612"], at: [1515, 836, 4.5], layers: ["heritage", "waters", "mountains"],
        text: p("The Bhagirathi, one of the two rivers that make the Ganga, comes down from the ice above Gangotri. The temple here is one of the four of the Chota Char Dham.",
          "गंगा को बनाने वाली दो नदियों में से एक, भागीरथी, गंगोत्री के ऊपर की बर्फ़ से उतरती है। यहां का मंदिर छोटा चार धाम के चार मंदिरों में से एक है।") },
      { t: p("Devprayag", "देवप्रयाग"), site: ["heritage", "Q27832"], at: [1482, 928, 5], layers: ["heritage", "waters"],
        text: p("The Bhagirathi meets the Alaknanda at Devprayag. From here on the river is called the Ganga.", "देवप्रयाग में भागीरथी और अलकनंदा मिलती हैं। यहीं से नदी का नाम गंगा होता है।") },
      { t: p("Haridwar", "हरिद्वार"), site: ["heritage", "Q273030"], at: [1439, 947, 4], layers: ["heritage", "waters"],
        text: p("At Haridwar the Ganga leaves the mountains for the plain. Look at the hexes change from forest and hills to fields.", "हरिद्वार में गंगा पहाड़ छोड़कर मैदान में आती है। देखिए, षट्भुज जंगल और पहाड़ियों से खेतों में कैसे बदलते हैं।") },
      { t: p("Triveni Sangam", "त्रिवेणी संगम"), site: ["heritage", "Q2654257"], at: [1799, 1455, 3.5], layers: ["heritage", "waters"],
        text: p("The Yamuna, which has come past Delhi, Mathura and Agra, joins the Ganga at Prayagraj.", "दिल्ली, मथुरा और आगरा से होकर आई यमुना प्रयागराज में गंगा से मिलती है।") },
      { t: p("The crowded plain", "घनी आबादी वाला मैदान"), at: [1950, 1430, 0.6], lens: "density", layers: ["waters"],
        text: (h) => p(`People live close together along the river: Bihar has about ${int(h.density("BR"))} people per km², Rajasthan about ${int(h.density("RJ"))}.`,
          `नदी के किनारे घनी आबादी है: बिहार में प्रति वर्ग किमी लगभग ${int(h.density("BR"))} लोग हैं, राजस्थान में लगभग ${int(h.density("RJ"))}।`) },
      { t: p("Gangasagar", "गंगासागर"), site: ["heritage", "Q60626335"], at: [2433, 1867, 3], layers: ["heritage", "waters"],
        text: p("The Hooghly, the Ganga's western arm, reaches the Bay of Bengal at Sagar Island. The dark green hexes to the east are the mangroves of the Sundarbans.",
          "गंगा की पश्चिमी शाखा हुगली सागर द्वीप पर बंगाल की खाड़ी में मिलती है। पूर्व के गहरे हरे षट्भुज सुंदरबन के मैंग्रोव हैं।") },
    ],
  },
  {
    id: "triangle", icon: "w-landmark", t: p("A trip: the Golden Triangle", "एक यात्रा: स्वर्णिम त्रिकोण"), about: p("Delhi, Agra and Jaipur, in five stops.", "दिल्ली, आगरा और जयपुर, पांच पड़ाव।"),
    // October to March for Delhi: https://delhitourism.gov.in/delhitourism/aboutus/best_time_to_visit.jsp ; for the triangle:
    // https://www.tourism-of-india.com/best-time-to-visit-india-golden-triangle.html ; Fridays: https://en.wikipedia.org/wiki/Taj_Mahal
    when: p("October to March, when the weather is pleasant. The Taj Mahal is closed on Fridays.", "अक्टूबर से मार्च, जब मौसम सुहावना होता है। ताजमहल शुक्रवार को बंद रहता है।"),
    steps: [
      { t: p("Red Fort, Delhi", "लाल क़िला, दिल्ली"), site: ["heritage", "Q45957"], at: [1345, 1089, 6], layers: ["heritage", "wonders"],
        text: p("Start in Old Delhi. Shah Jahan built the Red Fort as his palace; each year on 15 August the prime minister raises the flag here.", "शुरुआत पुरानी दिल्ली से। शाहजहां ने लाल क़िला अपने महल के रूप में बनवाया; हर साल 15 अगस्त को प्रधानमंत्री यहां झंडा फहराते हैं।") },
      { t: p("Taj Mahal, Agra", "ताजमहल, आगरा"), site: ["heritage", "Q9141"], at: [1420, 1256, 5], layers: ["heritage", "wonders", "waters"],
        text: p("About 180 km to the south, in a straight line. Shah Jahan built the Taj on the bank of the Yamuna as the tomb of his wife, Mumtaz Mahal.", "सीधी रेखा में लगभग 180 किमी दक्षिण। शाहजहां ने यमुना के तट पर ताज अपनी पत्नी मुमताज़ महल के मक़बरे के रूप में बनवाया।") },
      { t: p("Fatehpur Sikri", "फ़तेहपुर सीकरी"), site: ["heritage", "Q179046"], at: [1382, 1264, 5], layers: ["heritage", "wonders"],
        text: p("On the way to Jaipur: the city Akbar built as his capital, and left after only some years. Its red sandstone palaces still stand.", "जयपुर के रास्ते में: वह नगर जिसे अकबर ने राजधानी बनाया और कुछ ही साल में छोड़ दिया। लाल पत्थर के महल आज भी खड़े हैं।") },
      { t: p("Amber Fort, Jaipur", "आमेर क़िला, जयपुर"), site: ["heritage", "Q456817"], at: [1203, 1271, 6], layers: ["heritage", "mountains"],
        text: p("The palace-fort of the Kachwaha Rajputs, on a hill of the Aravalli just north of Jaipur.", "कछवाहा राजपूतों का महल-क़िला, जयपुर के ठीक उत्तर में अरावली की एक पहाड़ी पर।") },
      { t: p("Hawa Mahal, Jaipur", "हवा महल, जयपुर"), site: ["heritage", "Q836531"], at: [1200, 1277, 7], layers: ["heritage", "roads", "stations"],
        text: p("The palace of winds, with its wall of small windows on the old city's street. Delhi is about 230 km away in a straight line, and the triangle is closed. A card's “Near this place” lists what else is close by.", "पुराने शहर की सड़क पर छोटी खिड़कियों की दीवार वाला हवाओं का महल। सीधी रेखा में दिल्ली लगभग 230 किमी दूर है, और त्रिकोण पूरा हुआ। किसी कार्ड का “इस जगह के पास” आसपास की और जगहें बताता है।") },
    ],
  },
  {
    id: "buddha", icon: "l-faith", t: p("A trip: in the Buddha's footsteps", "एक यात्रा: बुद्ध के पदचिह्नों पर"), about: p("Five places, from Bodh Gaya to Sanchi.", "बोधगया से सांची तक, पांच जगहें।"),
    // The cool, dry season of the north (it names Varanasi): https://roughguides.com/india/when-to-go ; Gaya reaches 43 to 45 °C
    // from April to June: https://www.incredibleindia.gov.in/en/bihar/gaya
    when: p("November to March, the cool and dry season. From April to June the plain is very hot.", "नवंबर से मार्च, ठंडा और सूखा मौसम। अप्रैल से जून तक मैदान बहुत गर्म रहता है।"),
    steps: [
      { t: p("Bodh Gaya", "बोधगया"), site: ["heritage", "Q4513"], at: [2111, 1535, 5], layers: ["heritage", "wonders"],
        text: p("The Mahabodhi Temple stands where Siddhartha Gautama is held to have become the Buddha, under a fig tree.", "महाबोधि मंदिर वहां है जहां माना जाता है कि पीपल के नीचे सिद्धार्थ गौतम बुद्ध बने।") },
      { t: p("Sarnath", "सारनाथ"), site: ["heritage", "Q1985137"], at: [1913, 1461, 5], layers: ["heritage", "waters"],
        text: p("Near Varanasi. The Dhamek Stupa marks the deer park where he is said to have taught for the first time.", "वाराणसी के पास। धमेक स्तूप उस मृगदाव की निशानी है जहां कहा जाता है कि उन्होंने पहला उपदेश दिया।") },
      { t: p("Nalanda", "नालंदा"), site: ["heritage", "Q216243"], at: [2155, 1485, 5], layers: ["heritage", "wonders"],
        text: p("The great monastery and place of learning of Magadha, which drew scholars from as far as China.", "मगध का महान विहार और विद्या का केंद्र, जहां चीन तक से विद्वान आते थे।") },
      { t: p("Kushinagar", "कुशीनगर"), site: ["heritage", "Q24908179"], at: [1997, 1308, 5], layers: ["heritage"],
        text: p("Where the Buddha is held to have died. The Parinirvana Stupa stands on the place.", "माना जाता है कि बुद्ध का निधन यहीं हुआ। उस जगह परिनिर्वाण स्तूप है।") },
      { t: p("Sanchi", "सांची"), site: ["heritage", "Q181123"], at: [1380, 1668, 5], layers: ["heritage", "wonders"],
        text: p("Far to the south-west. The Buddha never came here, but the emperor Ashoka began its great stupa, one of the oldest stone buildings of India.", "दूर दक्षिण-पश्चिम में। बुद्ध यहां कभी नहीं आए, पर सम्राट अशोक ने इसका महान स्तूप शुरू कराया, जो भारत की सबसे पुरानी पत्थर की इमारतों में से है।") },
    ],
  },
  {
    id: "konkan", icon: "t-port", t: p("A trip: down the Konkan coast", "एक यात्रा: कोंकण तट के साथ"), about: p("From Mumbai to Goa, forts and a beach.", "मुंबई से गोवा तक, क़िले और एक समुद्र तट।"),
    // Goa's season, and the resorts that close in July: https://roughguides.com/india/when-to-go
    when: p("November to March, Goa's season. In the monsoon, about July, most of its beach resorts close.", "नवंबर से मार्च, गोवा का मौसम। मानसून में, जुलाई के आसपास, उसके ज़्यादातर बीच रिसॉर्ट बंद रहते हैं।"),
    steps: [
      { t: p("Gateway of India, Mumbai", "गेटवे ऑफ़ इंडिया, मुंबई"), site: ["heritage", "Q864862"], at: [856, 2160, 7], layers: ["heritage", "wonders"],
        text: p("The arch on Mumbai's harbour. Boats to the Elephanta Caves leave from here.", "मुंबई के बंदरगाह का द्वार। एलिफ़ेंटा गुफाओं की नावें यहीं से चलती हैं।") },
      { t: p("Elephanta Caves", "एलिफ़ेंटा गुफाएं"), site: ["heritage", "Q649384"], at: [866, 2155, 8], layers: ["heritage", "wonders"],
        text: p("Temples of Shiva cut into the rock of an island in the harbour.", "बंदरगाह के एक द्वीप की चट्टान में काटे गए शिव के मंदिर।") },
      { t: p("Raigad Fort", "रायगढ़ क़िला"), site: ["heritage", "Q3626515"], at: [916, 2240, 5], layers: ["heritage", "mountains"],
        text: p("Shivaji was crowned here in 1674 and made this hill in the Western Ghats his capital.", "1674 में शिवाजी का राज्याभिषेक यहीं हुआ और पश्चिमी घाट की इस पहाड़ी को उन्होंने राजधानी बनाया।") },
      { t: p("Fort Aguada, Goa", "अगुआड़ा क़िला, गोवा"), site: ["heritage", "Q4991900"], at: [935, 2549, 7], layers: ["heritage"],
        text: p("A Portuguese fort of the 17th century, above the mouth of the Mandovi. The beaches of Calangute and Baga are just to the north: search for them by name.", "मांडवी के मुहाने के ऊपर 17वीं सदी का पुर्तगाली क़िला। कलंगुट और बागा के समुद्र तट ठीक उत्तर में हैं: उन्हें नाम से खोजें।") },
      { t: p("Old Goa", "पुराना गोवा"), site: ["heritage", "Q391123"], at: [950, 2548, 7], layers: ["heritage", "wonders"],
        text: p("The Basilica of Bom Jesus holds the body of the saint Francis Xavier.", "बॉम जीज़स बेसिलिका में संत फ़्रांसिस ज़ेवियर का शरीर रखा है।") },
    ],
  },
  {
    id: "monsoon", icon: "l-rain", t: p("Chase the monsoon", "मानसून के पीछे"), about: p("Where the rain falls, and when.", "बारिश कहां होती है, और कब।"),
    steps: [
      { t: p("Wet and dry India", "गीला और सूखा भारत"), home: true, lens: "rainfall", layers: [],
        text: (h) => p(`Blue is wet, brown is dry. Meghalaya gets about ${int(h.mean("rainfall", "ML"))} mm of rain in an average year, Rajasthan about ${int(h.mean("rainfall", "RJ"))} mm.`,
          `नीला गीला है, भूरा सूखा। औसत साल में मेघालय में लगभग ${int(h.mean("rainfall", "ML"))} मिमी बारिश होती है, राजस्थान में लगभग ${int(h.mean("rainfall", "RJ"))} मिमी।`) },
      { t: p("The wall in the west", "पश्चिम की दीवार"), at: [1010, 2550, 0.55], lens: "rainfall", layers: ["mountains"],
        text: p("The winds of the monsoon come off the Arabian Sea and climb the Western Ghats. The coast and the crest are soaked; the Deccan just behind them stays dry.",
          "मानसूनी हवाएं अरब सागर से आकर पश्चिमी घाट पर चढ़ती हैं। तट और चोटियां भीग जाती हैं; ठीक पीछे का दक्कन सूखा रह जाता है।") },
      { t: p("Four months of rain", "बारिश के चार महीने"), home: true, lens: "monsoon", layers: [],
        text: (h) => p(`This lens shows how much of the year's rain falls from June to September: about ${h.pct(h.mean("monsoon", "GJ"))} in Gujarat.`,
          `यह लेंस दिखाता है कि साल की कितनी बारिश जून से सितंबर के बीच होती है: गुजरात में लगभग ${h.pct(h.mean("monsoon", "GJ"))}।`) },
      { t: p("Tamil Nadu waits", "तमिलनाडु का इंतज़ार"), at: [1450, 3000, 0.6], lens: "monsoon", layers: [],
        text: (h) => p(`Tamil Nadu gets only about ${h.pct(h.mean("monsoon", "TN"))} of its rain in those months. Most of it comes later, with the north-east monsoon of October to December.`,
          `तमिलनाडु में इन महीनों में केवल लगभग ${h.pct(h.mean("monsoon", "TN"))} बारिश होती है। ज़्यादातर बाद में, अक्टूबर से दिसंबर के उत्तर-पूर्वी मानसून में आती है।`) },
    ],
  },
  {
    id: "peaks", icon: "hills", t: p("The roof of India", "भारत की छत"), about: p("Peaks and a pass, from K2 to Anamudi.", "K2 से अनामुडी तक, चोटियां और एक दर्रा।"),
    steps: [
      { t: p("K2", "K2"), site: ["peaks", "Q43512"], at: [1300, 297, 3.6], layers: ["mountains"],
        text: p("The highest peak within India's official boundary is K2 in the Karakoram, 8,611 m. Open its card and choose “See it in 3D”.", "भारत की आधिकारिक सीमा के भीतर सबसे ऊंची चोटी काराकोरम की K2 है, 8,611 मी। उसका कार्ड खोलकर “3D में देखें” चुनें।") },
      { t: p("Khardung La", "खारदुंग ला"), site: ["peaks", "Q866388"], at: [1397, 473, 3.6], layers: ["mountains", "roads"],
        text: p("A pass is where a road can get through. Khardung La, 5,359 m, joins Leh to the Nubra valley.", "दर्रा वह जगह है जहां से सड़क निकल सकती है। 5,359 मी ऊंचा खारदुंग ला लेह को नुब्रा घाटी से जोड़ता है।") },
      { t: p("Nanda Devi", "नंदा देवी"), site: ["peaks", "Q213262"], at: [1614, 905, 3.6], layers: ["mountains"],
        text: p("Nanda Devi, 7,816 m, stands in Uttarakhand inside a ring of other peaks.", "7,816 मी ऊंची नंदा देवी उत्तराखंड में दूसरी चोटियों के घेरे के बीच खड़ी है।") },
      { t: p("Kanchenjunga", "कंचनजंगा"), site: ["peaks", "Q82019"], at: [2415, 1191, 3.6], layers: ["mountains"],
        text: p("Far to the east, on Sikkim's border with Nepal, is Kanchenjunga, 8,586 m: the third-highest mountain in the world.", "दूर पूर्व में, नेपाल से लगी सिक्किम की सीमा पर कंचनजंगा है, 8,586 मी: दुनिया का तीसरा सबसे ऊंचा पर्वत।") },
      { t: p("Anamudi", "अनामुडी"), site: ["peaks", "Q485550"], at: [1268, 3155, 3.6], layers: ["mountains", "protected"],
        text: p("The south has heights too. Anamudi in Keralam, 2,695 m, is the highest point of the Western Ghats.", "दक्षिण में भी ऊंचाइयां हैं। केरलम की अनामुडी, 2,695 मी, पश्चिमी घाट की सबसे ऊंची चोटी है।") },
    ],
  },
  {
    id: "jyotirlingas", icon: "l-faith", t: p("The twelve Jyotirlingas", "बारह ज्योतिर्लिंग"), about: p("One pilgrimage across the whole country.", "पूरे देश में फैली एक तीर्थयात्रा।"),
    // https://en.wikipedia.org/wiki/Kedarnath_Temple
    when: p("Kedarnath sets the date: it is open only from about April to November.", "तारीख़ केदारनाथ तय करता है: वह लगभग अप्रैल से नवंबर तक ही खुला रहता है।"),
    steps: [
      { t: p("Twelve shrines", "बारह मंदिर"), circuit: "jyotirlinga", layers: ["heritage", "waters"],
        text: p("Twelve temples of Shiva, spread from the Himalaya to the southern tip. Only they are shown now, each with a gold ring.", "शिव के बारह मंदिर, हिमालय से दक्षिणी छोर तक फैले हुए। अभी केवल वही दिखाए गए हैं, हर एक सुनहरे घेरे के साथ।") },
      { t: p("Somnath", "सोमनाथ"), site: ["heritage", "Q1143887"], at: [618, 1924, 3.5], layers: ["heritage"],
        text: p("Somnath stands on the shore of the Arabian Sea in Gujarat. It is traditionally counted as the first of the twelve.", "सोमनाथ गुजरात में अरब सागर के तट पर है। परंपरा में इसे बारह में पहला गिना जाता है।") },
      { t: p("Nageshvara", "नागेश्वर"), site: ["heritage", "Q1089275"], at: [496, 1752, 3.5], layers: ["heritage"],
        text: p("Nageshvara is near Dwarka in Gujarat. Aundha Nagnath in Maharashtra is also held to be this shrine; the map follows the list on Wikipedia.", "नागेश्वर गुजरात में द्वारका के पास है। महाराष्ट्र के औंढा नागनाथ को भी यही ज्योतिर्लिंग माना जाता है; नक्शा विकिपीडिया की सूची के अनुसार है।") },
      { t: p("Mahakaleshwar", "महाकालेश्वर"), site: ["heritage", "Q2721992"], at: [1179, 1696, 4], layers: ["heritage"],
        text: p("Mahakaleshwar is in Ujjain, Madhya Pradesh, one of the seven sacred cities.", "महाकालेश्वर मध्य प्रदेश के उज्जैन में है, जो सात पवित्र नगरियों में से एक है।") },
      { t: p("Omkareshwar", "ओंकारेश्वर"), site: ["heritage", "Q1093334"], at: [1214, 1802, 4], layers: ["heritage", "waters"],
        text: p("Omkareshwar stands on an island in the Narmada, south of Indore.", "ओंकारेश्वर इंदौर के दक्षिण में नर्मदा के एक द्वीप पर है।") },
      { t: p("Kedarnath", "केदारनाथ"), site: ["heritage", "Q866014"], at: [1528, 864, 4], layers: ["heritage", "mountains"],
        text: p("Kedarnath is the highest and the farthest north. Snow closes it for the winter.", "केदारनाथ सबसे ऊंचाई पर और सबसे उत्तर में है। सर्दियों में बर्फ़ के कारण यह बंद रहता है।") },
      { t: p("Kashi Vishwanath", "काशी विश्वनाथ"), site: ["heritage", "Q3675"], at: [1911, 1469, 4], layers: ["heritage", "waters"],
        text: p("Kashi Vishwanath is in Varanasi, on the bank of the Ganga.", "काशी विश्वनाथ वाराणसी में गंगा के तट पर है।") },
      { t: p("Vaidyanath", "वैद्यनाथ"), site: ["heritage", "Q1089897"], at: [2283, 1554, 3.5], layers: ["heritage"],
        text: p("Vaidyanath is at Deoghar in Jharkhand, the farthest east. The Vaijnath temple at Parli in Maharashtra is also held to be this shrine.", "वैद्यनाथ झारखंड के देवघर में है, सबसे पूर्व में। महाराष्ट्र के परली के वैजनाथ मंदिर को भी यही ज्योतिर्लिंग माना जाता है।") },
      { t: p("Grishneshwar", "घृष्णेश्वर"), site: ["heritage", "Q1092799"], at: [1104, 2047, 4], layers: ["heritage"],
        text: p("Grishneshwar, in Maharashtra, is a short walk from the caves of Ellora.", "महाराष्ट्र का घृष्णेश्वर एलोरा की गुफाओं के पास ही है।") },
      { t: p("Trimbakeshwar", "त्र्यंबकेश्वर"), site: ["heritage", "Q2426825"], at: [934, 2050, 4], layers: ["heritage", "waters"],
        text: p("Trimbakeshwar is near Nashik, where the Godavari begins.", "त्र्यंबकेश्वर नासिक के पास है, जहां से गोदावरी निकलती है।") },
      { t: p("Bhimashankar", "भीमाशंकर"), site: ["heritage", "Q1093326"], at: [930, 2147, 4], layers: ["heritage"],
        text: p("Bhimashankar is in the forested hills of the Western Ghats, north-west of Pune.", "भीमाशंकर पुणे के उत्तर-पश्चिम में पश्चिमी घाट की जंगली पहाड़ियों में है।") },
      { t: p("Mallikarjuna", "मल्लिकार्जुन"), site: ["heritage", "Q2767976"], at: [1478, 2502, 3.5], layers: ["heritage", "waters"],
        text: p("Mallikarjuna is at Srisailam in Andhra Pradesh, above the gorge of the Krishna.", "मल्लिकार्जुन आंध्र प्रदेश के श्रीशैलम में है, कृष्णा नदी की घाटी के ऊपर।") },
      { t: p("Rameswaram", "रामेश्वरम"), site: ["heritage", "Q14565670"], at: [1514, 3258, 3.5], layers: ["heritage"],
        text: p("Ramanathaswamy at Rameswaram, on an island off Tamil Nadu, is the farthest south.", "तमिलनाडु के पास एक द्वीप पर रामेश्वरम का रामनाथस्वामी मंदिर सबसे दक्षिण में है।") },
    ],
  },
  {
    id: "school", icon: "l-degrees", t: p("School and poverty", "पढ़ाई और ग़रीबी"), about: p("Two lenses on one map.", "एक नक्शे पर दो लेंस।"),
    steps: [
      { t: p("Who can read", "कौन पढ़ सकता है"), home: true, lens: "literacy", layers: [],
        text: (h) => { const r = h.states("literacy"); return p(`Light is high. In 2011 ${h.pct(r[0].v)} of people aged 7 and over could read and write in ${esc(r[0].name)}, ${h.pct(r.at(-1).v)} in ${esc(r.at(-1).name)}.`,
          `हल्का रंग ज़्यादा है। 2011 में 7 साल और उससे बड़े लोगों में से ${esc(placeName(r[0].name))} में ${h.pct(r[0].v)} पढ़-लिख सकते थे, ${esc(placeName(r.at(-1).name))} में ${h.pct(r.at(-1).v)}।`); } },
      { t: p("Drag the line", "रेखा खींचें"), home: true, lens: "literacy", lens2: "mpi_poor", layers: [],
        text: p("Literacy is on the left of the line, poverty on the right. Drag it across the plain of the Ganga: many of the places with least reading in 2011 were still among the poorest in 2019–21. Two maps that look alike do not show that one thing causes the other.",
          "रेखा के बाईं ओर साक्षरता है, दाईं ओर ग़रीबी। इसे गंगा के मैदान पर खींचें: 2011 में सबसे कम साक्षरता वाली कई जगहें 2019–21 में भी सबसे ग़रीब थीं। दो नक्शों का मिलता-जुलता दिखना यह नहीं बताता कि एक चीज़ दूसरी का कारण है।") },
      { t: p("The hill states", "पहाड़ी राज्य"), at: [2950, 1330, 0.65], lens: "literacy", layers: [],
        text: (h) => p(`Averages hide a lot. In the north-east, Mizoram reached ${h.pct(h.state("MZ").literacy)}, Arunachal Pradesh ${h.pct(h.state("AR").literacy)}.`,
          `औसत बहुत कुछ छिपा लेता है। पूर्वोत्तर में मिज़ोरम ${h.pct(h.state("MZ").literacy)} तक पहुंचा, अरुणाचल प्रदेश ${h.pct(h.state("AR").literacy)}।`) },
    ],
  },
];

/** Figures for the texts, from the data on the map. Exported for the tests. */
export function helpers(app) {
  const { owner, states } = app.w.raw, idx = (a) => states.findIndex((s) => s.abbr === a);
  const st = app.data.states || [], byAbbr = (a) => st.find((s) => s.abbr === a) || {};
  const h = {
    pct: (v) => `${Math.round(v * 100)}%`, one: (v) => (Math.round(v * 10) / 10).toString(), state: byAbbr,
    /** Mean of a lens over a state's hexes. */
    mean(id, abbr) {
      const values = app.lensById.get(id)?.values || [], k = idx(abbr);
      let n = 0, sum = 0;
      for (let i = 0; i < values.length; i++) if (owner[i] === k && values[i] != null) { n++; sum += values[i]; }
      return n ? sum / n : NaN;
    },
    /** People of 2011 per km² of the state's hexes. */
    density(abbr) {
      const k = idx(abbr), R = app.w.grid.R, hex = (3 * Math.sqrt(3) / 2) * R * R;
      return Math.round(byAbbr(abbr).population / (owner.filter((o) => o === k).length * hex) / 10) * 10;
    },
    states: (key) => st.filter((s) => s[key] != null).map((s) => ({ name: s.name, v: s[key] })).sort((a, b) => b.v - a.v),
  };
  return h;
}

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel guide story";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Guided story");
  el.setAttribute("aria-live", "polite");
  document.body.appendChild(el);
  const h = helpers(app), say = (pair) => pair[lang() === "hi" ? 1 : 0];
  let isOpen = false, story = null, k = 0, before = null, token = 0;
  const shut = closeButton(["Leave the story", "कहानी छोड़ें"]);

  function list() {
    story = null;
    el.innerHTML = `${shut}<div class="gd-kind">${pick("Guided stories", "कहानियां")}</div><h2>${pick("Pick a story", "एक कहानी चुनें")}</h2>
      ${STORIES.map((s) => `<button type="button" class="wl-step" data-story="${s.id}"><span class="wl-ic">${icon(s.icon, "•", { size: 18 })}</span><span><b>${esc(say(s.t))}</b><small>${esc(say(s.about))}</small></span></button>`).join("")}`;
    el.querySelector("[data-story]").focus({ preventScroll: true });
    app.hash.update();
  }
  async function step(i, { focus = true } = {}) {
    k = Math.max(0, Math.min(story.steps.length - 1, i));
    const s = story.steps[k], me = ++token, n = story.steps.length;
    const text = typeof s.text === "function" ? s.text(h) : s.text;
    el.innerHTML = `${shut}<div class="gd-kind">${esc(say(story.t))} · ${k + 1} / ${n}</div><h2>${esc(say(s.t))}</h2><p>${say(text)}</p>${story.when && k === 0 ? `<p class="gd-when"><b>${pick("Best months:", "सबसे अच्छे महीने:")}</b> ${esc(say(story.when))}</p>` : ""}
      <div class="gd-dots" aria-hidden="true">${story.steps.map((_, j) => `<i class="${j === k ? "on" : ""}"></i>`).join("")}</div>
      <div class="sc-row"><button type="button" class="btn" data-go="-1" ${k ? "" : "disabled"}>${pick("Back", "पीछे")}</button>
      ${k + 1 < n ? `<button type="button" class="btn" data-go="1">${pick("Next", "आगे")}</button>` : `<button type="button" class="btn" data-list>${pick("More stories", "और कहानियां")}</button>`}</div>`;
    if (focus) el.querySelector("[data-go='1'], [data-list]")?.focus({ preventScroll: true });
    app.clearSelection();
    app.siteCard.close();
    app.circuit?.clear();
    if (app.explore?.split.isOpen && !s.lens2) app.explore.split.close();
    app.setLens(s.lens || null);
    app.ui.setMapLayers(s.layers || []);
    app.hash.update();
    if (s.lens2) app.explore.split.show(s.lens, s.lens2);
    if (s.home) frameIndia(app, el);
    if (s.at) { // to the middle of what the card leaves free
      const [x, y, scale] = s.at;
      app.isMobile() ? frameBox(app, el, [x, y, x, y], { maxScale: scale, ms: 1400 }) : app.flyTo(x, y, scale, 1400);
    }
    if (s.circuit) {
      await app.pickers.circuit(s.circuit);
      if (me === token && isOpen) frameIndia(app, el); // its own frame would put the southern temples under the card on a phone
    }
    // The pin and the card come when the flight has landed (the card itself waits for its layer's file).
    if (s.site) { await new Promise((r) => setTimeout(r, 1500)); if (me === token && isOpen) app.openSite(...s.site); }
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) close();
    else if ("list" in b.dataset) list();
    else if (b.dataset.story) { story = STORIES.find((s) => s.id === b.dataset.story); step(0); }
    else if (b.dataset.go) step(k + +b.dataset.go);
  });
  el.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d && story) { e.preventDefault(); step(k + d); }
  });
  function show() {
    opened();
    if (!isOpen) before = { lens: app.state.lens?.id ?? null, layers: app.ui.mapToggles().filter((t) => t.on).map((t) => t.id) };
    isOpen = true;
    el.hidden = false;
    document.body.classList.add("guide-on");
  }
  function open(id) { show(); app.clearSelection(); story = STORIES.find((s) => s.id === id) || null; story ? step(0) : list(); } // an open card would cover the list on a phone
  function close() {
    if (!isOpen) return;
    isOpen = false;
    token++;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    story = null;
    document.body.classList.remove("guide-on");
    app.siteCard.close();
    app.circuit?.clear();
    if (app.explore?.split.isOpen) app.explore.split.close();
    app.setLens(before.lens);
    app.ui.setMapLayers(before.layers);
    app.hash.update();
  }
  app.hash.register("story", {
    get: () => (isOpen && story ? `${story.id}.${k + 1}` : null),
    set: (v) => {
      const [id, n] = String(v || "").split("."), s = STORIES.find((x) => x.id === id);
      if (!s) { if (!v) close(); else app.ui.toast?.(pick("This link names a story that is not here. Explore has the list.", "इस लिंक की कहानी यहां नहीं है। सूची खोजबीन में है।")); return; }
      if (isOpen && story === s && k === (+n || 1) - 1) return;
      const go = () => { show(); story = s; step((+n || 1) - 1, { focus: !document.activeElement || /^(BODY|CANVAS)$/.test(document.activeElement.tagName) }); }; // from a link, too, the keys go on from the card, unless they are busy elsewhere
      app.extensions ? go() : app.on("extensions", () => { go(); });
    },
  });
  return { open, close, get isOpen() { return isOpen; }, get inStory() { return isOpen && !!story; } };
}
