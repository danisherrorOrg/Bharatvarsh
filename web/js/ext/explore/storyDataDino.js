// The guided story of India's dinosaurs, in the shape of storyData.js. Each stop names the pages its facts are from (read 2027-01-02).
const p = (en, hi) => [en, hi];
export const DINO = [
  {
    id: "dinosaurs", group: "nature", icon: "paw", line: false, t: p("Dinosaurs of India", "भारत के डायनासोर"), about: p("Where their bones and eggs were found, in three stops.", "जहां उनकी हड्डियां और अंडे मिले, तीन पड़ाव।"),
    steps: [
      // https://en.wikipedia.org/wiki/William_Henry_Sleeman , https://en.wikipedia.org/wiki/Jabalpur
      { t: p("Jabalpur, 1828: the first bones", "जबलपुर, 1828: पहली हड्डियां"), at: [1605, 1707, 3.5], layers: [], stop: true, names: [["Lameta beds, Jabalpur", "लमेटा की परतें, जबलपुर", 79.99, 23.17, true]],
        text: p("In 1828 the British officer W. H. Sleeman found bones turned to stone near the Bara Simla hill. They were the first dinosaur bones found in the subcontinent. They lay in the Lameta beds, rocks from the last age of the dinosaurs. In 1877 the animal was named Titanosaurus indicus.",
          "1828 में ब्रिटिश अफ़सर डब्ल्यू. एच. स्लीमैन को बड़ा सिमला पहाड़ी के पास पत्थर बनी हड्डियां मिलीं। ये उपमहाद्वीप में मिली डायनासोर की पहली हड्डियां थीं। वे लमेटा की परतों में थीं, जो डायनासोरों के आख़िरी युग की चट्टानें हैं। 1877 में इस जीव का नाम टाइटेनोसॉरस इंडिकस रखा गया।") },
      // https://en.wikipedia.org/wiki/Balasinor , https://en.wikipedia.org/wiki/Rajasaurus
      { t: p("Raiyoli near Balasinor: eggs and a king", "बालासिनोर के पास रैयोली: अंडे और एक राजा"), at: [931, 1710, 3.5], layers: [], stop: true, names: [["Raiyoli, Balasinor", "रैयोली, बालासिनोर", 73.34, 22.96, true]],
        text: p("From 1981 scientists found bones and eggs of dinosaurs here. One was new to science: Rajasaurus narmadensis, a meat eater about 6.6 m long with a single horn on its head. Its name means king lizard of the Narmada.",
          "1981 से वैज्ञानिकों को यहां डायनासोर की हड्डियां और अंडे मिले। इनमें एक विज्ञान के लिए नया था: राजासॉरस नर्मदेंसिस, लगभग 6.6 मीटर लंबा मांसाहारी, जिसके सिर पर एक सींग था। नाम का अर्थ है नर्मदा का राजा छिपकली।") },
      // https://en.wikipedia.org/wiki/Barapasaurus , https://en.wikipedia.org/wiki/Kota_Formation
      { t: p("The Kota beds: big-legged giant", "कोटा की परतें: बड़े पैरों वाला दैत्य"), at: [1599, 2191, 3.5], layers: [], stop: true, names: [["Kota beds, Pochampally", "कोटा की परतें, पोचमपल्ली", 79.97, 18.86, true]],
        text: p("Near the village of Pochampally in the Godavari valley some 300 bones of a much older plant eater came out of the ground, most of them in 1960 and 1961. It is called Barapasaurus tagorei: bara pa is big leg in Bengali, and tagorei honours Rabindranath Tagore. Its skeleton stands in the Indian Statistical Institute in Kolkata.",
          "गोदावरी घाटी के पोचमपल्ली गांव के पास कहीं पुराने एक शाकाहारी की लगभग 300 हड्डियां निकलीं, ज़्यादातर 1960 और 1961 में। इसका नाम बारापासॉरस टैगोरेई है: बांग्ला में बड़ा पा यानी बड़ा पैर, और टैगोरेई रवींद्रनाथ ठाकुर के सम्मान में। इसका कंकाल कोलकाता के भारतीय सांख्यिकी संस्थान में खड़ा है।") },
    ],
    ask: { q: p("Which dinosaur is named after the Narmada?", "किस डायनासोर का नाम नर्मदा पर है?"), a: [p("Rajasaurus narmadensis", "राजासॉरस नर्मदेंसिस"), p("Barapasaurus tagorei", "बारापासॉरस टैगोरेई"), p("Titanosaurus indicus", "टाइटेनोसॉरस इंडिकस")],
      why: p("It was found at Raiyoli in Gujarat, in the land of the lower Narmada.", "यह गुजरात के रैयोली में मिला, निचली नर्मदा के इलाक़े में।") },
  },
];
