// A rank in words that say which end is the good one: "3rd best of 24 districts", "3rd biggest fall of 24 districts" (issue: "rank 21 of 24" on a fall in
// stunting says nothing). No DOM, so tests/test_figures_js.py runs it in Node.
import { pick } from "../i18n/index.js";

const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
const HI = ["", "", "दूसर", "तीसर", "चौथ", "पांचव", "छठ"]; // the ending says the gender: -ा or -ी
/** "दूसरा", "51वां"; f: feminine. */
export const nthHi = (n, f) => (n < 5 || n === 6 ? HI[n] + (f ? "ी" : "ा") : n === 5 ? `पांचव${f ? "ीं" : "ां"}` : `${n}व${f ? "ीं" : "ां"}`);
const WHAT = { districts: ["districts", "ज़िलों"], states: ["states and territories", "राज्यों और प्रदेशों"] };

/** The same words for a column whose note says among how many: "12th best". */
export const shortRank = (words) => String(words || "").replace(/ of \d+ (?:districts|states and territories)$/, "").replace(/^\d+ (?:ज़िलों|राज्यों और प्रदेशों) में /, "");

/**
 * Where v stands among `values` (v is one of them; nulls are left out), or "" when there are fewer than two.
 * better: "good" (the highest is best), "bad" (the lowest is best) or else no end is the good one; change: a rise (+) or fall (−) since an older survey.
 */
export function rankWords(v, values, { better = null, change = false, what = "districts" } = {}) {
  const all = values.filter((x) => typeof x === "number" && Number.isFinite(x)), [en, hi] = WHAT[what];
  if (typeof v !== "number" || all.length < 2) return "";
  const high = 1 + all.filter((x) => x > v).length, low = 1 + all.filter((x) => x < v).length, of = all.length;
  if (change) {
    if (!v) return pick("no change", "कोई बदलाव नहीं");
    const n = v > 0 ? high : low;
    return pick(`${n === 1 ? "biggest" : `${nth(n)} biggest`} ${v > 0 ? "rise" : "fall"} of ${of} ${en}`, `${of} ${hi} में ${n === 1 ? "" : `${nthHi(n, true)} `}सबसे बड़ी ${v > 0 ? "बढ़त" : "गिरावट"}`);
  }
  const top = high <= low, n = top ? high : low;
  if (better !== "good" && better !== "bad") return pick(`${n === 1 ? "" : `${nth(n)} `}${top ? "highest" : "lowest"} of ${of} ${en}`, `${of} ${hi} में ${n === 1 ? "" : `${nthHi(n)} `}सबसे ${top ? "ज़्यादा" : "कम"}`);
  const best = top === (better === "good");
  return pick(`${n === 1 ? "" : `${nth(n)} `}${best ? "best" : "worst"} of ${of} ${en}`, best ? `${of} ${hi} में ${n === 1 ? "" : `${nthHi(n)} `}सबसे अच्छा` : n === 1 ? `${of} ${hi} में सबसे नीचे` : `${of} ${hi} में नीचे से ${nthHi(n)}`);
}
