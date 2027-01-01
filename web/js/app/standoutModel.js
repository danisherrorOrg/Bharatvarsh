// What stands out about a district, and which others are like it: worked out from counties.json, the rain of lenses.json and the heights
// of world.json. Religion and caste are left out on purpose, of both. No DOM, so tests/test_standout_js.py runs it in Node.
import { int, pct } from "../format.js";
import { approxOf, yearOf } from "../ext/advisors/core/provenance.js";
import { pick, toHindi } from "../i18n/index.js";
import { indiaShare } from "../ui/facts.js";

const share = (v) => (v > 0 && v < 0.001 ? `<${pct(0.001)}` : pct(v, v < 0.1 || (v > 0.95 && v < 1) ? 1 : 0));
const round10 = (v) => int(Math.round(v / 10) * 10);
const part = (key) => (r) => (r[key] != null && r.employed > 0 ? r[key] / r.employed : null);
const crop = (key, en, hi, short, shortHi) => ({ key, group: "crops", high: 0.1, root: true, // less than a tenth of the fields says little
  en: (v) => `${v} of the crop area is under ${en}`, hi: (v) => `फसलों के ${v} रकबे में ${hi} है`, more: [`much ${short}`, `${shortHi} बहुत`] });

/* A figure: {key, group (the like-for-like groups of the distance), get(row) when it is no column, india: {from: a key of nation.json, mean: a column to weigh by}
   en(v, only), hi(v, only): the sentence, v written out and only "only " where the figure is low; high: it only stands out when it is high, and at least this much;
   low: false: a low one says nothing; more, less: what two like districts share, [English, Hindi]; weight: how much it is worth saying} */
