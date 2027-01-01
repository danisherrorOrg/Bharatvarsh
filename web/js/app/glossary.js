// The hard words of the map in plain ones, English and Hindi, in one place: the Almanac's page "Hard words" (issue 43). No DOM.
import { esc } from "../format.js";
import { pick } from "../i18n/index.js";

const MOSPI = ["MoSPI", "https://mospi.gov.in/sites/default/files/reports_and_publication/statistical_publication/social_statistics/WM16ExplanatoryNotes.pdf"];
const NCERT = ["NCERT", "https://sathee.iitk.ac.in/ncert-books/class-10/social-science/contemporary-india-2/chapter-04-agriculture"];
const LAW = ["Wikipedia", "https://en.wikipedia.org/wiki/SC_and_ST"];
const FAO = ["FAO", "https://openknowledge.fao.org/server/api/core/bitstreams/d18451b6-1c80-40be-b30b-dea116c532d7/content/sofi-statistics-rne-2023/annex-02.html"];

// [word, in Hindi, meaning, in Hindi, {lens: one that shows it, src: where the meaning was read}]; without a source it is how this map, or the publisher named with the figure, uses the word.
export const GROUPS = [
  ["People", "लोग", [
    ["Census", "जनगणना", "A count of every person in the country, with a few questions to each home. India's last one was in 2011.", "देश के हर व्यक्ति की गिनती, साथ में हर घर से कुछ सवाल। भारत में पिछली 2011 में हुई थी।"],
    ["Sex ratio", "लिंगानुपात", "How many females there are for every 1,000 males. Under 1,000 there are fewer women and girls than men and boys.", "हर 1,000 पुरुषों पर महिलाओं की संख्या। 1,000 से कम हो तो महिलाएं और लड़कियां कम हैं।", { lens: "sex_ratio", src: MOSPI }],
    ["Literate", "साक्षर", "A person aged 7 or more who can read and write with understanding in any language. School is not needed.", "7 साल या उससे बड़ा व्यक्ति, जो किसी भी भाषा में समझकर पढ़-लिख सकता है। स्कूल जाना ज़रूरी नहीं।", { lens: "literacy", src: MOSPI }],
    ["Scheduled Castes (SC)", "अनुसूचित जातियां", "Castes named in a list under the Constitution (Article 341) because they were long shut out and treated as untouchable. The list differs by state and brings reserved seats and jobs.", "संविधान (अनुच्छेद 341) के तहत बनी सूची की जातियां, जिनके साथ लंबे समय तक छुआछूत और भेदभाव हुआ। सूची हर राज्य में अलग है और इससे आरक्षण मिलता है।", { lens: "sc", src: LAW }],
    ["Scheduled Tribes (ST)", "अनुसूचित जनजातियां", "Tribal communities (many call themselves Adivasi) named in a list under the Constitution (Article 342). It too differs by state.", "संविधान (अनुच्छेद 342) के तहत बनी सूची के जनजातीय समुदाय, जिनमें कई ख़ुद को आदिवासी कहते हैं। यह सूची भी हर राज्य में अलग है।", { lens: "st", src: LAW }],
    ["Urban", "शहरी", "Living in a town: a place with a municipality or the like, or one of 5,000 people or more where most men do not farm and at least 400 people live on each km².", "शहर में रहना: नगरपालिका जैसी संस्था वाली जगह, या 5,000 से ज़्यादा लोगों की ऐसी जगह, जहां ज़्यादातर पुरुष खेती नहीं करते और हर वर्ग किमी में कम से कम 400 लोग रहते हैं।", { lens: "urban", src: MOSPI }],
    ["Urban agglomeration", "नगर समूह", "A city counted together with the towns and outgrowths that have grown into it.", "शहर और उससे जुड़ चुके क़स्बे और बस्तियां, एक साथ गिने हुए।"],
    ["Density", "जनघनत्व", "How many people live on one square kilometre, on average.", "औसतन एक वर्ग किलोमीटर में कितने लोग रहते हैं।", { lens: "density" }],
    ["Unemployment", "बेरोज़गारी", "Of the people who work or look for work, the share who found none. Who does not look for work, such as a student, is not counted.", "जो काम करते हैं या काम ढूंढ रहे हैं, उनमें से कितनों को काम नहीं मिला। जो काम नहीं ढूंढ रहा, जैसे कोई छात्र, वह इसमें नहीं गिना जाता।", { lens: "unemployment", src: ["PLFS 2025", "https://www.mospi.gov.in/"] }],
    ["Main worker", "मुख्य कामगार", "Someone who worked for six months or more of the year before the census. Who worked for less is a marginal worker.", "जिसने जनगणना से पहले के साल में छह महीने या ज़्यादा काम किया। इससे कम काम करने वाला सीमांत कामगार है।"]]],
  ["Health and homes", "सेहत और घर", [
    ["Stunting", "नाटापन (बौनापन)", "A child under 5 much too short for the age, a sign of too little food or repeated illness over years.", "5 साल से छोटा बच्चा, जिसकी लंबाई उम्र के हिसाब से बहुत कम है। यह बरसों के कम खाने या बार-बार की बीमारी की निशानी है।", { lens: "stunting", src: FAO }],
    ["Infant mortality", "शिशु मृत्यु दर", "How many of every 1,000 babies born alive die before their first birthday.", "जीवित जन्मे हर 1,000 बच्चों में से कितने पहले जन्मदिन से पहले मर जाते हैं।", { lens: "infant_deaths", src: MOSPI }],
    ["Life expectancy", "जीवन प्रत्याशा", "How many years a child born now would live on average if the death rates of today stayed the same.", "आज जन्मा बच्चा औसतन कितने साल जिएगा, अगर मृत्यु दर आज जैसी ही रहे।", { lens: "life_expectancy", src: MOSPI }],
    ["Anaemia", "एनीमिया (ख़ून की कमी)", "Too little haemoglobin in the blood, so that it carries less oxygen. It makes people tired and weak.", "ख़ून में हीमोग्लोबिन की कमी, जिससे वह कम ऑक्सीजन पहुंचाता है। इससे थकान और कमज़ोरी होती है।", { lens: "anaemia_women" }],
    ["Births in hospital", "अस्पताल में जन्म", "Births in a hospital, a clinic or another health centre, not at home. Reports call them institutional births.", "वे जन्म जो घर पर नहीं, अस्पताल, क्लिनिक या किसी स्वास्थ्य केंद्र में हुए। रिपोर्टों में इन्हें संस्थागत प्रसव कहते हैं।", { lens: "institutional_births" }],
    ["Multidimensional poverty (MPI)", "बहुआयामी ग़रीबी (MPI)", "A home is poor when it lacks at least a third of 12 weighted things: food, school, clean water, electricity and others. It does not measure income.", "वह घर ग़रीब है जिसके पास 12 चीज़ों में से, उनके भार के हिसाब से, कम से कम एक तिहाई नहीं हैं: भोजन, पढ़ाई, साफ़ पानी, बिजली और दूसरी। यह आय नहीं नापता।", { lens: "mpi_poor" }],
    ["NFHS", "NFHS", "The National Family Health Survey: every few years it asks a sample of homes in each district about health. A sample can be a little off.", "राष्ट्रीय परिवार स्वास्थ्य सर्वेक्षण: कुछ-कुछ साल में यह हर ज़िले के कुछ चुने हुए घरों से सेहत के सवाल पूछता है। ऐसे आंकड़े थोड़े इधर-उधर हो सकते हैं।"]]],
  ["Farming and weather", "खेती और मौसम", [
    ["Kharif", "ख़रीफ़", "The crops of the rainy season, sown when the monsoon comes and cut in September and October: rice, maize, cotton, soybean, groundnut, bajra and jowar.", "बरसात की फ़सलें: मानसून आने पर बोई और सितंबर-अक्टूबर में काटी जाती हैं। जैसे धान, मक्का, कपास, सोयाबीन, मूंगफली, बाजरा, ज्वार।", { lens: "crop_rice", src: NCERT }],
    ["Rabi", "रबी", "The crops of winter, sown from October to December and cut from April to June: wheat, barley, gram, peas and mustard.", "सर्दियों की फ़सलें: अक्टूबर से दिसंबर तक बोई और अप्रैल से जून तक काटी जाती हैं। जैसे गेहूं, जौ, चना, मटर, सरसों।", { lens: "crop_wheat", src: NCERT }],
    ["Zaid", "ज़ायद", "The short season of summer between rabi and kharif: watermelon, cucumber, vegetables and fodder.", "रबी और ख़रीफ़ के बीच गर्मियों का छोटा मौसम: तरबूज़, खीरा, सब्ज़ियां और चारा।", { src: NCERT }],
    ["Pulses", "दालें", "Seeds rich in protein that are eaten as dal: gram, arhar, moong, urad and masoor.", "प्रोटीन वाले दाने, जिनकी दाल बनती है: चना, अरहर, मूंग, उड़द, मसूर।", { lens: "crop_pulses" }],
    ["Millets", "मोटे अनाज", "Small grains that grow with little water: bajra, jowar and ragi.", "छोटे दानों के अनाज, जो कम पानी में उगते हैं: बाजरा, ज्वार, रागी।", { lens: "crop_millets" }],
    ["Irrigated", "सिंचित", "Land that gets water from canals, wells or ponds, not from rain alone.", "वह ज़मीन जिसे केवल बारिश नहीं, नहर, कुएं या तालाब से भी पानी मिलता है।", { lens: "irrigated" }],
    ["Groundwater use", "भूजल का उपयोग", "The water pumped up in a year as a share of what can be taken without loss. Over 100% the water table sinks.", "एक साल में निकाला गया पानी, उस मात्रा के मुक़ाबले जो बिना नुक़सान निकाली जा सकती है। 100% से ऊपर जलस्तर गिरता है।", { lens: "groundwater" }],
    ["Monsoon", "मानसून", "The rain-bearing winds from the sea. This map's lens takes the south-west monsoon: June to September.", "समुद्र से आने वाली, बारिश लाने वाली हवाएं। इस नक्शे का लेंस दक्षिण-पश्चिम मानसून लेता है: जून से सितंबर।", { lens: "monsoon" }]]],
  ["Money and numbers", "पैसा और संख्याएं", [
    ["GSDP", "GSDP (राज्य का सकल घरेलू उत्पाद)", "The value of all that a state makes and does in a year: GDP, for one state. Here it is called Gold.", "एक साल में राज्य में बनी चीज़ों और हुए कामों का कुल मूल्य: एक राज्य की GDP। यहां इसे सोना कहा गया है।"],
    ["NSDP per person", "प्रति व्यक्ति NSDP", "A state's yearly output, less the wear of machines and buildings, shared equally among its people. Few people earn just that.", "राज्य का सालाना उत्पादन, मशीनों और इमारतों की घिसाई घटाकर, लोगों में बराबर बांटा हुआ। असल में कम ही लोग ठीक इतना कमाते हैं।", { lens: "income_per_person" }],
    ["Lakh and crore", "लाख और करोड़", "1 lakh is 100 thousand (1,00,000). 1 crore is 100 lakh, or 10 million (1,00,00,000).", "1 लाख यानी 100 हज़ार (1,00,000)। 1 करोड़ यानी 100 लाख (1,00,00,000)।"],
    ["≈", "≈", "About: an estimate or a projection, not a count.", "लगभग: अनुमान, गिनती नहीं।"],
    ["Projection", "अनुमानित आबादी", "What a figure would be if births, deaths and moves go on as experts expect. Here: the people of 2026.", "जन्म, मृत्यु और आने-जाने के चलन से निकाला गया आगे का आंकड़ा। यहां: 2026 के लोग।"],
    ["× all India", "× पूरा भारत", "How many times India's share a place has. ×3 in factories: three times as many of its workers are there as in India as a whole.", "भारत के हिस्से से कितना गुना। कारख़ानों में ×3: वहां के कामगारों में कारख़ाने वालों का हिस्सा पूरे भारत से तीन गुना है।"],
    ["Lens", "लेंस", "A way to colour this map by one measure, such as rain or literacy.", "इस नक्शे को एक बात से रंगने का तरीक़ा, जैसे बारिश या साक्षरता।"]]],
];

