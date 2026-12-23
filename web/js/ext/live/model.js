// The pure part of the live weather and air (no DOM, no fetch; tests/test_live_js.py runs it in Node): India's AQI from
// pollutant values, the 2-hour rule, reading Open-Meteo's answers, the call budget, and which city colours which hex.
// See docs/DATA_CONTRACTS.md "Live data".

/** A value is shown only while its time is at most this old (TODO.md Phase 12). */
export const MAX_AGE_MS = 2 * 3600e3;

/** True when a record has a time no more than 2 hours ago (or a few minutes ahead: a model step starting soon). */
export function isFresh(rec, now) {
  return rec != null && Number.isFinite(rec.time) && now - rec.time <= MAX_AGE_MS && rec.time - now <= 15 * 60e3;
}

// --- India's National Air Quality Index ----------------------------------------------------------------------------
// CPCB, "National Ambient Air Quality Status & Trends 2019", section 8.5, p. 83 (from the Central Pollution Control
// Board's National AQI of 2014): https://static.pib.gov.in/WriteReadData/userfiles/NAAQS.pdf
// The upper concentration of the Good, Satisfactory, Moderately polluted, Poor and Very poor bands; above the last is
// Severe. PM10, PM2.5, NO2, SO2: 24-hour means; O3, CO: 8-hour means; all μg/m³ except CO in mg/m³. CPCB lists
// O3's Very poor band (209–748) as one-hour values; it is used here as published. NH3 and Pb are not in Open-Meteo.
export const NAQI_BANDS = {
  pm10: [50, 100, 250, 350, 430],
  pm25: [30, 60, 90, 120, 250],
  no2: [40, 80, 180, 280, 400],
  o3: [50, 100, 168, 208, 748],
  co: [1.0, 2.0, 10, 17, 34],
  so2: [40, 80, 380, 800, 1600],
};
const INDEX_TOPS = [50, 100, 200, 300, 400];

/**
 * The sub-index of one pollutant: linear inside its band, from the top of the band below (CPCB's
 * I = (I_hi − I_lo)/(B_hi − B_lo) × (C − B_lo) + I_lo, with the bands joined end to end). Above the Very poor band it
 * is 401 (Severe; CPCB gives no upper concentration to scale it by). Null when the value is missing.
 */
export function subIndex(pollutant, c) {
  const bands = NAQI_BANDS[pollutant];
  if (!bands || c == null || !Number.isFinite(c) || c < 0) return null;
  let lo = 0, ilo = 0;
  for (let k = 0; k < bands.length; k++) {
    if (c <= bands[k]) return Math.round(ilo + ((c - lo) / (bands[k] - lo)) * (INDEX_TOPS[k] - ilo));
    lo = bands[k];
    ilo = INDEX_TOPS[k];
  }
  return 401;
}

/** The AQI category 0 Good … 5 Severe of an AQI value. */
export function aqiCategory(aqi) {
  if (aqi == null) return null;
  const k = INDEX_TOPS.findIndex((top) => aqi <= top);
  return k < 0 ? 5 : k;
}

/**
 * India's AQI from pollutant means {pm25, pm10, no2, so2, o3, co} (co in mg/m³): the highest sub-index, or null when
 * fewer than 3 pollutants have values or neither PM2.5 nor PM10 has one (CPCB's minimum).
 */
export function naqi(means) {
  const subs = Object.keys(NAQI_BANDS)
    .map((p) => [p, subIndex(p, means?.[p])])
    .filter(([, s]) => s != null);
  if (subs.length < 3 || !subs.some(([p]) => p === "pm25" || p === "pm10")) return null;
  const [dominant, aqi] = subs.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { aqi, above: aqi > 400, category: aqiCategory(aqi), dominant, pollutants: subs.length };
}

/** Mean of the last `hours` values of `series` up to index `end` (inclusive), or null if fewer than `need` exist. */
function meanBack(series, end, hours, need) {
  if (!Array.isArray(series) || end < 0) return null;
  let sum = 0, n = 0;
  for (let i = Math.max(0, end - hours + 1); i <= end; i++) {
    const v = series[i];
    if (v != null && Number.isFinite(v)) { sum += v; n++; }
  }
  return n >= need ? sum / n : null;
}

/**
 * The means the AQI needs, from Open-Meteo's hourly air values (unixtime seconds) ending at hour `t` (seconds).
 * A 24-hour mean needs 16 of its hours, as CPCB asks; an 8-hour mean 6 of 8 (the same share, rounded up).
 */
export function airMeans(hourly, t) {
  const end = hourly?.time?.lastIndexOf(t) ?? -1;
  if (end < 0) return null;
  const day = (k) => meanBack(hourly[k], end, 24, 16);
  const eight = (k) => meanBack(hourly[k], end, 8, 6);
  const co = eight("carbon_monoxide");
  return {
    pm25: day("pm2_5"), pm10: day("pm10"), no2: day("nitrogen_dioxide"), so2: day("sulphur_dioxide"),
    o3: eight("ozone"), co: co == null ? null : co / 1000, // μg/m³ → mg/m³
  };
}

