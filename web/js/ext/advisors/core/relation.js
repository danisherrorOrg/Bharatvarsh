// How strongly two columns go together, in words (issue 43). Spearman's rank correlation: it asks only whether the places high in one are
// high in the other, so neither the shape of the link, nor one huge city, nor a logarithmic axis changes the answer. No DOM: Node tests it.
import { pick } from "../../../i18n/index.js";

/** The rank of each value, 1 the lowest; equal values share the mean of their ranks. */
function ranks(values) {
  const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), out = new Array(values.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j < order.length && order[j][0] === order[i][0]) j++;
    for (let k = i; k < j; k++) out[order[k][1]] = (i + 1 + j) / 2;
    i = j;
  }
  return out;
}
/** {r (−1 to 1, or null), n} of pairs [x, y]; a pair without one of the two is not counted. Fewer than 10 pairs, or a column of one value, have no r. */
export function relation(pairs) {
  const p = pairs.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), n = p.length;
  if (n < 10) return { r: null, n };
  const a = ranks(p.map((q) => q[0])), b = ranks(p.map((q) => q[1])), m = (n + 1) / 2;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { ab += (a[i] - m) * (b[i] - m); aa += (a[i] - m) ** 2; bb += (b[i] - m) ** 2; }
  return { r: aa && bb ? ab / Math.sqrt(aa * bb) : null, n };
}

// The scale: weak below 0.4, moderate from 0.4, strong from 0.6, very strong from 0.8; below 0.1 there is no link to speak of. The note says it, too.
const WORDS = [[0.1, "no link to speak of", "कोई ख़ास रिश्ता नहीं"], [0.4, "a weak link", "कमज़ोर रिश्ता"], [0.6, "a moderate link", "मध्यम रिश्ता"], [0.8, "a strong link", "मज़बूत रिश्ता"], [Infinity, "a very strong link", "बहुत मज़बूत रिश्ता"]];
/** "A weak link (rank correlation 0.32)", or "" where there are too few places: the same words wherever two measures meet. */
export function relationLine({ r }) {
  if (r == null) return "";
  const size = Math.abs(r), [, en, hi] = WORDS.find(([to]) => size < to), n = `${r < 0 ? "−" : ""}${size.toFixed(2)}`;
  return pick(`${en[0].toUpperCase()}${en.slice(1)} (rank correlation ${n})`, `${hi} (रैंक सहसंबंध ${n})`);
}
/** What the chart shows, in sentences: {head, text, note}. x, y: the names of the columns; what: "districts"; same: both axes are one column. */
export function relationText({ r, n }, x, y, what, same = false) {
  if (same) return { head: pick("Both axes show the same column.", "दोनों अक्षों पर एक ही कॉलम है।"), text: pick("Choose two different ones to see how they go together.", "दो अलग कॉलम चुनें और देखें कि उनका रिश्ता कैसा है।"), note: "" };
  if (r == null) return { head: pick("Too few places to tell.", "बताने के लिए जगहें कम हैं।"), text: pick(`Only ${n} ${what} have both figures, or one of them is the same everywhere.`, `दोनों आंकड़े केवल ${n} जगहों के हैं, या एक हर जगह बराबर है।`), note: "" };
  const size = Math.abs(r), [, en, hi] = WORDS.find(([to]) => size < to), none = size < 0.1;
  return {
    head: pick(`${en[0].toUpperCase()}${en.slice(1)}.`, `${hi}।`),
    text: none ? pick(`Knowing “${x}” tells you almost nothing about “${y}” in these ${n} ${what}.`, `इन ${n} जगहों में “${x}” से “${y}” का लगभग कुछ पता नहीं चलता।`)
      : pick(`Of these ${n} ${what}, those with a higher “${x}” tend to have a ${r > 0 ? "higher" : "lower"} “${y}”${size < 0.4 ? ", but with very many exceptions" : size < 0.6 ? ", with many exceptions" : size < 0.8 ? ", with some exceptions" : ""}.`,
        `इन ${n} जगहों में जहां “${x}” ज़्यादा है, वहां “${y}” अक्सर ${r > 0 ? "ज़्यादा" : "कम"} है${size < 0.4 ? ", पर अपवाद बहुत ज़्यादा हैं" : size < 0.6 ? ", पर अपवाद कई हैं" : size < 0.8 ? ", कुछ अपवादों के साथ" : ""}।`),
    note: pick(`This does not prove a cause: something else may drive both. Rank correlation ${r < 0 ? "−" : ""}${size.toFixed(2)}, on a scale from −1 to 1 (weak below 0.4, strong from 0.6).`,
      `इससे कारण साबित नहीं होता: दोनों के पीछे कोई तीसरी बात हो सकती है। रैंक सहसंबंध ${r < 0 ? "−" : ""}${size.toFixed(2)}, −1 से 1 के पैमाने पर (0.4 से कम कमज़ोर, 0.6 से ऊपर मज़बूत)।`),
  };
}