/** The page's groups of words. lenses: those of the map; a word whose lens is missing has no button. */
export const glossaryHtml = (lenses = []) => GROUPS.map(([en, hi, words]) => `<h3 class="grp">${pick(en, hi)}</h3><dl class="gl">${words.map(([w, whi, text, thi, { lens, src } = {}]) => `<div><dt>${esc(pick(w, whi))}</dt><dd>${esc(pick(text, thi))}${
  lenses.some((l) => l.id === lens) ? ` <button type="button" class="chip" data-lens="${lens}">${pick("See it on the map", "नक्शे पर देखें")}</button>` : ""}${src ? ` <a href="${esc(src[1])}" target="_blank" rel="noopener" class="muted">${esc(src[0])}</a>` : ""}</dd></div>`).join("")}</dl>`).join("");
export const glossaryIntro = () => pick("The words that reports and lenses use, in plain language.", "रिपोर्टों और लेंसों के शब्द, आसान भाषा में।");
/** Other words the search box finds the page by. */
export const GLOSSARY_WORDS = `glossary, dictionary, meaning, hard words, what is, definitions, शब्दावली, अर्थ, मतलब, कठिन शब्द, ${["scheduled tribe", "scheduled caste", "rabi", "kharif", "zaid", "ख़रीफ़", "खरीफ", "रबी", "stunting", "gsdp", "nsdp", "lakh", "crore", "main worker"].join(", ")}`;
