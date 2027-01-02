// Number formatting, Indian style: lakh (1,00,000) and crore (1,00,00,000), Indian digit grouping, rupees.
// One convention everywhere: counts of people and workers in lakh/crore, money in ₹ (lakh crore for GDP).

import { lang, pick } from "./i18n/index.js";

// The millions switch, for readers who do not count in lakh and crore: million, billion and trillion, with 1,234,567 grouping, in counts and in
// rupees. English only, and off until somebody asks for it. The units are chosen once, as the page loads: after setMillions() reload it
// (main.js app.switchMillions does).
const MILLIONS_KEY = "bharatvarsh.millions";
let millionsOn = false;
try { millionsOn = lang() === "en" && globalThis.localStorage?.getItem(MILLIONS_KEY) === "1"; } catch { /* storage blocked: lakh and crore */ }
const WEST = millionsOn;
export const millionsShown = () => millionsOn;
export function setMillions(on) {
  millionsOn = !!on;
  try { globalThis.localStorage?.setItem(MILLIONS_KEY, millionsOn ? "1" : "0"); } catch { /* lasts for this page only */ }
}

const IN = WEST ? "en-US" : "en-IN"; // 1,234,567 or 12,34,567 grouping
const CR = pick("cr", "करोड़"), LAKH = pick("lakh", "लाख"), LAKH_CR = `${LAKH} ${CR}`;

