// How far a district is above or below what two of its conditions lead one to expect: the homes with a television (a sign of means)
// and the people in towns. A straight line in both is fitted to the districts by least squares; the gap is the figure less the line.
// No DOM, so tests/test_beyond_js.py runs it in Node.
//
// The poverty index (MPI) is not one of the conditions: it counts births without care, short children and cooking fuel itself, so it
// would be compared with its own parts. Beside literacy it is also eight years newer.
import { pick } from "../../../i18n/index.js";
import { yearOf } from "./provenance.js";

export const CONDITIONS = ["tv", "urban"];
const CHANGED = (r) => r.method === "exact"; // the census's own figure, not one apportioned after the borders changed
const SURVEYED = (r, source) => { // the survey's own, not the one of the district it was carved from
  const m = source === "nfhs6_districts" ? r.nfhs6_match : r.nfhs_match;
  return m != null && m !== "parent";
};

/** good: 1 when more is better, -1 when less is; own(row, source): the figure is the district's own. Whose figure it is and of
 *  which year comes from the field (counties.json `fields`, or NFHS-6 in its place: survey6.js), see withSource(). */
export const CHECKS = [
  { id: "literacy", key: "literacy", good: 1, own: CHANGED, label: pick("Reading", "पढ़ना"), name: pick("People who can read", "पढ़-लिख सकने वाले लोग"),
    says: (year) => pick(`Districts where more people aged 7 and over could read and write in ${year} than is usual where as many homes have a television and as many people live in towns.`,
      `वे ज़िले जहां ${year} में 7 साल और उससे बड़े ज़्यादा लोग पढ़-लिख सकते थे, उतने ही टीवी वाले घरों और उतने ही शहरी लोगों वाले ज़िलों के मुक़ाबले।`),
    limit: pick("The figure is what each home told the census, without a test, for men and women together. Districts whose borders changed after 2011 are left out.",
      "यह आंकड़ा वही है जो हर घर ने जनगणना को बताया, बिना किसी जांच के, पुरुष और महिलाएं साथ में। जिन ज़िलों की सीमाएं 2011 के बाद बदलीं, वे इसमें नहीं हैं।") },
  { id: "births", key: "institutional_births", good: 1, own: SURVEYED, label: pick("Births", "जन्म"), name: pick("Babies born in a health facility", "अस्पताल या स्वास्थ्य केंद्र में जन्म"),
    says: (year) => pick(`Districts where more babies were born in a hospital or health centre (survey of ${year}) than is usual where as many homes have a television and as many people live in towns.`,
      `वे ज़िले जहां ज़्यादा बच्चों का जन्म अस्पताल या स्वास्थ्य केंद्र में हुआ (सर्वे ${year}), उतने ही टीवी वाले घरों और उतने ही शहरी लोगों वाले ज़िलों के मुक़ाबले।`),
    limit: pick("No district can pass 100%. Where nearly every birth was expected in a health facility there is no room to do better, so this list holds places where less was expected.",
      "कोई ज़िला 100% से ऊपर नहीं जा सकता। जहां लगभग हर जन्म के अस्पताल में होने की उम्मीद थी, वहां बेहतर करने की जगह ही नहीं, इसलिए इस सूची में वे जगहें हैं जहां कम की उम्मीद थी।") },
  { id: "growth", key: "stunting", good: -1, own: SURVEYED, label: pick("Children", "बच्चे"), name: pick("Children too short for their age", "उम्र के हिसाब से कम लंबे बच्चे"),
    says: (year) => pick(`Districts where fewer children under 5 were too short for their age (survey of ${year}) than is usual where as many homes have a television and as many people live in towns.`,
      `वे ज़िले जहां 5 साल से छोटे कम बच्चे उम्र के हिसाब से कम लंबे थे (सर्वे ${year}), उतने ही टीवी वाले घरों और उतने ही शहरी लोगों वाले ज़िलों के मुक़ाबले।`),
    limit: pick("The survey measured only the small children of the homes it visited, few in a thinly peopled district. A part of a gap can be chance.",
      "सर्वे ने केवल उन्हीं घरों के छोटे बच्चों को नापा जहां वह गया, और विरल आबादी वाले ज़िले में ये कम होते हैं। अंतर का कुछ हिस्सा संयोग हो सकता है।") },
  { id: "fuel", key: "clean_fuel", good: 1, own: SURVEYED, label: pick("Cooking", "रसोई"), name: pick("Homes that cook with clean fuel", "साफ़ ईंधन से खाना बनाने वाले घर"),
    says: (year) => pick(`Districts where more homes cooked with gas or electricity (survey of ${year}) than is usual where as many homes have a television and as many people live in towns.`,
      `वे ज़िले जहां ज़्यादा घरों में गैस या बिजली से खाना बनता था (सर्वे ${year}), उतने ही टीवी वाले घरों और उतने ही शहरी लोगों वाले ज़िलों के मुक़ाबले।`),
    limit: pick("The televisions were counted in 2010, the fuel nine to eleven years later. What changed in between, such as new gas connections, is part of the gap.",
      "टीवी 2010 में गिने गए, ईंधन नौ से ग्यारह साल बाद। बीच में जो बदला, जैसे गैस के नए कनेक्शन, वह भी इस अंतर में है।") },
];

