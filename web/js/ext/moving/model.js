// The sums behind "Trains through a day" (trains.js): trains.json (docs/DATA_CONTRACTS.md) as trains with a place for every minute, and which of
// them are on the way at a time of the day. No DOM, so tests/test_trains_js.py runs it in Node.

export const DAY = 1440;
/** The four groups of the file's `kinds`, in its order. */
export const KINDS = [
  { id: "fast", name: ["Rajdhani, Shatabdi, Duronto", "राजधानी, शताब्दी, दुरंतो"], color: "#ff5a4f" },
  { id: "superfast", name: ["Superfast", "सुपरफ़ास्ट"], color: "#ffc53d" },
  { id: "express", name: ["Express and mail", "एक्सप्रेस और मेल"], color: "#6fd3ff" },
  { id: "local", name: ["Passenger and local", "पैसेंजर और लोकल"], color: "#cfd8c8" },
];
/** Trains many know, by number: [English, Hindi]. Each is checked against the file by the tests. */
export const KNOWN = [
  ["15905", "Vivek Express, the longest way of all", "विवेक एक्सप्रेस, सबसे लंबा रास्ता"], ["16317", "Himsagar Express, Kanniyakumari to the Himalaya", "हिमसागर एक्सप्रेस, कन्याकुमारी से हिमालय"],
  ["12301", "Howrah Rajdhani", "हावड़ा राजधानी"], ["12951", "Mumbai Rajdhani", "मुंबई राजधानी"], ["12001", "Bhopal Shatabdi", "भोपाल शताब्दी"], ["12424", "Dibrugarh Rajdhani", "डिब्रूगढ़ राजधानी"],
  ["12123", "Deccan Queen", "डेक्कन क्वीन"], ["12137", "Punjab Mail", "पंजाब मेल"], ["12903", "Golden Temple Mail", "गोल्डन टेंपल मेल"], ["12621", "Tamil Nadu Express", "तमिलनाडु एक्सप्रेस"],
  ["12841", "Coromandel Express", "कोरोमंडल एक्सप्रेस"], ["10111", "Konkan Kanya Express", "कोंकण कन्या एक्सप्रेस"], ["56136", "Nilgiri Mountain Railway, to Ooty", "नीलगिरि पर्वतीय रेल, ऊटी तक"],
];

/** The trains of the file: {no, name, kind, km, start, length (min), at: [stations], arr, dep (minutes after its start)}, and the stations {code, name, x, y, id (Wikidata)}. */
export function readTrains(file) {
  const stations = file.stations.map(([code, name, x, y, id]) => ({ code, name, x, y, id }));
  const trains = file.trains.map(([no, name, kind, km, start, steps, runs, halts]) => {
    const n = steps.length, at = new Int32Array(n), arr = new Int32Array(n), dep = new Int32Array(n);
    for (let i = 0, s = 0, t = 0; i < n; i++) { at[i] = s += steps[i]; arr[i] = t += runs[i]; dep[i] = t += halts[i]; }
    return { no, name, kind, km, start, length: arr[n - 1], at, arr, dep };
  });
  return { stations, trains, lines: file.lines };
}

/** Where a train is t minutes after its start, written into `out`: {x, y, i: the last station it came to, halt}. Before and after: its ends. */
export function placeAt(train, stations, t, out = {}) {
  const { at, arr, dep } = train;
  let lo = 0, hi = at.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m] <= t) lo = m; else hi = m - 1; }
  const a = stations[at[lo]];
  out.i = lo;
  out.halt = t <= dep[lo] || lo === at.length - 1;
  if (out.halt) { out.x = a.x; out.y = a.y; return out; }
  const b = stations[at[lo + 1]], f = (t - dep[lo]) / (arr[lo + 1] - dep[lo]);
  out.x = a.x + (b.x - a.x) * f;
  out.y = a.y + (b.y - a.y) * f;
  return out;
}

/** Every train on the way at a minute of the day, also those that left a day or more before: each(train, minutes after its start). */
export function onTheWay(trains, minute, each) {
  for (const tr of trains) for (let t = ((minute - tr.start) % DAY + DAY) % DAY; t <= tr.length; t += DAY) each(tr, t);
}

/** How many are on the way at each step of the day: [[per kind], …]. */
export function countByTime(trains, kinds, step) {
  return Array.from({ length: DAY / step }, (_, k) => {
    const n = new Array(kinds).fill(0);
    onTheWay(trains, k * step, (tr) => { n[tr.kind]++; });
    return n;
  });
}

const two = (n) => String(n).padStart(2, "0");
/** 510 → "08:30"; the next days go round. */
export const clockText = (m) => { const t = ((Math.floor(m) % DAY) + DAY) % DAY; return `${two(Math.floor(t / 60))}:${two(t % 60)}`; };
/** "08:30" → 510, or null. */
export function readClock(v) {
  const m = /^(\d{1,2}):(\d\d)$/.exec(v);
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}
/** The minute of the day in India. */
export const nowInIndia = (ms = Date.now()) => (Math.floor(ms / 60000) + 330) % DAY;
export const lengthText = (min, i = 0) => { const h = Math.floor(min / 60), m = min % 60; return [h && `${h} ${i ? "घंटे" : "h"}`, (m || !h) && `${m} ${i ? "मिनट" : "min"}`].filter(Boolean).join(" "); };

/** The stations where a train stands, with its two ends: [{i, station, arr, dep}]. */
export const haltsOf = (train, stations) => [...train.at].map((s, i) => ({ i, station: stations[s], arr: train.arr[i], dep: train.dep[i] }))
  .filter((h, i, all) => !i || i === all.length - 1 || h.dep > h.arr);

const plain = (s) => s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim();
/** Trains by number, name, or the station they start from or go to; `hi` gives a station's name in Hindi. The faster kinds first. */
export function findTrains({ trains, stations }, text, hi = () => "", most = 30) {
  const words = plain(text).split(" ").filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const tr of trains) {
    if (words.length === 1 && /^\d+$/.test(words[0])) { if (tr.no.startsWith(words[0])) out.push(tr); continue; }
    const a = stations[tr.at[0]], b = stations[tr.at.at(-1)];
    const hay = ` ${tr.no} ${plain(`${tr.name} ${a.name} ${b.name} ${hi(a)} ${hi(b)}`)}`;
    if (words.every((w) => hay.includes(` ${w}`))) out.push(tr);
  }
  return out.sort((a, b) => a.kind - b.kind || a.start - b.start).slice(0, most);
}