// toFixed without trailing zeros: 2.50 → "2.5", 3.00 → "3".
function trim(x, digits) {
  const s = x.toFixed(digits);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

// Scale |n| to the first unit it reaches, round to that unit's digits, and move up a unit when the rounding reaches
// the next one (99,99,999 → "1 cr", not "100 lakh"). Whole numbers get Indian grouping ("1,688 cr"). The sign
// goes in front of everything, ₹ included ("-₹2.5 lakh").
function scaled(n, steps, prefix = "") {
  if (n == null || Number.isNaN(n)) return "–";
  const sign = n < 0 ? "-" : "";
  let a = Math.abs(n);
  for (;;) {
    const k = steps.findIndex(([base]) => a >= base);
    if (k < 0) {
      const r = Math.round(a);
      if (steps.length && r >= steps[steps.length - 1][0]) { a = r; continue; }
      return sign + prefix + r.toLocaleString(IN);
    }
    const [base, unit, digits] = steps[k];
    const d = digits(a);
    const r = Number((a / base).toFixed(d));
    if (k > 0 && r * base >= steps[k - 1][0]) { a = steps[k - 1][0]; continue; }
    const text = d === 0 ? r.toLocaleString(IN) : trim(a / base, d);
    return sign + prefix + text + " " + unit;
  }
}

const sig3 = (base) => (a) => (a / base >= 100 ? 0 : a / base >= 10 ? 1 : 2);
const MILLIONS = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"]].map(([base, unit]) => [base, unit, (a) => (a / base >= 100 ? 0 : 1)]);
const COMPACT = WEST ? MILLIONS : [
  [1e12, LAKH_CR, (a) => (a >= 1e14 ? 0 : 1)],
  [1e7, CR, (a) => (a >= 1e9 ? 0 : a >= 1e8 ? 1 : 2)],
  [1e5, LAKH, (a) => (a >= 1e6 ? 0 : 1)],
];
const MONEY = WEST ? MILLIONS : [
  [1e12, LAKH_CR, (a) => (a >= 1e14 ? 0 : 1)],
  [1e7, CR, (a) => (a >= 1e9 ? 0 : 1)],
  [1e5, LAKH, () => 1],
];
const POP = WEST ? MILLIONS : [
  [1e7, CR, (a) => (a >= 1e8 ? 1 : 2)],
  [1e5, LAKH, (a) => (a >= 1e6 ? 0 : 1)],
];

// 12 → "12", 60,432 → "60,432" (below a lakh: the full number, Indian grouping), 2.5e5 → "2.5 lakh",
// 1.84e7 → "1.84 cr", 1.688e10 → "1,688 cr", 7.6e12 → "7.6 lakh cr".
export const compact = (n) => scaled(n, COMPACT);

// Rupees, short: ₹340 lakh cr (India's GDP), ₹12.1 lakh cr, ₹9,850 cr, ₹2.3 lakh, ₹85,095. Never followed by US$, so
// it fits narrow places (table cells, axis ticks, the top bar).
export const moneyCell = (n) => scaled(n, MONEY, "₹");

// The US$ switch: money() and rupees() add "(US$…)" when it is on. One dated rate for every figure, whatever its
// year, so a US$ figure shows today's worth of a rupee amount, not its worth in the year it was measured.
// Reference rate as published on https://www.rbi.org.in/ ("INR / 1 USD : 92.3532, as at 1.00pm of December 21, 2026",
// source FBIL). To update it, copy the new rate and date from that page.
export const USD_RATE = { inr: 92.3532, date: "21 December 2026", source: "RBI reference rate (FBIL)", url: "https://www.rbi.org.in/" };
export const USD_NOTE = `US$1 = ₹${USD_RATE.inr.toFixed(2)}, ${USD_RATE.source}, ${USD_RATE.date}`;
const USD_KEY = "bharatvarsh.usd";
let usdOn = false;
try { usdOn = globalThis.localStorage?.getItem(USD_KEY) === "1"; } catch { /* private mode: rupees only */ }
export const usdShown = () => usdOn;
export function setUsdShown(on) {
  usdOn = !!on;
  try { globalThis.localStorage?.setItem(USD_KEY, usdOn ? "1" : "0"); } catch { /* lasts for this page only */ }
}
const DOLLAR = [
  [1e12, pick("trillion", "ट्रिलियन"), () => 2],
  [1e9, pick("billion", "बिलियन"), (a) => (a >= 1e11 ? 0 : 1)],
  [1e6, pick("million", "मिलियन"), (a) => (a >= 1e8 ? 0 : 1)],
];
/** A rupee amount in US dollars, short: US$3.7 trillion, US$2,004. */
export const usd = (inr) => scaled(inr == null ? null : inr / USD_RATE.inr, DOLLAR, "US$");
/** An amount that is in US dollars already (the World Bank's figures). */
export const dollars = (v) => scaled(v, DOLLAR, "US$");
const withUsd = (text, n) => (usdOn && Number.isFinite(n) ? `${text} (${usd(n)})` : text);

// Rupees, short, with US$ when the switch is on.
export const money = (n) => withUsd(moneyCell(n), n);

// Rupees in full, Indian grouping: ₹1,85,095 (with US$ when the switch is on).
export const rupees = (n) => (n == null ? "–" : withUsd("₹" + Math.round(n).toLocaleString(IN), n));
export const int = (n) => (n == null ? "–" : Math.round(n).toLocaleString(IN));
export const pct = (x, d = 1) => (x == null ? "–" : (x * 100).toFixed(d) + "%");

// Counts to three significant figures, for rankings: "8.34 lakh" next to "8.29 lakh" rather than "8.3 lakh" twice.
const COUNT3 = WEST ? MILLIONS.map(([base, unit]) => [base, unit, sig3(base)]) : [[1e12, LAKH_CR, sig3(1e12)], [1e7, CR, sig3(1e7)], [1e5, LAKH, sig3(1e5)]];
export const count3 = (n) => (Number.isFinite(n) ? scaled(n, COUNT3) : "–");

// What each yield counts, in plain words, shown beside its game name. The industries behind each are in nation.json.
const YIELD_COUNTS = {
  food: "farm workers", production: "industry workers", gold: "yearly output",
  science: "IT & finance workers", culture: "arts & service workers",
};
export const yieldCounts = (key) => YIELD_COUNTS[key] || "";

export function yieldValue(y, v) {
  return y.unit === "inr" ? moneyCell(v) : compact(v);
}

// Short population for lists and banners: "1.84 cr", "60 lakh", "4.5 lakh", "95,000".
export const popShort = (n) => scaled(n, POP);

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** A change of a share, −0.062, as percentage points: "−6.2 points". */
export const points = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)} ${pick("points", "अंक")}`;
