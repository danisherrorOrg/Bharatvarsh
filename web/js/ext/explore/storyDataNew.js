// Two guided stories in the shape of storyData.js: India's road to space, and its festivals and fairs. Each stop names the page its facts are from.
const p = (en, hi) => [en, hi];
const site = (id) => ["regions", id];
export const NEW = [
  {
    id: "space", group: "people", icon: "explore", t: p("India's road to space", "अंतरिक्ष तक भारत की राह"), about: p("From a fishing village to the Moon, in six stops.", "मछुआरों के गांव से चांद तक, छह पड़ाव।"),
    steps: [
      // https://en.wikipedia.org/wiki/Thumba_Equatorial_Rocket_Launching_Station
      { t: p("Thumba, 1963", "थुंबा, 1963"), site: site("thumba-equatorial-rocket-launching-station"), at: [1240, 3334, 5], layers: [],
        text: p("India's first rocket rose from this village on the coast on 21 November 1963. It came in parts from the United States. The village church was given to the scientists, because the place lies close to the Earth's magnetic equator.",
          "21 नवंबर 1963 को तट के इस गांव से भारत का पहला रॉकेट उड़ा। वह अमेरिका से आया था। गांव का गिरजाघर वैज्ञानिकों को दे दिया गया, क्योंकि यह जगह पृथ्वी की चुंबकीय भूमध्य रेखा के पास है।") },
      // https://en.wikipedia.org/wiki/Aryabhata_(satellite)
      { t: p("Bengaluru, 1975", "बेंगलुरु, 1975"), site: site("u-r-rao-satellite-centre"), at: [1341, 2847, 5], layers: [],
        text: p("India's first satellite, Aryabhata, was built here. It went up on 19 April 1975 on a Soviet rocket, because India did not yet have one that was strong enough.",
          "भारत का पहला उपग्रह आर्यभट्ट यहीं बना। वह 19 अप्रैल 1975 को सोवियत रॉकेट से गया, क्योंकि भारत के पास तब इतना ताक़तवर रॉकेट नहीं था।") },
      // https://en.wikipedia.org/wiki/Rohini_(satellite)
      { t: p("Sriharikota, 1980", "श्रीहरिकोटा, 1980"), site: site("satish-dhawan-space-centre-sriharikota"), at: [1620, 2767, 4], layers: [],
        text: p("On 18 July 1980 India put a satellite into orbit with a rocket of its own for the first time: the Rohini, of 35 kg, on the rocket SLV.",
          "18 जुलाई 1980 को भारत ने पहली बार अपने रॉकेट से उपग्रह कक्षा में पहुंचाया: 35 किलो का रोहिणी, SLV रॉकेट से।") },
      // https://en.wikipedia.org/wiki/Chandrayaan-1 and https://en.wikipedia.org/wiki/Mars_Orbiter_Mission
      { t: p("Water on the Moon, and Mars", "चांद पर पानी, और मंगल"), site: site("isro-headquarters"), at: [1332, 2838, 5], layers: [],
        text: p("Chandrayaan-1 flew to the Moon in October 2008 and helped to find water in its soil. On 24 September 2014 an Indian craft reached orbit round Mars at the first try.",
          "चंद्रयान-1 अक्टूबर 2008 में चांद पर गया और उसकी मिट्टी में पानी खोजने में मदद की। 24 सितंबर 2014 को भारत का यान पहली ही कोशिश में मंगल की कक्षा में पहुंच गया।") },
      // https://en.wikipedia.org/wiki/Chandrayaan-3
      { t: p("The Moon, 23 August 2023", "चांद, 23 अगस्त 2023"), site: site("satish-dhawan-space-centre-sriharikota"), at: [1620, 2767, 4], layers: [],
        text: p("Chandrayaan-3 set out from Sriharikota and touched down near the south pole of the Moon on 23 August 2023. India was the fourth country to land softly on the Moon, and the first near its south pole.",
          "चंद्रयान-3 श्रीहरिकोटा से चला और 23 अगस्त 2023 को चांद के दक्षिणी ध्रुव के पास उतरा। चांद पर आराम से उतरने वाला भारत चौथा देश बना, और दक्षिणी ध्रुव के पास उतरने वाला पहला।") },
      // https://en.wikipedia.org/wiki/Kulasekarapattinam_Spaceport
      { t: p("The next launch pad", "अगला प्रक्षेपण केंद्र"), site: site("kulasekarapattinam-spaceport"), at: [1368, 3357, 4], layers: [],
        text: p("A second spaceport for small rockets is being built here on the coast of Tamil Nadu. Building began in March 2025.",
          "तमिलनाडु के तट पर छोटे रॉकेटों के लिए दूसरा अंतरिक्ष बंदरगाह बन रहा है। निर्माण मार्च 2025 में शुरू हुआ।") },
    ],
    ask: { q: p("How did India's first satellite get to space?", "भारत का पहला उपग्रह अंतरिक्ष में कैसे गया?"), a: [p("On a Soviet rocket", "सोवियत रॉकेट से"), p("On an Indian rocket from Sriharikota", "श्रीहरिकोटा से भारतीय रॉकेट पर"), p("On an American rocket from Thumba", "थुंबा से अमेरिकी रॉकेट पर")],
      why: p("Aryabhata went up in 1975. India's own rocket first carried a satellite in 1980.", "आर्यभट्ट 1975 में गया। भारत का अपना रॉकेट पहली बार 1980 में उपग्रह ले गया।") },
  },
  {
    id: "festivals", group: "people", icon: "l-faith", line: false, t: p("A year of festivals", "त्योहारों का साल"), about: p("Ten festivals and fairs, and where to see them.", "दस त्योहार और मेले, और उन्हें कहां देखें।"),
    steps: [
      // https://en.wikipedia.org/wiki/Prayag_Kumbh_Mela
      { t: p("Kumbh, Prayagraj (January to March)", "कुंभ, प्रयागराज (जनवरी से मार्च)"), site: ["heritage", "Q2654257"], at: [1799, 1455, 3], layers: ["heritage", "waters"],
        text: p("Every twelve years the Kumbh Mela brings the largest crowds on Earth to the meeting of the Ganga and the Yamuna, to bathe. A half Kumbh comes after six years, and a smaller Magh Mela every winter. The last great one was in 2025.",
          "हर बारह साल में कुंभ मेला दुनिया की सबसे बड़ी भीड़ को गंगा-यमुना के संगम पर नहाने लाता है। छह साल बाद अर्ध कुंभ होता है और हर सर्दी में छोटा माघ मेला। पिछला महाकुंभ 2025 में था।") },
      // https://en.wikipedia.org/wiki/Bihu
      { t: p("Bihu, Assam (April)", "बिहू, असम (अप्रैल)"), at: [2778, 1348, 2], layers: [], stop: true, names: [["Assam", "असम", 91.74, 26.14, true]],
        text: p("Rongali Bihu is the Assamese New Year and the coming of spring, in the middle of April, with feasts, songs and dances. There are two more: Kati Bihu in October and the harvest feast of Magh Bihu in January.",
          "अप्रैल के बीच में रोंगाली बिहू असमिया नया साल और वसंत का आगमन है: दावतें, गीत और नाच। दो और बिहू हैं: अक्टूबर में काति बिहू और जनवरी में फसल का पर्व माघ बिहू।") },
      // https://en.wikipedia.org/wiki/Hemis_Monastery
      { t: p("Hemis, Ladakh (June)", "हेमिस, लद्दाख (जून)"), site: ["heritage", "Q4497698"], at: [1405, 513, 3], layers: ["heritage"],
        text: p("In the courtyard of this monastery of 1672 monks dance in masks in honour of Padmasambhava, the teacher who is called Guru Rinpoche. The day follows the Tibetan calendar.",
          "1672 के इस मठ के आंगन में भिक्षु मुखौटे पहनकर पद्मसंभव के सम्मान में नाचते हैं, जिन्हें गुरु रिनपोछे कहा जाता है। दिन तिब्बती पंचांग से तय होता है।") },
      // https://en.wikipedia.org/wiki/Ratha_Yatra_(Puri)
      { t: p("Rath Yatra, Puri (June or July)", "रथ यात्रा, पुरी (जून या जुलाई)"), site: ["heritage", "Q1678260"], at: [2206, 2082, 3.5], layers: ["heritage"],
        text: p("Three huge wooden chariots, built new every year, carry Jagannath, his brother Balabhadra and his sister Subhadra down the wide avenue to the Gundicha Temple. Thousands pull the ropes.",
          "हर साल नए बनने वाले लकड़ी के तीन विशाल रथ जगन्नाथ, उनके भाई बलभद्र और बहन सुभद्रा को चौड़ी सड़क से गुंडिचा मंदिर ले जाते हैं। हज़ारों लोग रस्से खींचते हैं।") },
      // https://en.wikipedia.org/wiki/Onam and https://en.wikipedia.org/wiki/Thrikkakara_Temple
      { t: p("Onam, Keralam (August or September)", "ओणम, केरलम (अगस्त या सितंबर)"), site: ["heritage", "Q3525234"], at: [1187, 3167, 3], layers: ["heritage"],
        text: p("Keralam's harvest festival welcomes back the good king Mahabali, who by the legend visits his people once a year. This temple of Vamana, the god who sent him away, has its great feast at Onam.",
          "केरलम का फसल पर्व भले राजा महाबली का स्वागत करता है, जो कथा के अनुसार साल में एक बार अपनी प्रजा से मिलने आते हैं। वामन, जिन्होंने उन्हें भेजा था, उनके इस मंदिर में ओणम पर बड़ा उत्सव होता है।") },
      // https://en.wikipedia.org/wiki/Durga_Puja_in_Kolkata
      { t: p("Durga Puja, Kolkata (September or October)", "दुर्गा पूजा, कोलकाता (सितंबर या अक्टूबर)"), at: [2458, 1763, 3], layers: [], stop: true, names: [["Kolkata", "कोलकाता", 88.363, 22.573, true]],
        text: p("For some days the city is full of halls of cloth and bamboo, each with an image of Durga. At the end the images go into the river. UNESCO put it on its list of living heritage in December 2021.",
          "कुछ दिनों के लिए शहर कपड़े और बांस के पंडालों से भर जाता है, हर एक में दुर्गा की मूर्ति। आख़िर में मूर्तियां नदी में विसर्जित होती हैं। दिसंबर 2021 में यूनेस्को ने इसे जीवित विरासत की सूची में जोड़ा।") },
      // https://en.wikipedia.org/wiki/Chhath and https://en.wikipedia.org/wiki/Deo_Surya_Mandir
      { t: p("Chhath, Deo and Patna (October or November)", "छठ, देव और पटना (अक्टूबर या नवंबर)"), site: ["heritage", "Q12433982"], at: [2055, 1540, 2.6], layers: ["heritage", "waters"], names: [["Ganga at Patna", "पटना में गंगा", 85.14, 25.62, true]],
        text: p("Six days after Diwali people in Bihar, Jharkhand and eastern Uttar Pradesh stand in rivers and ponds to greet the setting and then the rising sun. Deo has a famous temple of the sun god for it; in Patna the steps along the Ganga are where people go.",
          "दिवाली के छह दिन बाद बिहार, झारखंड और पूर्वी उत्तर प्रदेश के लोग नदियों और तालाबों में खड़े होकर डूबते और फिर उगते सूरज को अर्घ्य देते हैं। इसके लिए देव का सूर्य मंदिर मशहूर है; पटना में लोग गंगा के घाटों पर जाते हैं।") },
      // https://en.wikipedia.org/wiki/Pushkar_Fair
      { t: p("Pushkar Fair (October or November)", "पुष्कर मेला (अक्टूबर या नवंबर)"), site: site("pushkar-fair"), at: [1072, 1321, 3.5], layers: [],
        text: p("Camels, horses and cattle are traded in the dunes beside Pushkar, with races and contests such as the longest moustache. The fair ends at the full moon of Kartik.",
          "पुष्कर के पास ऊंट, घोड़े और मवेशी बिकते हैं, साथ में दौड़ें और सबसे लंबी मूंछ जैसी प्रतियोगिताएं। मेला कार्तिक पूर्णिमा पर पूरा होता है।") },
      // https://en.wikipedia.org/wiki/Sonepur_Cattle_Fair
      { t: p("Sonepur Mela (November)", "सोनपुर मेला (नवंबर)"), site: site("sonepur-mela"), at: [2127, 1422, 3.5], layers: ["waters"],
        text: p("A cattle fair where the Gandak meets the Ganga, across from Patna. It is also called Harihar Kshetra Mela, after the Hariharnath temple, and begins at the full moon of Kartik.",
          "पटना के सामने, गंडक और गंगा के संगम पर पशु मेला। हरिहरनाथ मंदिर के नाम पर इसे हरिहर क्षेत्र मेला भी कहते हैं। यह कार्तिक पूर्णिमा पर शुरू होता है।") },
      // https://en.wikipedia.org/wiki/Hornbill_Festival
      { t: p("Hornbill, Nagaland (1 to 10 December)", "हॉर्नबिल, नागालैंड (1 से 10 दिसंबर)"), site: site("hornbill-festival-kisama"), at: [3018, 1391, 3], layers: [],
        text: p("The peoples of Nagaland come together in the heritage village of Kisama, near Kohima, with their dances, songs and crafts.",
          "कोहिमा के पास किसामा के विरासत गांव में नागालैंड के लोग अपने नृत्य, गीत और शिल्प के साथ जुटते हैं।") },
    ],
    ask: { q: p("Which festival greets the setting and the rising sun?", "किस त्योहार में डूबते और उगते सूरज को अर्घ्य दिया जाता है?"), a: [p("Chhath", "छठ"), p("Onam", "ओणम"), p("Hornbill", "हॉर्नबिल")],
      why: p("Chhath is for Surya, the sun, and is kept above all in Bihar.", "छठ सूर्य का पर्व है और सबसे ज़्यादा बिहार में मनाया जाता है।") },
  },
];
