// Number formatting for the advisor kit, built on web/js/format.js.
// Formats follow lenses.json / counties.json: int | inr | pct (0..1 fraction) | float | minutes | years | km2 | text,
// plus a few of our own: money (compact ₹), signed (signed %), lq (×1.23), mw, count, ratio (×4.2).
import { compact, count3, int, money, moneyCell, pct, points, rupees } from "../../../format.js";
import { fin } from "./util.js";
import { pick } from "../../../i18n/index.js";

export { compact, count3, int, money, moneyCell, pct, rupees };

const KM2 = pick("km²", "वर्ग किमी");
export const signedPct = (g, d = 1) => (fin(g) ? `${g >= 0 ? "+" : "−"}${Math.abs(g * 100).toFixed(d)}%` : "–");

export const mw = (v) => (fin(v) ? (Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(v >= 1e5 ? 0 : 1)} GW` : `${int(v)} MW`) : "–");

/** Full-ish text for a value in a given format (tables, tooltips). */
export function fmtValue(format, v, unit) {
  if (format === "text") return v == null || v === "" ? "–" : String(v);
  if (!fin(v)) return "–";
  switch (format) {
    case "int": case "count": return Math.abs(v) >= 1e6 ? count3(v) : int(v);
    case "inr": case "money": return Math.abs(v) >= 1e6 ? money(v) : rupees(v);
    case "pct": return pct(v);
    case "signed": return signedPct(v);
    case "points": return points(v);
    case "lq": return `×${v.toFixed(2)}`;
    case "ratio": return `×${v.toFixed(1)}`;
    case "minutes": return `${v.toFixed(1)} ${pick("min", "मिनट")}`;
    case "years": return `${v.toFixed(1)} ${pick("yrs", "साल")}`;
    case "km2": return `${int(v)} ${KM2}`;
    case "mw": return mw(v);
    case "float": if (unit === "km") return `${Math.abs(v) >= 10 ? int(v) : +v.toFixed(1)} ${pick("km", "किमी")}`;
      return Math.abs(v) >= 100 ? int(v) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
    default:
      if (unit === "MW") return mw(v);
      return Math.abs(v) >= 1e4 ? count3(v) : Math.abs(v) >= 100 ? int(v) : v.toFixed(2);
  }
}

/** Compact text for a table cell, so numbers fit narrow columns: ₹1.2 lakh, 94 lakh, +2.1%, 12.3%, 4,210 km². */
export function fmtCell(format, v, unit) {
  if (format === "text") return v == null || v === "" ? "–" : String(v);
  if (!fin(v)) return "–";
  const a = Math.abs(v);
  switch (format) {
    case "int": case "count": return a >= 1e5 ? count3(v) : int(v);
    case "inr": case "money": return moneyCell(v);
    case "km2": return a >= 1e5 ? `${count3(v)} ${KM2}` : `${int(v)} ${KM2}`;
    case "float": return a >= 1e4 ? count3(v) : fmtValue(format, v, unit);
    default: return fmtValue(format, v, unit);
  }
}

/** Short text for axis ticks and chips. */
export function fmtShort(format, v) {
  if (!fin(v)) return "–";
  switch (format) {
    case "inr": case "money": return moneyCell(v);
    case "pct": return `${+(v * 100).toFixed(Math.abs(v) < 0.1 && v !== 0 ? 1 : 0)}%`;
    case "signed": return `${v > 0 ? "+" : v < 0 ? "−" : ""}${+Math.abs(v * 100).toFixed(1)}%`;
    case "points": return `${v > 0 ? "+" : v < 0 ? "−" : ""}${+Math.abs(v * 100).toFixed(1)}`;
    case "lq": case "ratio": return `×${+v.toFixed(1)}`;
    case "mw": return mw(v);
    case "minutes": case "years": return String(+v.toFixed(0));
    default: return Math.abs(v) >= 1000 ? compact(v) : String(+v.toPrecision(3));
  }
}

const unitOf = (u) => (!u ? 1 : u.startsWith("lakhcr") ? 1e12 : u.startsWith("cr") ? 1e7 : u.startsWith("l") ? 1e5 : { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[u]);

/** Parse "2 lakh", "1.5 cr", "₹3 lakh cr", "250k", "12%", "-3%" into a number in the field's units (pct → fraction). */
export function parseNum(text, format) {
  if (text == null) return null;
  let s = String(text).trim().replace(/[,₹\s]/g, "").replace(/^−/, "-");
  if (!s) return null;
  let isPct = false;
  if (s.endsWith("%")) { isPct = true; s = s.slice(0, -1); }
  const m = /^(-?\d*\.?\d+)(lakhcrores?|lakhcr|crores?|cr|lakhs?|l|[kmbt])?$/i.exec(s);
  if (!m) return null;
  let v = parseFloat(m[1]) * unitOf((m[2] || "").toLowerCase());
  if (format === "points") v /= 100; // typed as points: "-5"
  if ((format === "pct" || format === "signed") && (isPct || Math.abs(v) > 1)) v /= 100;
  return v;
}
