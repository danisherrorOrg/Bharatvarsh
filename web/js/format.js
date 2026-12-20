// Number formatting, Indian style: lakh (1,00,000) and crore (1,00,00,000), Indian digit grouping, rupees.
// One convention everywhere: counts of people and workers in lakh/crore, money in ₹ (lakh crore for GDP).

const IN = "en-IN"; // 12,34,567 grouping

// toFixed without trailing zeros: 2.50 → "2.5", 3.00 → "3".
function trim(x, digits) {
  const s = x.toFixed(digits);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

// 12 → "12", 60,432 → "60,432" (below a lakh: the full number, Indian grouping), 2.5e5 → "2.5 lakh",
// 1.84e7 → "1.84 cr", 1.21e9 → "121 cr", 7.6e12 → "7.6 lakh cr".
export function compact(n) {
  if (n == null || Number.isNaN(n)) return "–";
  const a = Math.abs(n);
  if (a >= 1e12) return trim(n / 1e12, a >= 1e14 ? 0 : 1) + " lakh cr";
  if (a >= 1e7) return trim(n / 1e7, a >= 1e9 ? 0 : a >= 1e8 ? 1 : 2) + " cr";
  if (a >= 1e5) return trim(n / 1e5, a >= 1e6 ? 0 : 1) + " lakh";
  return Math.round(n).toLocaleString(IN);
}

// Rupees, short: ₹340 lakh cr (India's GDP), ₹12.1 lakh cr, ₹9,850 cr, ₹2.3 lakh, ₹85,095.
export function money(n) {
  if (n == null || Number.isNaN(n)) return "–";
  const a = Math.abs(n);
  if (a >= 1e12) return "₹" + trim(n / 1e12, a >= 1e14 ? 0 : 1) + " lakh cr";
  if (a >= 1e9) return "₹" + Math.round(n / 1e7).toLocaleString(IN) + " cr";
  if (a >= 1e7) return "₹" + trim(n / 1e7, 1) + " cr";
  if (a >= 1e5) return "₹" + trim(n / 1e5, 1) + " lakh";
  return "₹" + Math.round(n).toLocaleString(IN);
}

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
export function popShort(n) {
  if (n == null) return "–";
  if (n >= 1e7) return trim(n / 1e7, n >= 1e8 ? 1 : 2) + " cr";
  if (n >= 1e5) return trim(n / 1e5, n >= 1e6 ? 0 : 1) + " lakh";
  return Math.round(n).toLocaleString(IN);
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
