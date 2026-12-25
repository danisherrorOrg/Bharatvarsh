// Two more stories of storyData.js, where the shape of a story is written down. Checked against the pages named beside each step on 2026-12-25.
const p = (en, hi) => [en, hi];
export const MORE = [
  {
    id: "freedom", group: "people", icon: "w-landmark", t: p("The road to freedom", "आज़ादी की राह"), about: p("From 1857 to the Red Fort, in eight stops.", "1857 से लाल क़िले तक, आठ पड़ाव।"),
    steps: [
      // https://en.wikipedia.org/wiki/Siege_of_Lucknow
      { t: p("Lucknow, 1857", "लखनऊ, 1857"), site: ["heritage", "Q7760279"], at: [1704, 1295, 6], layers: ["heritage", "waters"],
        text: p("In 1857 Indian soldiers rose against the East India Company. In Lucknow they besieged the British in the Residency for months. The British left it in the end, and later took the city back.",
          "1857 में भारतीय सिपाहियों ने ईस्ट इंडिया कंपनी के ख़िलाफ़ विद्रोह किया। लखनऊ में उन्होंने रेज़ीडेंसी में अंग्रेज़ों को महीनों घेरे रखा। आख़िर अंग्रेज़ उसे छोड़ गए, और बाद में शहर पर फिर क़ब्ज़ा किया।") },
      // https://en.wikipedia.org/wiki/Cellular_Jail
      { t: p("Cellular Jail, Port Blair", "सेल्युलर जेल, पोर्ट ब्लेयर"), at: [2981, 2959, 3], layers: [], stop: true, names: [["Cellular Jail", "सेल्युलर जेल", 92.748, 11.675, true]],
        text: p("Far out in the Andaman Islands the British built this prison between 1896 and 1906: seven wings around a tower, with 696 cells for one prisoner each, so that nobody could talk to anybody. Three wings still stand.",
          "दूर अंडमान द्वीपों पर अंग्रेज़ों ने 1896 से 1906 के बीच यह जेल बनाई: एक मीनार के चारों ओर सात हिस्से और 696 कोठरियां, हर एक में एक क़ैदी, ताकि कोई किसी से बात न कर सके। तीन हिस्से आज भी खड़े हैं।") },
      // https://en.wikipedia.org/wiki/Champaran_Satyagraha
      { t: p("Champaran, 1917", "चंपारण, 1917"), at: [2100, 1317, 2.4], layers: ["waters"], stop: true, names: [["Champaran", "चंपारण", 84.92, 26.65, true]],
        text: p("Farmers in this corner of Bihar were forced to grow indigo for almost no pay. Gandhi came in 1917, was ordered to leave, and refused. It was India's first popular satyagraha: resistance without violence.",
          "बिहार के इस कोने में किसानों से लगभग मुफ़्त में नील की खेती कराई जाती थी। 1917 में गांधी यहां आए; उन्हें लौटने का आदेश मिला और उन्होंने इनकार कर दिया। यह भारत का पहला जन-सत्याग्रह था: अहिंसक विरोध।") },
      // https://en.wikipedia.org/wiki/Jallianwala_Bagh_massacre
      { t: p("Jallianwala Bagh, 1919", "जलियांवाला बाग़, 1919"), at: [1128, 754, 5], layers: [], stop: true, names: [["Jallianwala Bagh", "जलियांवाला बाग़", 74.8806, 31.6206, true]],
        text: p("On 13 April 1919 General Dyer blocked the way out of this walled garden in Amritsar and had his troops fire on the crowd inside. Estimates of the dead run from 379 to 1,500 or more. The anger led to the non-cooperation movement.",
          "13 अप्रैल 1919 को जनरल डायर ने अमृतसर के इस चारदीवारी वाले बाग़ से निकलने का रास्ता रोककर भीड़ पर गोलियां चलवाईं। मरने वालों का अनुमान 379 से लेकर 1,500 या उससे ज़्यादा तक है। इसी ग़ुस्से से असहयोग आंदोलन शुरू हुआ।") },
      // https://en.wikipedia.org/wiki/Salt_March
      { t: p("Sabarmati Ashram, 1930", "साबरमती आश्रम, 1930"), at: [855, 1694, 5], layers: ["waters"], stop: true, names: [["Sabarmati Ashram", "साबरमती आश्रम", 72.5806, 23.06, true]],
        text: p("Even salt was a British monopoly, and it was taxed. On 12 March 1930 Gandhi set out on foot from his ashram in Ahmedabad to break that law.",
          "नमक पर भी अंग्रेज़ों का एकाधिकार था, और उस पर कर लगता था। 12 मार्च 1930 को गांधी यह क़ानून तोड़ने के लिए अहमदाबाद के अपने आश्रम से पैदल निकले।") },
      { t: p("Dandi, 24 days later", "दांडी, 24 दिन बाद"), at: [862, 1816, 1.2], layers: ["waters"], stop: [864, 1939], names: [["Dandi", "दांडी", 72.8, 20.89, true], ["Sabarmati Ashram", "साबरमती आश्रम", 72.5806, 23.06, true]],
        text: p("After 387 km he reached the sea at Dandi, and on 6 April he made salt there. Millions of people across India then broke the salt laws too.",
          "387 किमी चलकर वे दांडी में समुद्र तक पहुंचे और 6 अप्रैल को वहां नमक बनाया। फिर पूरे भारत में लाखों लोगों ने भी नमक क़ानून तोड़ा।") },
      // https://en.wikipedia.org/wiki/Aga_Khan_Palace
      { t: p("Aga Khan Palace, Pune", "आग़ा ख़ां पैलेस, पुणे"), site: ["heritage", "Q2344976"], at: [965, 2207, 6], layers: ["heritage"],
        text: p("In August 1942 the Quit India movement began, and Gandhi was locked up in this palace until May 1944. His wife Kasturba and his secretary Mahadev Desai died here as prisoners.",
          "अगस्त 1942 में भारत छोड़ो आंदोलन शुरू हुआ, और गांधी को मई 1944 तक इस महल में क़ैद रखा गया। उनकी पत्नी कस्तूरबा और उनके सचिव महादेव देसाई की मृत्यु यहीं क़ैद में हुई।") },
      // https://en.wikipedia.org/wiki/Red_Fort
      { t: p("Red Fort, Delhi", "लाल क़िला, दिल्ली"), site: ["heritage", "Q45957"], at: [1345, 1089, 6], layers: ["heritage", "wonders"],
        text: p("India became independent on 15 August 1947. On that day every year the prime minister raises the flag here and speaks to the nation from the ramparts.",
          "15 अगस्त 1947 को भारत आज़ाद हुआ। हर साल इसी दिन प्रधानमंत्री यहां झंडा फहराते हैं और प्राचीर से देश को संबोधित करते हैं।") },
    ],
    ask: { q: p("What did Gandhi make at Dandi to break the law?", "क़ानून तोड़ने के लिए गांधी ने दांडी में क्या बनाया?"), a: [p("Salt", "नमक"), p("Indigo", "नील"), p("Cloth", "कपड़ा")],
      why: p("Making salt was a British monopoly. Indigo was the fight of Champaran.", "नमक बनाने पर अंग्रेज़ों का एकाधिकार था। नील की लड़ाई चंपारण की थी।") },
  },
  {
    // The facts are those of these places' own cards (data/manual/place_facts/facts.csv has their pages).
    id: "rock", group: "people", icon: "gate", t: p("Carved out of rock", "चट्टान से तराशे"), about: p("From painted caves to a temple cut from one hill.", "चित्रों वाली गुफाओं से एक ही चट्टान के मंदिर तक।"),
    steps: [
      { t: p("Bhimbetka", "भीमबेटका"), site: ["heritage", "Q331603"], at: [1365, 1729, 5], layers: ["heritage", "wonders"],
        text: p("Long before anyone carved a cave, people lived in them. These shelters in Madhya Pradesh hold the oldest known rock art in India.",
          "गुफाएं तराशने से बहुत पहले लोग उनमें रहते थे। मध्य प्रदेश के इन शैलाश्रयों में भारत की सबसे पुरानी ज्ञात शैल-कला है।") },
      { t: p("Karla Caves", "कार्ले की गुफाएं"), site: ["heritage", "Q6372431"], at: [921, 2179, 5], layers: ["heritage", "mountains"],
        text: p("Buddhist monks had halls cut into the hills of the Western Ghats, the oldest here perhaps in 160 BCE. An old trade route passed by, and many traders paid for the work.",
          "बौद्ध भिक्षुओं ने पश्चिमी घाट की पहाड़ियों में सभागृह कटवाए; यहां का सबसे पुराना शायद 160 ईसा पूर्व का है। पास से एक पुराना व्यापार मार्ग गुज़रता था, और कई व्यापारियों ने इस काम के लिए दान दिया।") },
      { t: p("Ajanta", "अजंता"), site: ["heritage", "Q184427"], at: [1161, 1990, 5], layers: ["heritage", "wonders"],
        text: p("Monasteries and prayer halls in a cliff, with the largest surviving group of ancient Indian wall paintings. A British officer on a tiger hunt came upon them in 1819.",
          "एक खड़ी चट्टान में बने विहार और प्रार्थना-कक्ष, जहां प्राचीन भारतीय भित्तिचित्रों का सबसे बड़ा बचा हुआ समूह है। 1819 में बाघ के शिकार पर निकला एक अंग्रेज़ अफ़सर यहां पहुंचा।") },
      { t: p("Badami", "बादामी"), site: ["heritage", "Q825236"], at: [1140, 2510, 5], layers: ["heritage"],
        text: p("Further south, the early Chalukya kings had Hindu and Jain shrines cut into soft sandstone from the 6th century. In Cave 1, Shiva dances as Nataraja.",
          "और दक्षिण में, 6वीं सदी से आरंभिक चालुक्य राजाओं ने नरम बलुआ पत्थर में हिंदू और जैन मंदिर कटवाए। गुफा 1 में शिव नटराज के रूप में नाचते हैं।") },
      { t: p("Mahabalipuram", "महाबलीपुरम"), site: ["heritage", "Q1753664"], at: [1614, 2890, 6], layers: ["heritage", "wonders"],
        text: p("On the Bay of Bengal the Pallavas carved a whole rock face, the Descent of the Ganges: one of the largest open-air rock carvings in the world. Some cave temples here were never finished, so you can see how they were cut.",
          "बंगाल की खाड़ी के किनारे पल्लवों ने एक पूरी चट्टान पर गंगावतरण तराशा: खुले में बनी दुनिया की सबसे बड़ी शैल-मूर्तियों में से एक। यहां के कुछ गुफा मंदिर अधूरे हैं, इसलिए दिखता है कि उन्हें कैसे काटा गया।") },
      { t: p("Kailasa Temple, Ellora", "कैलास मंदिर, एलोरा"), site: ["heritage", "Q1268562"], at: [1105, 2047, 6], layers: ["heritage", "wonders"],
        text: p("The boldest of all, mostly the work of the Rashtrakuta king Krishna I in the 8th century. This is no cave: archaeologists believe the whole temple was carved out of a single rock.",
          "सबसे साहसी काम, जो ज़्यादातर 8वीं सदी के राष्ट्रकूट राजा कृष्ण प्रथम का माना जाता है। यह गुफा नहीं है: पुरातत्वविद मानते हैं कि पूरा मंदिर एक ही चट्टान से तराशा गया।") },
    ],
    ask: { q: p("What is special about the Kailasa Temple at Ellora?", "एलोरा के कैलास मंदिर में ख़ास क्या है?"), a: [p("It was carved out of one rock", "वह एक ही चट्टान से तराशा गया"), p("It stands on an island", "वह एक द्वीप पर है"), p("It is made of brick", "वह ईंटों का बना है")],
      why: p("The builders took rock away; they did not put stones together.", "कारीगरों ने पत्थर जोड़े नहीं, चट्टान को काटकर हटाया।") },
  },
];