export const FIGURES = [
  crop("crop_rice", "rice", "धान", "rice", "धान"), crop("crop_wheat", "wheat", "गेहूं", "wheat", "गेहूं"), crop("crop_millets", "millets", "मोटा अनाज", "millet", "मोटा अनाज"),
  crop("crop_pulses", "pulses", "दालें", "land under pulses", "दालें"), crop("crop_oilseeds", "oilseeds", "तिलहन", "land under oilseeds", "तिलहन"),
  crop("crop_cotton", "cotton", "कपास", "cotton", "कपास"), crop("crop_sugarcane", "sugarcane", "गन्ना", "sugarcane", "गन्ना"),
  { key: "forest", group: "land", root: true, en: (v, o) => `trees cover ${o}${v} of the land`, hi: (v, o) => `${o}${v} ज़मीन पर पेड़ हैं`, more: ["much tree cover", "पेड़ बहुत"], less: ["few trees", "पेड़ कम"] },
  { key: "crop", group: "land", root: true, en: (v, o) => `${o}${v} of the land is farmed`, hi: (v, o) => `${o}${v} ज़मीन पर खेती है`, more: ["much farmland", "खेत बहुत"], less: ["little farmland", "खेत कम"] },
  { key: "grass", group: "land", root: true, high: 0.1, en: (v) => `grassland covers ${v} of the land`, hi: (v) => `${v} ज़मीन घास के मैदान हैं`, more: ["much grassland", "घास के मैदान बहुत"] },
  { key: "developed", group: "land", root: true, high: 0.05, en: (v) => `${v} of the land is built up`, hi: (v) => `${v} ज़मीन पर इमारतें और सड़कें हैं`, more: ["much built-up land", "इमारतें बहुत"] },
  { key: "rain", group: "climate", fmt: round10, year: "1961–90", en: (v, o) => `${o}${v} mm of rain falls in a year`, hi: (v, o) => `साल में ${o}${v} मिमी बारिश होती है`, more: ["much rain", "बारिश बहुत"], less: ["little rain", "बारिश कम"] },
  { key: "height", group: "climate", fmt: round10, low: false, year: "", en: (v) => `the land lies ${v} m above the sea on average`, hi: (v) => `ज़मीन समुद्र तल से औसतन ${v} मी ऊपर है`, more: ["high land", "ऊंची ज़मीन"] },
  { key: "density", group: "people", fmt: int, en: (v, o) => `${o}${v} people live on each km²`, hi: (v, o) => `हर वर्ग किमी में ${o}${v} लोग रहते हैं`, more: ["crowded", "घनी आबादी"], less: ["thinly peopled", "विरल आबादी"] },
  { key: "urban", group: "people", india: { from: "urban_share" }, high: 0.4, en: (v) => `${v} of the people live in towns`, hi: (v) => `${v} लोग शहरों में रहते हैं`, more: ["many live in towns", "शहरों में बहुत लोग"] },
  { key: "literacy", group: "people", india: { from: "literacy" }, en: (v, o) => `${o}${v} of the people aged 7 and over can read and write`, hi: (v, o) => `7 साल और उससे बड़े ${o}${v} लोग पढ़-लिख सकते हैं`, more: ["many can read", "साक्षरता ज़्यादा"], less: ["fewer can read", "साक्षरता कम"] },
  { key: "sex_ratio", group: "people", fmt: int, india: { from: "sex_ratio" }, en: (v, o) => `there are ${o}${v} females for every 1,000 males`, hi: (v, o) => `हर 1,000 पुरुषों पर ${o}${v} महिलाएं हैं`, more: ["more women than elsewhere", "महिलाएं ज़्यादा"], less: ["fewer women than men", "महिलाएं कम"] },
  { key: "farm", group: "work", field: "food", get: part("food"), india: { yield: "food" }, high: 0.1, en: (v) => `${v} of the workers work in farming`, hi: (v) => `${v} कामगार खेती में हैं`, more: ["many work in farming", "खेती में बहुत कामगार"] },
  { key: "industry", group: "work", field: "production", get: part("production"), india: { yield: "production" }, high: 0.1, en: (v) => `${v} of the workers work in industry and building`, hi: (v) => `${v} कामगार उद्योग और निर्माण में हैं`, more: ["many work in industry", "उद्योग में बहुत कामगार"] },
  { key: "office", group: "work", field: "science", get: part("science"), india: { yield: "science" }, high: 0.04, en: (v) => `${v} of the workers work in IT, finance and professions`, hi: (v) => `${v} कामगार IT, वित्त और पेशेवर सेवाओं में हैं`, more: ["many work in IT and finance", "IT और वित्त में बहुत कामगार"] },
  ...[["tap_water", "have tap water", "में नल का पानी था", "homes with tap water", "नल वाले घर"], ["latrine", "had a latrine", "में शौचालय था", "homes with a latrine", "शौचालय वाले घर"],
    ["electricity", "had electric light", "में बिजली थी", "homes with electricity", "बिजली वाले घर"], ["phone", "had a phone", "में फ़ोन था", "homes with a phone", "फ़ोन वाले घर"], ["two_wheeler", "had a motorcycle or scooter", "के पास मोटरसाइकिल या स्कूटर था", "homes with a two-wheeler", "दोपहिया वाले घर"]]
    .map(([key, en, hi, short, shortHi]) => ({ key, group: "homes", india: { from: key }, weight: 0.85, en: (v, o) => `${o}${v} of the homes ${en.replace(/^have/, "had")}`, hi: (v, o) => `${o}${v} घरों ${hi}`, more: [`many ${short}`, `${shortHi} बहुत`], less: [`few ${short}`, `${shortHi} कम`] })),
  { key: "clean_fuel", group: "homes", india: { from: "clean_fuel" }, weight: 0.85, en: (v, o) => `${o}${v} of the homes cook with clean fuel`, hi: (v, o) => `${o}${v} घरों में साफ़ ईंधन से खाना बनता है`, more: ["much clean cooking fuel", "साफ़ ईंधन बहुत"], less: ["little clean cooking fuel", "साफ़ ईंधन कम"] },
  { key: "mpi_poor", group: "homes", india: { from: "mpi_poor" }, weight: 0.85, en: (v, o) => `${o}${v} of the people are poor by the multidimensional poverty index`, hi: (v, o) => `बहुआयामी ग़रीबी सूचकांक से ${o}${v} लोग ग़रीब हैं`, more: ["much poverty", "ग़रीबी ज़्यादा"], less: ["little poverty", "ग़रीबी कम"] },
];
// The languages of the northeast and the islands that the rest of the site has no Hindi for.
const LANGUAGE_HI = { Nicobarese: "निकोबारी", Wancho: "वांचो", Dimasa: "दिमासा", Thado: "थाडो", Tangkhul: "तांगखुल", Mao: "माओ", Kabui: "काबुई", Lakher: "लाखेर", Sangtam: "संगतम", Angami: "अंगामी",
  Phom: "फोम", Ao: "आओ", Konyak: "कोन्याक", Zeliang: "ज़ेलियांग", "Chakru/Chokri": "चाकरू/चोकरी", Chang: "चांग", Lotha: "लोथा" };