/** A check with the source, the year and the words that fit the figure now in use. fields: of the districts, {key, source}. */
export function withSource(check, fields) {
  const source = fields.find((f) => f.key === check.key)?.source || "", year = yearOf({ source });
  const first = source === "nfhs6_districts" ? ` ${pick("The survey's results are still provisional.", "सर्वे के ये नतीजे अभी शुरुआती हैं।")}` : "";
  return { ...check, source, year, says: check.says(year), limit: check.limit + first };
}

/** From far below to far above what was expected. The colours stay apart for colour-blind eyes (the test measures it). */
export const CLASSES = [
  { name: pick("Far less good than expected", "उम्मीद से बहुत कम अच्छा"), color: "#a84a14" },
  { name: pick("Less good than expected", "उम्मीद से कम अच्छा"), color: "#dd9a5b" },
  { name: pick("About as expected", "उम्मीद के आसपास"), color: "#f0eadb" },
  { name: pick("Better than expected", "उम्मीद से बेहतर"), color: "#7cb4dc" },
  { name: pick("Far better than expected", "उम्मीद से बहुत बेहतर"), color: "#1d5c9c" },
];
const CUTS = [-1.5, -0.5, 0.5, 1.5]; // in usual gaps

/** The line y = b0 + b1·x1 + b2·x2 … through the points, by least squares (the normal equations, solved by elimination). */
export function leastSquares(xs, ys) {
  const X = xs.map((x) => [1, ...x]), n = X[0].length;
  const m = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => X.reduce((a, x) => a + x[i] * x[j], 0)), X.reduce((a, x, k) => a + x[i] * ys[k], 0)]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let j = i; j <= n; j++) m[r][j] -= f * m[i][j]; }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/**
 * A check (withSource) over the districts (counties.json rows as objects):
 * {of: for each district null or {actual, expected, better, cls, approx}, n, explained (0..1), usual, line, left: districts without a figure of their own}
 * better: how much better than expected (a share, above 0 is good whichever way the figure runs); usual: the usual size of a gap.
 */
export function expect(check, rows) {
  const num = Number.isFinite, conditions = (r) => CONDITIONS.map((k) => r[k]);
  const used = rows.map((r) => num(r[check.key]) && conditions(r).every(num) && check.own(r, check.source));
  const known = rows.filter((_, k) => used[k]), ys = known.map((r) => r[check.key]);
  const line = leastSquares(known.map(conditions), ys), at = (r) => Math.max(0, Math.min(1, conditions(r).reduce((a, x, i) => a + line[i + 1] * x, line[0])));
  const mean = ys.reduce((a, y) => a + y, 0) / ys.length, off = known.reduce((a, r) => a + (r[check.key] - at(r)) ** 2, 0);
  const usual = Math.sqrt(off / ys.length);
  const of = rows.map((r, k) => {
    if (!used[k]) return null;
    const actual = r[check.key], expected = at(r), better = check.good * (actual - expected);
    return { actual, expected, better, cls: CUTS.filter((c) => better / usual >= c).length, approx: r.method === "estimate" };
  });
  return { of, n: known.length, explained: 1 - off / ys.reduce((a, y) => a + (y - mean) ** 2, 0), usual, line, left: rows.length - known.length };
}

/** The districts of a result, the farthest above first: [index]. */
export const ranked = (res) => res.of.flatMap((o, k) => (o ? [k] : [])).sort((a, b) => res.of[b].better - res.of[a].better);

/** A result as a lens of five categories. county: the district of each hex (world.json). `pair`: the figures it is made of, for the
 *  credit and the citation; it also keeps the lens out of the address, where `expected` stands. */
export function gapLens(check, res, county, icon = "layers") {
  const of = res.of.map((o) => o?.cls ?? null);
  return {
    id: `cn-beyond-${check.id}`, group: "knowledge", name: `${check.name}: ${pick("better than expected?", "उम्मीद से बेहतर?")}`, icon, emoji: "❓", format: "category", scale: "linear", domain: [0, 4],
    higher_is: "neutral", unit: pick("beside what televisions and towns lead one to expect", "टीवी और शहरी लोगों से जितनी उम्मीद बनती है, उसके सामने"), source: check.source,
    description: pick("A question, not an answer: it shows where the figure is not explained, not why.", "यह एक सवाल है, जवाब नहीं: यह दिखाता है कि आंकड़ा कहां समझ में नहीं आता, यह नहीं कि क्यों।"),
    categories: CLASSES.map((c, k) => ({ id: String(k), ...c })), ramp: CLASSES.map((c) => c.color),
    pair: [{ id: check.key, name: check.name, unit: check.year, source: check.source }, { id: "tv", name: pick("Homes with a television", "टीवी वाले घर"), unit: "2010", source: "census2011_hl" },
      { id: "urban", name: pick("People in towns", "शहरों में रहने वाले"), unit: "2011", source: "census2011_pca" }],
    ofDistrict: of, values: county.map((d) => (d >= 0 ? of[d] : null)),
  };
}
