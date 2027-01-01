// The sums behind "Cyclones year by year" (cyclones.js): cyclones.json (docs/DATA_CONTRACTS.md) as storms on one clock, a year's storms one
// after another without the quiet weeks between them, and where each storm is at a moment. No DOM, so tests/test_cyclones_js.py runs it in Node.

const HOUR = 3600e3;
/** The India Meteorological Department's classes by the wind of 3 minutes, knots and its own km/h: https://rsmcnewdelhi.imd.gov.in/images/pdf/faq.pdf */
export const GRADES = [
  { kt: 0, name: ["Depression, before or after", "पहले या बाद में: अवदाब"], color: "#dfe9f2", width: 2 },
  { kt: 34, kmh: "62–88", name: ["Cyclonic storm", "चक्रवाती तूफ़ान"], color: "#ffe680", width: 3 },
  { kt: 48, kmh: "89–117", name: ["Severe cyclonic storm", "गंभीर चक्रवाती तूफ़ान"], color: "#ffb52e", width: 3.8 },
  { kt: 64, kmh: "118–166", name: ["Very severe cyclonic storm", "अति गंभीर चक्रवाती तूफ़ान"], color: "#ff7a1f", width: 4.6 },
  { kt: 90, kmh: "167–221", name: ["Extremely severe cyclonic storm", "अत्यंत गंभीर चक्रवाती तूफ़ान"], color: "#ee2f36", width: 5.4 },
  { kt: 120, kmh: "222+", name: ["Super cyclonic storm", "सुपर चक्रवाती तूफ़ान"], color: "#a3139c", width: 6.2 },
];
export const gradeOf = (kt) => GRADES.findLastIndex((g) => kt >= g.kt);
/** Knots as km/h, to the nearest 5 as the weather service gives them. */
export const kmh = (kt) => Math.round((kt * 1.852) / 5) * 5;

/** The storms of the file, each with t0 and t1 (ms), its strongest point `top`, its grade, and legs: its points without the gaps. */
export function readStorms(file) {
  return file.storms.map((s) => {
    const t0 = Date.parse(s.start), legs = [[]];
    for (const p of s.points) {
      const leg = legs.at(-1);
      if (leg.length && p[0] - leg.at(-1)[0] > file.gap_h) legs.push([p]); else leg.push(p);
    }
    return { ...s, t0, t1: t0 + s.points.at(-1)[0] * HOUR, legs, top: s.points.find((p) => p[3] === s.peak_kt), grade: gradeOf(s.peak_kt) };
  });
}

/** A clock that runs only while one of the storms is alive: {hours, at(h) → ms, of(ms) → h}. */
export function clockOf(storms) {
  const spans = [];
  for (const { t0, t1 } of [...storms].sort((a, b) => a.t0 - b.t0)) {
    const last = spans.at(-1);
    if (last && t0 <= last.t1) last.t1 = Math.max(last.t1, t1); else spans.push({ t0, t1 });
  }
  let hours = 0;
  for (const s of spans) { s.from = hours; hours += (s.t1 - s.t0) / HOUR; }
  return {
    hours,
    at(h) { const s = spans.findLast((x) => h >= x.from) || spans[0]; return s ? Math.min(s.t1, s.t0 + Math.max(0, h - s.from) * HOUR) : 0; },
    of(ms) { const s = spans.findLast((x) => ms >= x.t0); return s ? s.from + Math.min(s.t1 - s.t0, ms - s.t0) / HOUR : 0; },
  };
}

/** The storm at a moment: {x, y, kt}, or null before it, after it, and while it had died down. */
export function stormAt(s, ms) {
  const h = (ms - s.t0) / HOUR;
  for (const leg of s.legs) {
    if (h < leg[0][0] || h > leg.at(-1)[0]) continue;
    const k = Math.max(1, leg.findIndex((p) => p[0] >= h)), a = leg[k - 1], b = leg[k] || a, f = b === a ? 0 : (h - a[0]) / (b[0] - a[0]);
    return { x: a[1] + (b[1] - a[1]) * f, y: a[2] + (b[2] - a[2]) * f, kt: f < 1 ? a[3] : b[3] };
  }
  return null;
}

/** The way until a moment in stretches of one grade: [{grade, pts: [[x, y], …]}]. Without a moment: all of it. */
export function trackUntil(s, ms = Infinity) {
  const h = (ms - s.t0) / HOUR, out = [];
  for (const leg of s.legs) {
    let run = null;
    for (let k = 1; k < leg.length && leg[k - 1][0] < h; k++) {
      const a = leg[k - 1], b = leg[k], f = Math.min(1, (h - a[0]) / (b[0] - a[0])), g = gradeOf(a[3]);
      if (run?.grade !== g) out.push((run = { grade: g, pts: [[a[1], a[2]]] }));
      run.pts.push([a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
    }
  }
  return out;
}

/** How far a point (map km) is from a storm's way, km. */
export function distanceTo(s, x, y) {
  let best = Infinity;
  for (const leg of s.legs) for (let k = 1; k < leg.length; k++) {
    const [, ax, ay] = leg[k - 1], [, bx, by] = leg[k], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    const f = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(ax + dx * f - x, ay + dy * f - y));
  }
  return best;
}

/** Per year of the file: {year, storms}, also the years without one. */
export function byYear(storms, first, last) {
  return Array.from({ length: last - first + 1 }, (_, i) => ({ year: first + i, storms: storms.filter((s) => s.year === first + i) }));
}

const MONTHS = [["January", "जनवरी"], ["February", "फ़रवरी"], ["March", "मार्च"], ["April", "अप्रैल"], ["May", "मई"], ["June", "जून"], ["July", "जुलाई"], ["August", "अगस्त"], ["September", "सितंबर"], ["October", "अक्टूबर"], ["November", "नवंबर"], ["December", "दिसंबर"]];
const IST = 5.5 * HOUR; // dates are the days in India
const day = (ms) => { const d = new Date(ms + IST); return [d.getUTCDate(), MONTHS[d.getUTCMonth()], d.getUTCFullYear()]; };
/** "28 October 1999". i: 0 English, 1 Hindi. */
export const dateText = (ms, i = 0) => { const [d, m, y] = day(ms); return `${d} ${m[i]} ${y}`; };
/** "25–29 October", "27 April – 3 May". */
export function spanText(s, i = 0) {
  const [d0, m0] = day(s.t0), [d1, m1] = day(s.t1);
  return m0 !== m1 ? `${d0} ${m0[i]} – ${d1} ${m1[i]}` : d0 === d1 ? `${d0} ${m0[i]}` : `${d0}–${d1} ${m0[i]}`;
}
/** A storm's name [English, Hindi]; before 2004 they had none: "Cyclone of May 1992". */
export function nameOf(s, i = 0) {
  if (s.name) return s.name[i];
  const [, m] = day(s.t0);
  return i ? `${m[1]} ${s.year} का चक्रवात` : `Cyclone of ${m[0]} ${s.year}`;
}