// --- Open-Meteo's answers ------------------------------------------------------------------------------------------
// https://open-meteo.com/en/docs and https://open-meteo.com/en/docs/air-quality-api. With several locations the
// answer is a list in the order asked; with one it is a single object. timeformat=unixtime gives seconds.

export const WEATHER_VARS = ["temperature_2m", "apparent_temperature", "relative_humidity_2m", "precipitation",
  "wind_speed_10m", "wind_direction_10m"];
export const AIR_CURRENT = ["pm2_5", "pm10"];
export const AIR_HOURLY = ["pm2_5", "pm10", "nitrogen_dioxide", "sulphur_dioxide", "ozone", "carbon_monoxide"];

const num = (v) => (v == null || !Number.isFinite(v) ? null : v);

/** Open-Meteo request URLs for a list of {lat, lon}. */
export function weatherUrl(points) {
  return "https://api.open-meteo.com/v1/forecast?" + coords(points) +
    `&current=${WEATHER_VARS.join(",")}&timeformat=unixtime&timezone=GMT`;
}
export function airUrl(points) {
  return "https://air-quality-api.open-meteo.com/v1/air-quality?" + coords(points) +
    `&current=${AIR_CURRENT.join(",")}&hourly=${AIR_HOURLY.join(",")}&past_hours=24&forecast_hours=1&timeformat=unixtime&timezone=GMT`;
}
/** The rain of the next 7 days at one place; days are Indian days (docs/DATA_CONTRACTS.md "Live data"). */
export function forecastUrl(point) {
  return "https://api.open-meteo.com/v1/forecast?" + coords([point]) +
    "&daily=precipitation_sum,precipitation_probability_max&forecast_days=7&timeformat=unixtime&timezone=Asia%2FKolkata";
}
/** [{time (ms, the day's start in India), mm, chance (%)}] of a forecast answer, or null. */
export function parseForecast(item) {
  const d = item?.daily;
  if (!Array.isArray(d?.time) || !d.time.length || !d.time.every(Number.isFinite)) return null;
  const days = d.time.map((t, i) => ({ time: t * 1000, mm: num(d.precipitation_sum?.[i]), chance: num(d.precipitation_probability_max?.[i]) }));
  return days.some((x) => x.mm != null) ? days : null;
}
function coords(points) {
  return `latitude=${points.map((p) => p.lat.toFixed(3)).join(",")}&longitude=${points.map((p) => p.lon.toFixed(3)).join(",")}`;
}

/** The answer as a list of `n` items (null where one is missing). */
export function answerList(json, n) {
  const list = Array.isArray(json) ? json : json && typeof json === "object" ? [json] : [];
  return Array.from({ length: n }, (_, i) => list[i] ?? null);
}

/** A weather record (docs/DATA_CONTRACTS.md) from one location of the answer, or null. */
export function parseWeather(item) {
  const c = item?.current;
  if (!c || !Number.isFinite(c.time)) return null;
  return {
    time: c.time * 1000, interval: num(c.interval),
    temp: num(c.temperature_2m), feels: num(c.apparent_temperature), humidity: num(c.relative_humidity_2m),
    precip: num(c.precipitation), wind: num(c.wind_speed_10m), wind_dir: num(c.wind_direction_10m),
  };
}

/** An air record from one location of the answer, with India's AQI from its hourly values, or null. */
export function parseAir(item) {
  const c = item?.current;
  if (!c || !Number.isFinite(c.time)) return null;
  const q = naqi(airMeans(item.hourly, c.time));
  return {
    time: c.time * 1000, interval: num(c.interval), pm25: num(c.pm2_5), pm10: num(c.pm10),
    aqi: q?.aqi ?? null, above: q?.above ?? false, category: q?.category ?? null,
    dominant: q?.dominant ?? null, pollutants: q?.pollutants ?? 0,
  };
}

// --- the call budget -----------------------------------------------------------------------------------------------
// Open-Meteo's free use: under 10,000 calls a day, 5,000 an hour and 600 a minute, non-commercial, per IP address
// (https://open-meteo.com/en/terms). Each location in a request counts as one call (X-RateLimit-Cost of a two-city
// request: 2.0, checked 2026-12-22). The budget stays below those limits, as another tab may share the address.
export const LIMITS = { minute: 500, hour: 4000, day: 8000 };
const SPANS = { minute: 60e3, hour: 3600e3, day: 86400e3 };

/**
 * A call counter kept in `store` ({get() → string | null, set(string)}, e.g. over localStorage) as [[ms, cost], …].
 * `room(now)` = how many calls can be made now; `spend(cost, now)` records some; `pause(until)` stops all calls
 * until a time (after a 429 answer).
 */