const RARE = 10; // a language that leads in no more districts than this stands out
const CROPPED = 10000; // hectares: below this the crops of a district are a few fields at a city's edge
const LIKE = 4, NEAR = 0.55; // districts like this one: up to four, and after the second none that is farther than this (two districts are 1 apart on average)
const SAME_STATE = 2; // of them, at most this many from one state, so that the list leaves the neighbourhood

const mean = (rows, v, by) => {
  let a = 0, n = 0;
  rows.forEach((r, k) => { const x = v(r, k), m = by(r, k); if (x != null && m != null) { a += x * m; n += m; } });
  return n ? a / n : null;
};

/** India's figure beside a district's, or null. */
function indiaOf(f, rows, value, nation) {
  const own = f.india?.from ? nation[f.india.from] ?? indiaShare(f.india.from) : null;
  if (own != null) return own;
  if (f.india?.yield) return nation.yields?.[f.india.yield] / nation.employed || null;
  if (f.key === "density") return mean(rows, value, (r) => r.land_km2);
  return mean(rows, value, (r) => (f.group === "crops" ? r.crops_area : r.land_km2));
}

/** rows: the districts (counties.json as objects, in its order), fields: its fields, nation: nation.json's nation, rain and height: a figure for each district or null. */
export function standoutModel({ rows, fields, nation, rain = [], height = [] }) {
  const field = new Map(fields.map((x) => [x.key, x]));
  const figures = FIGURES.map((f) => {
    const value = f.key === "rain" ? (r, k) => rain[k] ?? null : f.key === "height" ? (r, k) => height[k] ?? null : f.get || ((r) => r[f.key] ?? null);
    const values = rows.map((r, k) => (f.group === "crops" && !(r.crops_area >= CROPPED) ? null : value(r, k)));
    const sorted = values.filter((v) => v != null).sort((a, b) => a - b), n = sorted.length;
    const below = (v) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; sorted[m] < v ? (lo = m + 1) : (hi = m); } return lo; };
    const upTo = (v) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; sorted[m] <= v ? (lo = m + 1) : (hi = m); } return lo; };
    return { ...f, values, n, below, above: (v) => n - upTo(v), place: values.map((v) => (v == null ? null : (below(v) + upTo(v)) / 2 / n)), india: indiaOf(f, rows, value, nation) };
  });
  const first = new Map(); // the districts where a language is the biggest
  rows.forEach((r) => { if (r.language) first.set(r.language, (first.get(r.language) || 0) + 1); });

  // A figure of a district made since 2011 may be the one of the district it was carved from: that is not its own.
  const fieldOf = (f) => field.get(f.field || f.key);
  const why = (f, k) => { const x = fieldOf(f); return x ? approxOf({ ...x, key: f.field || f.key }, { level: "districts", v: rows[k] }) : null; };
  const borrowed = (f, k) => /carved/.test(why(f, k) || "");
  const year = (f, k) => f.year ?? yearOf(fieldOf(f), { v: rows[k] });

  /** What stands out about district k, the strongest first: [{key, high, score, text, year, approx}]. */
  function all(k) {
    const out = [];
    for (const f of figures) {
      const v = f.values[k];
      if (v == null || f.n < 50 || borrowed(f, k)) continue;
      const over = f.above(v), under = f.below(v), high = over <= under;
      if (high ? f.high != null && v < f.high : f.high != null || f.low === false) continue;
      const ahead = high ? over : under, times = f.india > 0 ? v / f.india : null;
      if (times != null && (high ? times <= 1 : times >= 1)) continue; // far up among the districts, and yet on the other side of India's figure
      const approx = Boolean(why(f, k)) || f.key === "rain" || f.key === "height";
      out.push({ key: f.key, high, approx, year: year(f, k), ahead, score: (Math.log2(f.n / (ahead + 1)) + (high && times > 1 ? Math.min(2, Math.log2(times) / 2) : 0)) * (f.weight ?? 1) * (approx ? 0.95 : 1),
        text: sentence(f, { v, high, ahead, times, approx, ranked: !why(f, k) }) });
    }
    const r = rows[k], spoken = first.get(r.language), name = r.top_languages?.split(";")[0].replace(/ (?:<1|\d+)%$/, "");
    if (spoken <= RARE && r.language !== "other_languages" && r.language_share >= 0.3) {
      const hi = LANGUAGE_HI[name] || toHindi(name) || name, of = first.size && rows.filter((x) => x.language).length;
      const where = spoken === 1 ? [`In no other of the ${of} districts is it the biggest.`, `${of} ज़िलों में से और किसी में यह सबसे बड़ी भाषा नहीं है।`]
        : [`It is the biggest in only ${spoken} of the ${of} districts.`, `${of} में से सिर्फ़ ${spoken} ज़िलों में यह सबसे बड़ी भाषा है।`];
      out.push({ key: "language", high: true, approx: r.method === "estimate", year: "2011", ahead: spoken - 1, score: Math.log2(of / spoken),
        text: pick(`The biggest language here is ${name}, spoken by ${r.method === "estimate" ? "about " : ""}${share(r.language_share)} of the people. ${where[0]}`, `यहां की सबसे बड़ी भाषा ${hi} है, जिसे ${r.method === "estimate" ? "क़रीब " : ""}${share(r.language_share)} लोग बोलते हैं। ${where[1]}`) });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  function sentence(f, { v, high, ahead, times, approx, ranked }) {
    const fmt = f.fmt || share, only = high ? ["", ""] : ["only ", "सिर्फ़ "], said = [pick("about ", "क़रीब "), ""][+!approx] + fmt(v), x = times >= 10 ? int(times) : times?.toFixed(1);
    const beside = times == null ? ["", ""] : high && times >= 1.5 ? [`, ${x} times India's figure (${fmt(f.india)})`, `, भारत के आंकड़े (${fmt(f.india)}) का ${x} गुना`] : [` (India: ${fmt(f.india)})`, ` (भारत: ${fmt(f.india)})`];
    const more = high ? ["more", "ज़्यादा"] : ["less", "कम"], of = Math.min(99, Math.floor((100 * (f.n - ahead)) / f.n));
    const all = f.group === "crops" ? [`${f.n} districts with crop figures`, `फसलों के आंकड़ों वाले ${f.n} ज़िलों`] : [`${f.n} districts`, `${f.n} ज़िलों`];
    const among = !ranked || ahead >= 10 ? [`That is ${high ? "more" : "less"} than in ${of} of every 100 districts.`, `हर 100 में से ${of} ज़िलों में इससे ${high ? "कम" : "ज़्यादा"} है।`]
      : ahead === 0 ? [`None of the ${all[0]} has ${more[0]}.`, `${all[1]} में से किसी में इससे ${more[1]} नहीं है।`]
        : [`Only ${ahead} of the ${all[0]} ${ahead === 1 ? "has" : "have"} ${more[0]}.`, `${all[1]} में से सिर्फ़ ${ahead} में इससे ${more[1]} है।`];
    const en = `${f.en(said, only[0])}${beside[0]}. ${among[0]}`;
    return pick(en[0].toUpperCase() + en.slice(1), `${f.hi(said, only[1])}${beside[1]}। ${among[1]}`);
  }

  // Like and unlike: the figures in groups that count the same, each group measured against how far two districts usually are apart in it.
  const groups = [...new Set(figures.map((f) => f.group))].map((id) => ({ id, list: figures.filter((f) => f.group === id) }));
  const at = (f, k) => (f.values[k] == null ? null : f.root ? Math.sqrt(f.values[k]) : f.place[k]);
  const apart = (g, a, b) => {
    let sum = 0, n = 0;
    for (const f of g.list) { const x = at(f, a), y = at(f, b); if (x != null && y != null) { sum += (x - y) ** 2; n++; } }
    return n ? sum / n : null;
  };
  for (const g of groups) {
    let sum = 0, n = 0;
    for (let a = 0; a < rows.length; a += 3) { const d = apart(g, a, (a * 7 + 101) % rows.length); if (d != null) { sum += d; n++; } }
    g.usual = sum / n || 1;
  }
  const parents = rows.map((r) => (r.census_2011 || "").split(";").filter(Boolean));
  /** The districts most like k: [{k, apart, shared: [texts]}]. Parts of one 2011 district share its figures, so they do not count as alike. */
  function like(k) {
    if (rows[k].method == null) return [];
    const found = [];
    rows.forEach((r, j) => {
      if (j === k || r.method == null || parents[j].some((c) => parents[k].includes(c))) return;
      let sum = 0, n = 0;
      for (const g of groups) { const d = apart(g, k, j); if (d != null) { sum += d / g.usual; n++; } }
      if (n >= 4) found.push({ k: j, apart: Math.sqrt(sum / n) });
    });
    found.sort((a, b) => a.apart - b.apart);
    const out = [], of = new Map();
    for (const x of found) {
      if (out.length >= 2 && x.apart > NEAR) break;
      const s = rows[x.k].state, n = of.get(s) || 0;
      if (n >= SAME_STATE) continue;
      of.set(s, n + 1);
      out.push({ ...x, shared: shared(k, x.k) });
      if (out.length === LIKE) break;
    }
    return out;
  }
  /** Up to two things in which both are far from the middle, of two groups. */
  function shared(a, b) {
    const list = figures.flatMap((f) => {
      const x = f.place[a], y = f.place[b];
      if (x == null || y == null) return [];
      const high = Math.min(x, y) >= 0.75, low = Math.max(x, y) <= 0.25;
      if (high ? !f.more || (f.high != null && Math.min(f.values[a], f.values[b]) < f.high) : !low || !f.less) return [];
      return [{ group: f.group, far: high ? Math.min(x, y) : 1 - Math.max(x, y), text: pick(...(high ? f.more : f.less)) }];
    }).sort((x, y) => y.far - x.far);
    const one = list[0], two = list.find((x) => x.group !== one.group);
    return [one, two].filter(Boolean).map((x) => x.text);
  }

  let pool = null;
  /** A district worth a visit, not one of `seen` (a Set, emptied when all have been shown): first a figure, so that not every surprise is a crop, then one of its districts. */
  function surprise(seen, random = Math.random) {
    if (!pool) {
      pool = new Map();
      rows.forEach((r, k) => { const s = r.method != null && all(k)[0]; if (s && s.ahead < 10) pool.has(s.key) ? pool.get(s.key).push(k) : pool.set(s.key, [k]); });
    }
    const left = () => [...pool.values()].map((l) => l.filter((k) => !seen.has(k))).filter((l) => l.length);
    let lists = left();
    if (!lists.length) { seen.clear(); lists = left(); }
    const any = (l) => l[Math.floor(random() * l.length)], k = any(any(lists));
    seen.add(k);
    return k;
  }
  return { figures, all, best: (k) => all(k)[0] || null, like, surprise, pool: () => { if (!pool) surprise(new Set()); return pool; } };
}
