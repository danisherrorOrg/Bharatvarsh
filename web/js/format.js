// Number formatting, Indian style: lakh (1,00,000) and crore (1,00,00,000), Indian digit grouping, rupees.
// One convention everywhere: counts of people and workers in lakh/crore, money in ₹ (lakh crore for GDP).

const IN = "en-IN"; // 12,34,567 grouping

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

const COMPACT = [
  [1e12, "lakh cr", (a) => (a >= 1e14 ? 0 : 1)],
  [1e7, "cr", (a) => (a >= 1e9 ? 0 : a >= 1e8 ? 1 : 2)],
  [1e5, "lakh", (a) => (a >= 1e6 ? 0 : 1)],
];
const MONEY = [
  [1e12, "lakh cr", (a) => (a >= 1e14 ? 0 : 1)],
  [1e7, "cr", (a) => (a >= 1e9 ? 0 : 1)],
  [1e5, "lakh", () => 1],
];
const POP = [
  [1e7, "cr", (a) => (a >= 1e8 ? 1 : 2)],
  [1e5, "lakh", (a) => (a >= 1e6 ? 0 : 1)],
];

// 12 → "12", 60,432 → "60,432" (below a lakh: the full number, Indian grouping), 2.5e5 → "2.5 lakh",
// 1.84e7 → "1.84 cr", 1.688e10 → "1,688 cr", 7.6e12 → "7.6 lakh cr".
export const compact = (n) => scaled(n, COMPACT);

// Rupees, short: ₹340 lakh cr (India's GDP), ₹12.1 lakh cr, ₹9,850 cr, ₹2.3 lakh, ₹85,095.
export const money = (n) => scaled(n, MONEY, "₹");

// Rupees in full, Indian grouping: ₹1,85,095.
export const rupees = (n) => (n == null ? "–" : "₹" + Math.round(n).toLocaleString(IN));
// Kept for the US-era panels (incomes, rents) until Phase 7 rewrites them; they show rupees now.
export const dollars = rupees;
export const int = (n) => (n == null ? "–" : Math.round(n).toLocaleString(IN));
export const pct = (x, d = 1) => (x == null ? "–" : (x * 100).toFixed(d) + "%");

export function yieldValue(y, v) {
  return y.unit === "inr" || y.unit === "usd" ? money(v) : compact(v);
}

// Short population for lists and banners: "1.84 cr", "60 lakh", "4.5 lakh", "95,000".
export const popShort = (n) => scaled(n, POP);

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