export function createBudget(store, limits = LIMITS) {
  const read = () => {
    try {
      const v = JSON.parse(store.get() || "null");
      return v && Array.isArray(v.calls) ? v : { calls: [], pausedUntil: 0 };
    } catch {
      return { calls: [], pausedUntil: 0 };
    }
  };
  const write = (v) => { try { store.set(JSON.stringify(v)); } catch { /* storage full or off: count in memory only */ } };
  let mem = read();
  const load = (now) => {
    const v = read();
    if (v.calls.length || v.pausedUntil) mem = v;
    mem.calls = mem.calls.filter(([t]) => now - t < SPANS.day && t <= now + 60e3); // drop times ahead of the clock
    if (mem.pausedUntil > now + SPANS.hour) mem.pausedUntil = 0; // no pause is ever that long: the clock changed
    return mem;
  };
  return {
    room(now) {
      const v = load(now);
      if (now < (v.pausedUntil || 0)) return 0;
      let room = Infinity;
      for (const [k, span] of Object.entries(SPANS)) {
        const used = v.calls.reduce((s, [t, c]) => (now - t < span ? s + c : s), 0);
        room = Math.min(room, limits[k] - used);
      }
      return Math.max(0, room);
    },
    /** How long until `cost` calls fit in the minute's limit, in ms: 0 now, null when the hour, the day or a pause forbids them. */
    wait(cost, now) {
      const v = load(now);
      if (now < (v.pausedUntil || 0) || cost > limits.minute) return null;
      const within = (span) => v.calls.filter(([t]) => now - t < span);
      for (const k of ["hour", "day"]) if (within(SPANS[k]).reduce((s, c) => s + c[1], 0) + cost > limits[k]) return null;
      let used = 0;
      for (const [t, c] of within(SPANS.minute).sort((a, b) => b[0] - a[0])) {
        used += c;
        if (used + cost > limits.minute) return Math.max(1, t + SPANS.minute - now);
      }
      return 0;
    },
    spend(cost, now) {
      const v = load(now);
      v.calls.push([now, cost]);
      write(v);
    },
    pause(until) {
      const v = load(Date.now());
      v.pausedUntil = Math.max(v.pausedUntil || 0, until);
      write(v);
    },
  };
}

/** `list` in runs of at most `n`. */
export function chunks(list, n) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

// --- map ------------------------------------------------------------------------------------------------------------

const RAD = Math.PI / 180;
const RE = 6371.0088; // pipeline/core/geo.py R_EARTH_KM

/** Map km → {lon, lat}, for world.json `projection` (the inverse in pipeline/core/geo.py MapProjection). */
export function unproject(p, x, y) {
  const { lat1, lat2, lat0, lon0 } = p.albers;
  const p1 = lat1 * RAD, p2 = lat2 * RAD, p0 = lat0 * RAD;
  const n = (Math.sin(p1) + Math.sin(p2)) / 2;
  const c = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1);
  const rho0 = (RE * Math.sqrt(c - 2 * n * Math.sin(p0))) / n;
  const X = x + p.min_x - p.margin, Y = p.max_y + p.margin - y;
  const dy = rho0 - Y, rho = Math.hypot(X, dy);
  const s = (c - ((rho * n) / RE) ** 2) / (2 * n);
  return { lon: lon0 + Math.atan2(X, dy) / n / RAD, lat: Math.asin(Math.max(-1, Math.min(1, s))) / RAD };
}

/** The other way: a longitude and latitude → {x, y} in map km. */
export function project(p, lon, lat) {
  const { lat1, lat2, lat0, lon0 } = p.albers;
  const n = (Math.sin(lat1 * RAD) + Math.sin(lat2 * RAD)) / 2;
  const c = Math.cos(lat1 * RAD) ** 2 + 2 * n * Math.sin(lat1 * RAD);
  const rho = (RE * Math.sqrt(c - 2 * n * Math.sin(lat * RAD))) / n, rho0 = (RE * Math.sqrt(c - 2 * n * Math.sin(lat0 * RAD))) / n;
  const a = n * (lon - lon0) * RAD;
  return { x: rho * Math.sin(a) - p.min_x + p.margin, y: p.max_y + p.margin - (rho0 - rho * Math.cos(a)) };
}

/**
 * For each of `count` cells (centre at center(i) → [x, y] km, `land(i)` true), the index in `points` ({x, y} km) of the
 * nearest one within `radius` km, else -1.
 */
export function nearestWithin(count, center, land, points, radius) {
  const out = new Int32Array(count).fill(-1);
  const r2 = radius * radius;
  for (let i = 0; i < count; i++) {
    if (!land(i)) continue;
    const [x, y] = center(i);
    let best = r2, k = -1;
    for (let j = 0; j < points.length; j++) {
      const dx = points[j].x - x, dy = points[j].y - y, d = dx * dx + dy * dy;
      if (d <= best) { best = d; k = j; }
    }
    out[i] = k;
  }
  return out;
}

// --- words ----------------------------------------------------------------------------------------------------------

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
/** "SW" for a wind from 225°. */
export function compass(deg) {
  return deg == null ? null : COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** "14:15 IST" */
export function timeIST(ms) {
  return new Date(ms).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }) + " IST";
}

/** "12 min ago", "1 h 5 min ago", "just now", "in 5 min" */
export function ago(ms, now) {
  const m = Math.round((now - ms) / 60e3);
  if (m < 0) return `in ${-m} min`;
  if (m < 1) return "just now";
  return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""} ago`;
}
