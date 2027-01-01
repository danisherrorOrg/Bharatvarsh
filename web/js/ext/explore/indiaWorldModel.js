// India among the countries of the world, without the panel (indiaWorld.js). No DOM, so tests/test_india_world.py runs it in Node.
// The figures are india_world.json's; the shape of a measure is that of myStateModel.js, whose standing(), ends() and isLast() work on it.
import { compact, dollars, int, pct } from "../../format.js";
import { lang, pick } from "../../i18n/index.js";

// key: [name, Hindi, what it says, Hindi, the field of work it stands under]
const TEXTS = {
  population: ["Population", "जनसंख्या", "People living in the country in the middle of the year: an estimate of the United Nations. India's last census was in 2011.", "साल के बीच में देश में रहने वाले लोग: संयुक्त राष्ट्र का अनुमान। भारत की पिछली जनगणना 2011 में हुई थी।"],
  life: ["Life expectancy", "जीवन प्रत्याशा", "How many years a child born this year would live if people went on dying at the ages they do now.", "इस साल जन्मा बच्चा औसतन कितने साल जिएगा, अगर लोग आगे भी उसी उम्र में मरते रहें जिसमें आज मरते हैं।"],
  gdp: ["GDP", "GDP", "All that a country makes and does for money in a year, in the US dollars of that year.", "देश में साल भर में बनी सभी चीज़ों और सेवाओं का मूल्य, उसी साल के अमेरिकी डॉलर में।"],
  gdp_person: ["GDP per person", "प्रति व्यक्ति GDP", "The GDP shared out equally among all people. Prices are lower in India than in rich countries, so a dollar buys more here than the figure suggests.", "GDP को सभी लोगों में बराबर बांटने पर। भारत में दाम अमीर देशों से कम हैं, इसलिए यहां एक डॉलर में आंकड़े से ज़्यादा ख़रीदा जा सकता है।"],
  exports: ["Exports", "निर्यात", "Goods and services sold to other countries in a year, in US dollars.", "साल भर में दूसरे देशों को बेची गई चीज़ें और सेवाएं, अमेरिकी डॉलर में।"],
  imports: ["Imports", "आयात", "Goods and services bought from other countries in a year, in US dollars.", "साल भर में दूसरे देशों से ख़रीदी गई चीज़ें और सेवाएं, अमेरिकी डॉलर में।"],
  articles: ["Science articles", "विज्ञान के लेख", "Articles in journals of science and engineering in a year. One written in two countries is shared between them.", "साल भर में विज्ञान और इंजीनियरिंग की पत्रिकाओं में छपे लेख। दो देशों में लिखा गया लेख दोनों में बांटा गया है।"],
  internet: ["Internet users", "इंटरनेट इस्तेमाल करने वाले", "The share of people who used the internet in the last three months.", "पिछले तीन महीनों में इंटरनेट इस्तेमाल करने वाले लोगों का हिस्सा।"],
  area: ["Land area", "भूमि क्षेत्रफल", "Land without large rivers and lakes, as the countries report it to the FAO. India's whole area, with its waters, is 32.9 lakh km².", "बड़ी नदियों और झीलों के बिना ज़मीन, जैसा देश FAO को बताते हैं। पानी समेत भारत का पूरा क्षेत्रफल 32.9 लाख वर्ग किमी है।"],
  cereals: ["Cereal harvest", "अनाज की उपज", "Rice, wheat, maize, millets and other grain harvested dry in a year, in tonnes.", "साल भर में काटा गया सूखा अनाज: चावल, गेहूं, मक्का, मोटे अनाज और दूसरे, टन में।"],
};

// Names that read better than those of Intl.DisplayNames (Unicode CLDR) in a list; the World Bank's name where that knows none.
const NAMES = {
  CD: ["DR Congo", "कांगो लोकतांत्रिक गणराज्य"], CG: ["Congo", "कांगो गणराज्य"], GB: [, "ब्रिटेन"], HK: ["Hong Kong", "हांगकांग"], JG: [, "चैनल द्वीपसमूह"],
  MM: ["Myanmar", "म्यांमार"], MO: ["Macao", "मकाऊ"], PS: ["Palestine", "फ़िलिस्तीन"], TC: [, "टर्क्स और कैकोस द्वीपसमूह"], US: [, "अमेरिका"], VI: [, "अमेरिकी वर्जिन द्वीपसमूह"],
};
let intl;
export function countryName(code, given) {
  const own = NAMES[code]?.[lang() === "hi" ? 1 : 0];
  if (own) return own;
  try {
    intl ??= new Intl.DisplayNames([lang()], { type: "region", fallback: "none" });
    return intl.of(code) || given;
  } catch { return given; }
}

const LAKH = 1e5, km = (v) => (v < 100 ? +v.toFixed(1) : v >= LAKH && v < 100 * LAKH ? `${+(v / LAKH).toFixed(1)} ${pick("lakh", "लाख")}` : compact(v));
const FORMATS = {
  people: compact, usd: dollars, count: compact, share: (v) => pct(v),
  years: (v) => pick(`${v.toFixed(1)} years`, `${v.toFixed(1)} साल`),
  km2: (v) => pick(`${km(v)} km²`, `${km(v)} वर्ग किमी`),
  tonnes: (v) => pick(`${compact(v)} tonnes`, `${compact(v)} टन`),
};
/** A figure in the unit of its measure. */
export const textOf = (m, v) => (v === 0 ? (m.unit === "share" ? "0%" : int(0)) : FORMATS[m.unit](v));

/**
 * india_world.json → the measures: {key, name, about, unit, year, world, share (India's part of the world, or null), mean,
 * list: [{row: {key: the country's code, name}, value, n, tied}] from the highest down, none: [row] without a figure}.
 * n: 1 + how many countries have more. mean: every country counted once, big or small.
 */
export function measures(file) {
  const rows = file.countries.map(([key, given]) => ({ key, name: countryName(key, given) }));
  return file.measures.map((m) => {
    const [name, hi, about, aboutHi] = TEXTS[m.key], of = rows.map((row, i) => ({ row, value: m.values[i] }));
    const list = of.filter((x) => x.value != null).sort((a, b) => b.value - a.value || a.row.name.localeCompare(b.row.name, lang()));
    for (const x of list) {
      x.n = 1 + list.filter((y) => y.value > x.value).length;
      x.tied = list.filter((y) => y.value === x.value).length - 1;
    }
    const india = list.find((x) => x.row.key === "IN");
    return { key: m.key, name: pick(name, hi), about: pick(about, aboutHi), unit: m.unit, year: m.year, world: m.world, india,
      share: m.kind === "total" ? india.value / m.world : null, mean: list.reduce((a, x) => a + x.value, 0) / list.length,
      list, none: of.filter((x) => x.value == null).map((x) => x.row) };
  });
}

/** For the sentences above the table: where India is among the first ten, highest place first, and where more than half of the countries are above it. */
export const headlines = (all) => ({
  top: all.filter((m) => m.india.n <= 10).sort((a, b) => a.india.n - b.india.n),
  low: all.filter((m) => m.india.n > m.list.length / 2 + 1),
});
