// More places for app/regionList.js, in its shape: India's space centres, and where well-known fairs and festivals are seen. Positions:
// Wikidata (CC0). The sentences say what the article on each card's Wikipedia link does (read in January 2027).
export const SPACE_WORDS = "space, rocket, rockets, isro, satellite, chandrayaan, अंतरिक्ष, रॉकेट, इसरो, उपग्रह, चंद्रयान";
const FEST = "festival, festivals, fair, त्योहार, मेला";
export const MORE_REGIONS = [
  ["Satish Dhawan Space Centre, Sriharikota", "सतीश धवन अंतरिक्ष केंद्र, श्रीहरिकोटा", "Spaceport · Andhra Pradesh", `sriharikota, shar, sdsc, launch pad, श्रीहरिकोटा, ${SPACE_WORDS}`, 80.23, 13.72, 6,
    "India's spaceport, on an island of the Bay of Bengal. The first rocket rose from here on 9 October 1971. Chandrayaan-3 set out for the Moon from here in 2023, and the Mars Orbiter Mission for Mars in 2013.",
    "भारत का अंतरिक्ष बंदरगाह, बंगाल की खाड़ी के एक द्वीप पर। यहां से पहला रॉकेट 9 अक्टूबर 1971 को उड़ा। 2023 में चंद्रयान-3 चांद के लिए और 2013 में मंगलयान मंगल के लिए यहीं से रवाना हुआ।", "Satish_Dhawan_Space_Centre"],
  ["Thumba Equatorial Rocket Launching Station", "थुंबा भूमध्यरेखीय रॉकेट प्रक्षेपण केंद्र", "Rocket station · Keralam", `thumba, terls, थुंबा, ${SPACE_WORDS}`, 76.8589, 8.5428, 2,
    "India's first rocket station. On 21 November 1963 a small American-built rocket, a Nike Apache, rose from here. The place was chosen because it lies very near the Earth's magnetic equator.",
    "भारत का पहला रॉकेट केंद्र। 21 नवंबर 1963 को यहां से अमेरिका में बना छोटा रॉकेट नाइकी अपाचे उड़ा। यह जगह इसलिए चुनी गई कि यह पृथ्वी की चुंबकीय भूमध्य रेखा के बहुत पास है।", "Thumba_Equatorial_Rocket_Launching_Station"],
  ["Vikram Sarabhai Space Centre", "विक्रम साराभाई अंतरिक्ष केंद्र", "Space centre · Keralam", `vssc, trivandrum space centre, thiruvananthapuram space centre, ${SPACE_WORDS}`, 76.8717, 8.53, 2,
    "ISRO's centre for building rockets, in Thiruvananthapuram. The PSLV, GSLV and LVM3 were developed here. It is named after Vikram Sarabhai, who began India's space programme and died in 1971.",
    "रॉकेट बनाने वाला इसरो का केंद्र, तिरुवनंतपुरम में। PSLV, GSLV और LVM3 यहीं विकसित हुए। इसका नाम विक्रम साराभाई पर है, जिन्होंने भारत का अंतरिक्ष कार्यक्रम शुरू किया और जिनका निधन 1971 में हुआ।", "Vikram_Sarabhai_Space_Centre"],
  ["ISRO headquarters", "इसरो मुख्यालय", "Space agency · Karnataka", `isro headquarters, isro bangalore, isro bengaluru, antariksh bhavan, ${SPACE_WORDS}`, 77.5711, 13.0353, 1.5,
    "The head office of the Indian Space Research Organisation, in Bengaluru. ISRO got its name in 1969. Its rockets are built in Thiruvananthapuram and launched from Sriharikota.",
    "भारतीय अंतरिक्ष अनुसंधान संगठन का मुख्यालय, बेंगलुरु में। इसरो को यह नाम 1969 में मिला। इसके रॉकेट तिरुवनंतपुरम में बनते हैं और श्रीहरिकोटा से छोड़े जाते हैं।", "ISRO"],
  ["U R Rao Satellite Centre", "यू आर राव उपग्रह केंद्र", "Space centre · Karnataka", `ursc, isac, isro satellite centre, aryabhata, आर्यभट्ट उपग्रह, ${SPACE_WORDS}`, 77.6546, 12.9595, 1.5,
    "Where ISRO designs and builds its satellites, in Bengaluru. It began in 1972. By January 2018 it had sent up a hundred satellites.",
    "बेंगलुरु में वह केंद्र जहां इसरो अपने उपग्रह बनाता है। यह 1972 में शुरू हुआ। जनवरी 2018 तक यहां के सौ उपग्रह अंतरिक्ष में जा चुके थे।", "U_R_Rao_Satellite_Centre"],
  ["Kulasekarapattinam Spaceport", "कुलशेखरपट्टनम अंतरिक्ष बंदरगाह", "Spaceport under construction · Tamil Nadu", `kulasekarapattinam, kulasekharapatnam, second spaceport, कुलशेखरपट्टनम, ${SPACE_WORDS}`, 78.01572, 8.36123, 4,
    "India's second spaceport, for small rockets. The foundation stone was laid on 28 February 2024 and building began in March 2025.",
    "भारत का दूसरा अंतरिक्ष बंदरगाह, छोटे रॉकेटों के लिए। नींव 28 फ़रवरी 2024 को रखी गई और निर्माण मार्च 2025 में शुरू हुआ।", "Kulasekarapattinam_Spaceport"],
  ["Sonepur Mela", "सोनपुर मेला", "Cattle fair · Bihar", `sonepur fair, sonepur cattle fair, sonpur mela, harihar kshetra mela, hariharnath, harihar nath temple, सोनपुर, हरिहर क्षेत्र मेला, हरिहरनाथ, हरिहरनाथ मंदिर, ${FEST}`, 85.18, 25.7, 3,
    "A great cattle fair where the Gandak meets the Ganga. It begins at the full moon of Kartik, in November. The pilgrims bathe and pray at the Hariharnath temple, which was built in its present form late in Mughal times.",
    "गंडक और गंगा के संगम पर लगने वाला बड़ा पशु मेला। यह कार्तिक पूर्णिमा पर, नवंबर में, शुरू होता है। यात्री नहाकर हरिहरनाथ मंदिर में पूजा करते हैं; आज का मंदिर मुग़ल काल के आख़िर में बना।", "Sonepur_Cattle_Fair"],
  ["Hornbill Festival, Kisama", "हॉर्नबिल उत्सव, किसामा", "Festival · Nagaland", `hornbill, kisama heritage village, naga festival, हॉर्नबिल, किसामा, ${FEST}`, 94.1146, 25.6162, 2,
    "From 1 to 10 December the peoples of Nagaland show their dances, houses and crafts in the heritage village of Kisama, 12 km from Kohima.",
    "1 से 10 दिसंबर तक कोहिमा से 12 किमी दूर किसामा के विरासत गांव में नागालैंड के लोग अपने नृत्य, घर और शिल्प दिखाते हैं।", "Hornbill_Festival"],
  ["Pushkar Fair", "पुष्कर मेला", "Camel fair · Rajasthan", `pushkar camel fair, pushkar mela, camel fair, ऊंट मेला, पुष्कर का मेला, ${FEST}`, 74.5542, 26.4872, 3,
    "One of India's largest camel, horse and cattle fairs. It is held in the month of Kartik, in October or November, and ends at the full moon, when pilgrims bathe in Pushkar's lake.",
    "ऊंटों, घोड़ों और मवेशियों के भारत के सबसे बड़े मेलों में से एक। यह कार्तिक में, अक्टूबर या नवंबर में, लगता है और पूर्णिमा पर पूरा होता है, जब यात्री पुष्कर की झील में नहाते हैं।", "Pushkar_Fair"],
];
