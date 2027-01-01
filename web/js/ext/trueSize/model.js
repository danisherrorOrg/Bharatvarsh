// True size: the shapes of true_size.json and what is said of two of them. No DOM, so tests/test_true_size_js.py runs it in Node.
import { int } from "../../format.js";
import { lang, pick, placeName } from "../../i18n/index.js";

const SAME = 1.07; // up to this ratio two places are "about as large as" each other
// Countries most readers can picture: among those about as large as a state, they are offered first.
const KNOWN = new Set("AFG ARE AUS AUT BEL BGD CHE CUB CZE DEU DNK EGY ESP FRA GBR GRC HUN IDN IRL IRN IRQ ISL ISR ITA JAM JPN KEN KOR LKA MEX MMR MYS NLD NOR NPL NZL OMN PAK PHL POL PRK PRT QAT SAU SGP SWE THA TUR UKR USA ZAF ZWE".split(" "));
const THE = /^(United|Netherlands|Philippines|Central African|Dominican|Gambia|Bahamas|Solomon)/; // "the Netherlands" in a sentence

/** The file's shapes, ready to draw: id → {id, en, hi, home (India or a state), km2, far, rings: [[[x, y], …], …] in km, box}. */
export function readShapes(file) {
  const out = new Map();
  for (const [home, list] of [[true, file.india], [false, file.countries]]) for (const s of list) {
    const box = [Infinity, Infinity, -Infinity, -Infinity], rings = s.rings.map((flat) => {
      const ring = [];
      for (let i = 0, x = 0, y = 0; i < flat.length; i += 2) {
        const p = [(x += flat[i]) * s.unit_km, (y += flat[i + 1]) * s.unit_km];
        ring.push(p);
        box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]);
      }
      return ring;
    });
    out.set(s.id, { id: s.id, en: s.en, hi: s.hi || null, home, km2: s.km2, far: Boolean(s.far), rings, box });
  }
  return out;
}

export const nameOf = (s) => (lang() === "hi" ? s.hi || (s.id === "IND" ? "भारत" : placeName(s.en)) : s.en);
const inText = (s) => (lang() !== "hi" && THE.test(s.en) ? `the ${s.en}` : nameOf(s));
const capital = (t) => t[0].toUpperCase() + t.slice(1);

/** An area to three digits: "about 3,43,000 km²". */
export function areaText(km2) {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(km2)) - 2);
  return pick(`${int(Math.round(km2 / step) * step)} km²`, `${int(Math.round(km2 / step) * step)} वर्ग किमी`);
}

/** How the two compare: the first one named first when they are alike, else the larger one. */
export function sentence(a, b) {
  const [big, small] = a.km2 >= b.km2 ? [a, b] : [b, a], r = big.km2 / small.km2;
  if (r < SAME) return pick(`${capital(inText(a))} is about as large as ${inText(b)}.`, `${nameOf(a)} और ${nameOf(b)} का क्षेत्रफल लगभग बराबर है।`);
  const n = r < 9.95 ? String(+r.toFixed(1)) : int(r < 99.5 ? r : +r.toPrecision(2));
  return pick(`${capital(inText(big))} is about ${n} times as large as ${inText(small)}.`, `${nameOf(big)} का क्षेत्रफल ${nameOf(small)} का लगभग ${n} गुना है।`);
}

/** What has to be known about the outline of one of them, or null. */
export function noteOf(s) {
  if (s.id === "LD") return pick("Lakshadweep's outline holds the lagoons of its islands, too. Their land alone is much smaller.", "लक्षद्वीप की सीमा में द्वीपों के लैगून भी हैं। केवल ज़मीन इससे बहुत कम है।");
  return s.far ? pick(`${capital(inText(s))} is drawn without its far-off parts.`, `${nameOf(s)} के दूर के हिस्से यहां शामिल नहीं हैं।`) : null;
}

/** The places closest to `s` in size: up to `n` countries and `m` states, the closest first of each. None more than twice as large or half. */
export function alike(shapes, s, n = 3, m = 2) {
  const off = (x) => Math.abs(Math.log(x.km2 / s.km2));
  const first = (x) => (KNOWN.has(x.id) && off(x) < Math.log(SAME) ? -1 : 0) + off(x);
  const best = (home, k) => [...shapes.values()].filter((x) => x !== s && x.home === home && off(x) <= Math.LN2).sort((x, y) => first(x) - first(y)).slice(0, k);
  return [...best(false, n), ...best(true, m)];
}

/** "RJ-DEU" → the two shapes; what is missing or unknown is filled in: Rajasthan, and what is closest to the first in size. */
export function pairOf(shapes, text) {
  const [x, y] = String(text || "").toUpperCase().split("-").map((id) => shapes.get(id));
  const a = x || shapes.get("RJ"), b = y && y !== a ? y : alike(shapes, a, 1, 1)[0] || shapes.get("GA");
  return [a, b === a ? shapes.get("RJ") : b];
}

/** A round length for the scale bar, at most `km`. */
export function roundKm(km) {
  const p = 10 ** Math.floor(Math.log10(km));
  return [5, 2, 1].find((k) => k * p <= km) * p;
}

/** px per km at which both shapes, one on the middle of the other, fill w × h. */
export const scaleFor = (a, b, w, h) => Math.min(w / Math.max(a.box[2] - a.box[0], b.box[2] - b.box[0]), h / Math.max(a.box[3] - a.box[1], b.box[3] - b.box[1]));
