// Hindi for the figures' own words: labels of cards, of the Explorer and of Compare, keyed by the English text (i18n/index.js).
export const FIGURES_HI = {
  "People, if it grew as its state": "लोग, अगर राज्य जितना बढ़ा हो", "People 2026 if growing as its state": "लोग 2026, अगर राज्य जितना बढ़ें",
  "the official projection is for the state: this is the district's count of 2011 with its state's growth": "सरकारी अनुमान राज्य का है: यह ज़िले की 2011 की गिनती है, उसके राज्य की वृद्धि के साथ",
  "≈ 2011 population × its state's projected growth to 2026 (NCP/MoHFW projections).": "≈ 2011 की आबादी × उसके राज्य की 2026 तक की अनुमानित वृद्धि (NCP/MoHFW के अनुमान)।",
  "There is no projection for the city itself, and many cities grow faster than their state.": "शहर का अपना अनुमान नहीं है, और कई शहर अपने राज्य से तेज़ बढ़ते हैं।",
  "the mean of its districts, by their land": "उसके ज़िलों का औसत, ज़मीन के हिसाब से", "the mean of its districts, by their homes": "उसके ज़िलों का औसत, घरों के हिसाब से", "the mean of its districts, by their people": "उसके ज़िलों का औसत, लोगों के हिसाब से",
  "Lens, with the states in order": "लेंस, राज्यों के क्रम के साथ", "The lens, with the card of the place": "लेंस, जगह के कार्ड के साथ", "On the map, seen from close by": "नक्शे पर, पास से दिखता है",
  "Its district (the city has no figure of its own)": "उसका ज़िला (शहर का अपना आंकड़ा नहीं है)", "Homes with a car": "कार वाले घर", "Homes with internet": "इंटरनेट वाले घर",
  "Place in cars, growth and towns together": "कार, वृद्धि और शहरी आबादी में मिलाकर स्थान", "Place, all three": "तीनों में स्थान", "City ≠ the 8 biggest metros": "शहर ≠ आठ सबसे बड़े महानगर", "City = the 8 biggest metros": "शहर = आठ सबसे बड़े महानगर",
};
export const FIGURES_PATTERNS_HI = [
  [/^in (\d+) of its (\d+) districts$/, (m) => `उसके ${m[2]} में से ${m[1]} ज़िलों में`],
];
