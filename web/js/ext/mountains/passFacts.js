// What a pass joins, for its card: Wikidata has only its place and height. From each pass's English Wikipedia article or
// https://en.wikipedia.org/wiki/List_of_mountain_passes_of_India, read 2026-12-23. A pass that is not here says nothing.
// id (mountains.json) → [English, Hindi]
export const PASS_FACTS = {
  Q867075: ["On the border of Jammu and Kashmir and Ladakh. Joins the Kashmir valley and Dras, on the road from Srinagar to Leh.", "जम्मू-कश्मीर और लद्दाख की सीमा पर। कश्मीर घाटी को द्रास से जोड़ता है, श्रीनगर से लेह के रास्ते पर।"],
  Q866388: ["Joins Leh and the Nubra valley.", "लेह को नुब्रा घाटी से जोड़ता है।"],
  Q499714: ["Joins Sikkim and Tibet.", "सिक्किम को तिब्बत से जोड़ता है।"],
  Q547332: ["Joins Kinnaur in Himachal Pradesh and Tibet. The Sutlej enters India near it.", "हिमाचल प्रदेश के किन्नौर को तिब्बत से जोड़ता है। सतलुज इसी के पास भारत में आती है।"],
  Q633415: ["Joins Manali and Lahaul.", "मनाली को लाहौल से जोड़ता है।"],
};
// The rest by name: [name, English, Hindi].
export const BY_NAME = Object.fromEntries([
  ["Banihal Pass", "Joins the Kashmir valley and the plains to the south.", "कश्मीर घाटी को दक्षिण के मैदानों से जोड़ता है।"],
  ["Bara-lacha la", "Joins Lahaul in Himachal Pradesh and Leh in Ladakh, on the road from Manali to Leh.", "हिमाचल प्रदेश के लाहौल को लद्दाख के लेह से जोड़ता है, मनाली से लेह के रास्ते पर।"],
  ["Mana Pass", "Joins Chamoli district in Uttarakhand and Tibet.", "उत्तराखंड के चमोली ज़िले को तिब्बत से जोड़ता है।"],
  ["Niti Pass", "Joins Chamoli district in Uttarakhand and Tibet.", "उत्तराखंड के चमोली ज़िले को तिब्बत से जोड़ता है।"],
  ["Jelep La", "Joins Sikkim and Tibet, 4 km south of Nathu La. The old trade road from Kalimpong to Lhasa crossed it.", "सिक्किम को तिब्बत से जोड़ता है, नाथू ला से 4 किमी दक्षिण में। कालिम्पोंग से ल्हासा का पुराना व्यापार मार्ग यहीं से जाता था।"],
  ["Taglang La", "On the road from Manali to Leh.", "मनाली से लेह के रास्ते पर।"],
  ["Fotu La", "On the road from Srinagar to Leh.", "श्रीनगर से लेह के रास्ते पर।"],
  ["Changla Pass", "Joins Leh and Changthang.", "लेह को चांगथांग से जोड़ता है।"],
  ["Pensi La Pass", "Joins the Suru and the Zanskar valleys.", "सुरु और ज़ांस्कर घाटियों को जोड़ता है।"],
  ["Shingo La Pass", "On the border of Himachal Pradesh and Ladakh. Joins Lahaul and Zanskar.", "हिमाचल प्रदेश और लद्दाख की सीमा पर। लाहौल को ज़ांस्कर से जोड़ता है।"],
  ["Umling La", "On the road from Chisumle to Demchok, the highest motor road in the world from 2017 to 2025.", "चिसुमले से डेमचोक के रास्ते पर, जो 2017 से 2025 तक दुनिया की सबसे ऊंची मोटर सड़क थी।"],
  ["Karakoram Pass", "Joins Ladakh and Xinjiang in China.", "लद्दाख को चीन के शिनजियांग से जोड़ता है।"],
  ["Kunzum Pass", "Joins Lahaul and Spiti.", "लाहौल को स्पीति से जोड़ता है।"],
  ["Debsa Pass", "Joins Kullu and Spiti.", "कुल्लू को स्पीति से जोड़ता है।"],
  ["Indrahar Pass", "On the border of Kangra and Chamba, near Dharamshala.", "कांगड़ा और चंबा की सीमा पर, धर्मशाला के पास।"],
  ["Chanshal Pass", "Joins Dodra Kwar and Rohru in Shimla district.", "शिमला ज़िले के डोडरा क्वार को रोहड़ू से जोड़ता है।"],
  ["Lipulekh Pass", "Joins Pithoragarh district in Uttarakhand and Tibet.", "उत्तराखंड के पिथौरागढ़ ज़िले को तिब्बत से जोड़ता है।"],
  ["Dongkha La Pass", "Joins Sikkim and Tibet.", "सिक्किम को तिब्बत से जोड़ता है।"],
  ["Sela Pass", "Joins Dirang and Tawang.", "दिरांग को तवांग से जोड़ता है।"],
  ["Bum La Pass", "Joins Arunachal Pradesh and Tibet.", "अरुणाचल प्रदेश को तिब्बत से जोड़ता है।"],
  ["Diphu Pass", "Joins Arunachal Pradesh and Myanmar.", "अरुणाचल प्रदेश को म्यांमार से जोड़ता है।"],
  ["Pangsau Pass", "Joins Arunachal Pradesh and Myanmar, on the Stilwell Road.", "अरुणाचल प्रदेश को म्यांमार से जोड़ता है, स्टिलवेल सड़क पर।"],
  ["Palakkad Gap Pass", "Joins Keralam and Tamil Nadu.", "केरलम को तमिलनाडु से जोड़ता है।"],
  ["Thamarassery Churam", "Joins Malabar and Mysuru.", "मालाबार को मैसूरु से जोड़ता है।"],
  ["Bhor Ghat", "Joins Mumbai and Pune, by road and by rail.", "मुंबई को पुणे से जोड़ता है, सड़क और रेल दोनों से।"],
  ["Kasara ghat", "Joins Mumbai and Nashik, by road and by rail.", "मुंबई को नासिक से जोड़ता है, सड़क और रेल दोनों से।"],
  ["Haldighati", "Between Kumbhalgarh Fort and Udaipur.", "कुंभलगढ़ क़िले और उदयपुर के बीच।"],
].map(([n, en, hi]) => [n, [en, hi]]));
// Passes on the line between two states or territories, which mountains.json files under one: https://en.wikipedia.org/wiki/Zoji_La ,
// https://en.wikipedia.org/wiki/Shinku_La , https://en.wikipedia.org/wiki/Bara-lacha_la and https://en.wikipedia.org/wiki/Palakkad_Gap
const BOTH = { Q867075: ["JK", "LA"], Q2091797: ["HP", "LA"], Q807246: ["HP", "LA"], Q3245982: ["KL", "TN"] };
/** The states a pass joins or lies in. */
export const passStates = (p) => BOTH[p.id] || [p.state];
export const passFact = (p) => PASS_FACTS[p.id] || BY_NAME[p.name] || null;
