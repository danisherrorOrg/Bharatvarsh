// One or two plain facts about each animal of nature.json, for children: [English, Hindi], and how endangered it is on the IUCN Red
// List. Every fact and every status is from the animal's article in the English Wikipedia, read in December 2026; the article is
// named in `wiki` (https://en.wikipedia.org/wiki/<wiki>). The king cobra's status is of 2010, before it was split into several species.
export const STATUS = {
  CR: ["Critically endangered: one step from dying out in the wild", "गंभीर रूप से संकटग्रस्त: जंगल से मिट जाने के बहुत पास"],
  EN: ["Endangered: in great danger of dying out", "संकटग्रस्त: मिट जाने का बड़ा ख़तरा"],
  VU: ["Vulnerable: in danger if nobody protects it", "असुरक्षित: बचाया न गया तो ख़तरे में"],
  LC: ["Least concern: not in danger now", "अभी ख़तरे में नहीं"],
};
export const FACTS = {
  tiger: { wiki: "Tiger", iucn: "EN", fact: ["It hunts deer, wild boar and gaur. A male Bengal tiger weighs 200 to 260 kg.", "यह हिरण, जंगली सूअर और गौर का शिकार करता है। नर बंगाल बाघ का वज़न 200 से 260 किलो होता है।"] },
  lion: { wiki: "Asiatic_lion", iucn: "EN", fact: ["It lives only in Gujarat, in and around Gir. A count in May 2025 found 891 lions.", "यह केवल गुजरात में, गिर और उसके आसपास रहता है। मई 2025 की गिनती में 891 शेर मिले।"] },
  rhino: { wiki: "Indian_rhinoceros", iucn: "VU", fact: ["It eats almost only grass. It has one horn, and a male weighs more than 2 tonnes.", "यह लगभग केवल घास खाता है। इसका एक ही सींग होता है, और नर का वज़न 2 टन से ज़्यादा होता है।"] },
  elephant: { wiki: "Asian_elephant", iucn: "EN", fact: ["It eats about 150 kg of plants a day. A grown male weighs about 4 tonnes.", "यह दिन में लगभग 150 किलो पौधे खाता है। बड़े नर का वज़न लगभग 4 टन होता है।"] },
  snow_leopard: { wiki: "Snow_leopard", iucn: "VU", fact: ["In the Himalaya it hunts mostly blue sheep. Its tail is 80 to 105 cm long.", "हिमालय में यह ज़्यादातर नीली भेड़ (भरल) का शिकार करता है। इसकी पूंछ 80 से 105 सेमी लंबी होती है।"] },
  red_panda: { wiki: "Red_panda", iucn: "EN", fact: ["It eats mostly bamboo, and also fruit and acorns.", "यह ज़्यादातर बांस खाता है, और फल और बलूत के फल भी।"] },
  wild_ass: { wiki: "Indian_wild_ass", iucn: "VU", fact: ["It eats grass, leaves and pods. It can run at 70 to 80 km an hour.", "यह घास, पत्ते और फलियां खाता है। यह 70 से 80 किमी प्रति घंटा दौड़ सकता है।"] },
  nilgiri_tahr: { wiki: "Nilgiri_tahr", iucn: "EN", fact: ["It grazes on high grassland, about 1,200 to 2,600 m up. A male weighs 80 to 100 kg.", "यह लगभग 1,200 से 2,600 मीटर की ऊंचाई पर घास चरता है। नर का वज़न 80 से 100 किलो होता है।"] },
  lion_tailed_macaque: { wiki: "Lion-tailed_macaque", iucn: "EN", fact: ["It lives only in the Western Ghats, high in the trees. It eats fruit, seeds, flowers and insects.", "यह केवल पश्चिमी घाट में, ऊंचे पेड़ों पर रहता है। यह फल, बीज, फूल और कीड़े खाता है।"] },
  hoolock: { wiki: "Western_hoolock_gibbon", iucn: "EN", fact: ["It eats mostly ripe fruit. A pair sings together from the treetops.", "यह ज़्यादातर पके फल खाता है। जोड़ा पेड़ों की चोटी से साथ-साथ गाता है।"] },
  clouded_leopard: { wiki: "Clouded_leopard", iucn: "VU", fact: ["Its upper fangs are 4 cm long or more. It weighs only 11.5 to 23 kg.", "इसके ऊपर के नुकीले दांत 4 सेमी या उससे लंबे होते हैं। इसका वज़न केवल 11.5 से 23 किलो होता है।"] },
  wild_buffalo: { wiki: "Wild_water_buffalo", iucn: "EN", fact: ["It eats mostly grass. Its horns can spread 2 m, more than those of any other wild cattle.", "यह ज़्यादातर घास खाता है। इसके सींग 2 मीटर तक फैलते हैं, किसी भी और जंगली गाय-भैंस से ज़्यादा।"] },
  barasingha: { wiki: "Barasingha", iucn: "VU", fact: ["Its name means “twelve-horned”: its antlers have 10 to 14 points. It eats grass and water plants.", "इसके नाम का अर्थ है “बारह सींग वाला”: इसके सींगों में 10 से 14 नोकें होती हैं। यह घास और पानी के पौधे खाता है।"] },
  gharial: { wiki: "Gharial", iucn: "CR", fact: ["It eats fish, and swallows them whole. A male can grow 6 m long.", "यह मछली खाता है और उसे पूरा निगल जाता है। नर 6 मीटर तक लंबा हो सकता है।"] },
  dolphin: { wiki: "Ganges_river_dolphin", iucn: "EN", fact: ["It cannot see well: it finds fish in the muddy water by sound. It is 2.2 to 2.6 m long.", "इसे ठीक से दिखता नहीं: यह मटमैले पानी में आवाज़ से मछली खोजता है। यह 2.2 से 2.6 मीटर लंबा होता है।"] },
  bustard: { wiki: "Great_Indian_bustard", iucn: "CR", fact: ["It stands about 1 m tall and eats insects, seeds and berries. In 2018 as few as 150 were left.", "यह लगभग 1 मीटर ऊंचा होता है और कीड़े, बीज और बेर खाता है। 2018 में केवल लगभग 150 बचे थे।"] },
  leopard: { wiki: "Leopard", iucn: "VU", fact: ["It hunts deer and monkeys, and pulls its food up into a tree, away from other animals.", "यह हिरण और बंदर का शिकार करता है और अपना खाना दूसरे जानवरों से दूर पेड़ पर चढ़ा लेता है।"] },
  sloth_bear: { wiki: "Sloth_bear", iucn: "VU", fact: ["It eats termites, ants and fruit. A male weighs 80 to 145 kg.", "यह दीमक, चींटियां और फल खाता है। नर का वज़न 80 से 145 किलो होता है।"] },
  dhole: { wiki: "Dhole", iucn: "EN", fact: ["It lives in clans and hunts deer by day, together. A male weighs 15 to 21 kg.", "यह कुनबों में रहता है और दिन में मिलकर हिरण का शिकार करता है। नर का वज़न 15 से 21 किलो होता है।"] },
  gaur: { wiki: "Gaur", iucn: "VU", fact: ["It is the largest of all wild cattle: a male can weigh 1,500 kg. It eats grass, leaves and bamboo.", "यह सभी जंगली गायों में सबसे बड़ा है: नर 1,500 किलो तक का हो सकता है। यह घास, पत्ते और बांस खाता है।"] },
  blackbuck: { wiki: "Blackbuck", iucn: "LC", fact: ["It grazes on short grass and can run at 80 km an hour. The male has long twisted horns.", "यह छोटी घास चरता है और 80 किमी प्रति घंटा दौड़ सकता है। नर के सींग लंबे और घुमावदार होते हैं।"] },
  king_cobra: { wiki: "King_cobra", iucn: "VU", fact: ["It is the longest venomous snake in the world, 3 to 4 m. It eats mostly other snakes.", "यह दुनिया का सबसे लंबा ज़हरीला सांप है, 3 से 4 मीटर। यह ज़्यादातर दूसरे सांप खाता है।"] },
};
