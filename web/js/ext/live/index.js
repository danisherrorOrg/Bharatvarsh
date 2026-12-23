// Live: the weather and air of each city now, from Open-Meteo (docs/DATA_CONTRACTS.md "Live data"). The visitor's
// browser asks for them while the map is open, so Open-Meteo sees the visitor's IP address (said in the Help and the
// README). Nothing is built into web/data.
//
// When it asks: one city (2 calls) when its tooltip stays up for a moment or its panel opens; every city, 100 at a time,
// while a live lens is on. A city is asked again once its value is 30 min (weather) or 60 min (air) old, and never
// twice within 10 min. The calls are counted against Open-Meteo's free limits (model.js createBudget). Every minute the
// shown values are checked again: one older than 2 hours turns into "no live data".
import { esc } from "../../format.js";
import { pick } from "../../i18n/index.js";
import { AQI_CATEGORIES } from "../../live.js";
import {
  isFresh, weatherUrl, airUrl, forecastUrl, parseForecast, answerList, parseWeather, parseAir, createBudget, chunks, unproject, nearestWithin,
  compass, timeIST, ago,
} from "./model.js";

const CACHE_KEY = "bharatvarsh.live.cache";
const CALLS_KEY = "bharatvarsh.live.calls";
const REFETCH = { weather: 30 * 60e3, air: 60 * 60e3 }; // ask again once the value is this old
const RETRY = 10 * 60e3; // never ask for the same city twice within this
const BATCH = 100; // locations per request
const RADIUS_KM = 50; // a hex takes the value of the nearest city within this
const HOVER_MS = 400; // a tooltip must stay on one city this long before it asks
const TIMEOUT_MS = 20e3;
const CREDIT = `Data by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> and CAMS
  (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)`;
const POLLUTANT = { pm25: "PM2.5", pm10: "PM10", no2: "NO₂", so2: "SO₂", o3: "O₃", co: "CO" };
const KINDS = ["weather", "air"];

const storage = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode or full: memory only */ } },
};

export async function install(app) {
  const cities = app.data.cities || [];
  const projection = app.data.world?.projection;
  if (!cities.length || !projection?.albers) return;
  const points = cities.map((c) => unproject(projection, c.x, c.y));
  const indexOf = new Map(cities.map((c, i) => [c.id, i]));
  const lenses = { weather: app.lensById.get("live_temperature"), air: app.lensById.get("live_aqi") };
  const budget = createBudget({ get: () => storage.get(CALLS_KEY), set: (v) => storage.set(CALLS_KEY, v) });
  const busy = { weather: new Set(), air: new Set() }; // city indices being asked for
  const waiting = { weather: false, air: false }; // held back by the limit of calls a minute
  let lastError = { weather: null, air: null }; // why the last request failed, for the lens note
  const recs = loadCache();
  injectCss();

  // --- records ---------------------------------------------------------------------------------------------------
  function loadCache() {
    const out = new Array(cities.length).fill(null);
    try {
      const saved = JSON.parse(storage.get(CACHE_KEY) || "{}");
      const now = Date.now();
      for (const [id, r] of Object.entries(saved)) {
        const i = indexOf.get(id);
        if (i == null || !r) continue;
        for (const k of KINDS) if (r[k] && !isFresh(r[k], now)) r[k] = null; // never keep what can't be shown
        out[i] = r;
      }
    } catch { /* a broken cache is an empty one */ }
    return out;
  }
  function saveCache() {
    const obj = {};
    recs.forEach((r, i) => { if (r) obj[cities[i].id] = r; });
    storage.set(CACHE_KEY, JSON.stringify(obj));
  }
  const rec = (i) => (recs[i] ||= {});
  const fresh = (i, kind, now = Date.now()) => (isFresh(recs[i]?.[kind], now) ? recs[i][kind] : null);

  function due(i, kind, now) {
    if (busy[kind].has(i)) return false;
    const r = recs[i];
    const since = now - (r?.[`${kind}At`] ?? 0);
    if (since >= 0 && since < RETRY) return false; // (a time ahead of the clock, after the clock was changed, is ignored)
    const v = r?.[kind];
    return !isFresh(v, now) || now - v.time > REFETCH[kind];
  }

  // --- requests --------------------------------------------------------------------------------------------------
  async function ask(kind, list) {
    list.forEach((i) => busy[kind].add(i)); // also those that wait: nothing asks for them twice
    try {
      await askBatches(kind, list);
    } finally {
      list.forEach((i) => busy[kind].delete(i));
      changed();
    }
  }

  async function askBatches(kind, list) {
    for (const batch of chunks(list, BATCH)) {
      // The other live lens may have used the minute's calls: wait for the minute to pass and go on.
      for (let ms; (ms = budget.wait(batch.length, Date.now())) > 0;) {
        waiting[kind] = true;
        changed();
        await new Promise((r) => setTimeout(r, ms + 250));
      }
      waiting[kind] = false;
      const now = Date.now();
      if (document.hidden) return;
      if (budget.room(now) < batch.length) {
        lastError[kind] = "the map has used its share of Open-Meteo's free calls for now";
        batch.forEach((i) => Object.assign(rec(i), { [`${kind}At`]: now, [`${kind}Failed`]: true }));
        changed();
        return;
      }
      changed();
      budget.spend(batch.length, now); // Open-Meteo counts every location as one call, answered or not
      let items = null;
      try {
        const pts = batch.map((i) => points[i]);
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
        const res = await fetch(kind === "weather" ? weatherUrl(pts) : airUrl(pts), { signal: ctl.signal });
        clearTimeout(timer);
        watchLimits(res);
        if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}`);
        items = answerList(await res.json(), batch.length);
        lastError[kind] = null;
      } catch (err) {
        lastError[kind] = err.name === "AbortError" ? "Open-Meteo did not answer in time" : String(err.message || err);
        console.warn(`live ${kind}:`, lastError[kind]);
      }
      const at = Date.now();
      batch.forEach((i, k) => {
        busy[kind].delete(i);
        const v = items ? (kind === "weather" ? parseWeather(items[k]) : parseAir(items[k])) : null;
        const r = rec(i);
        r[`${kind}At`] = at;
        r[`${kind}Failed`] = !v;
        if (v) r[kind] = v;
      });
      saveCache();
      changed();
    }
  }

  // Open-Meteo's own count (https://open-meteo.com/en/pricing: X-RateLimit-* headers): stop before it runs out.
  function watchLimits(res) {
    const h = (k) => { const v = parseFloat(res.headers.get(k)); return Number.isFinite(v) ? v : null; };
    const reset = h("x-ratelimit-reset"), remaining = h("x-ratelimit-remaining"), after = h("retry-after");
    if (res.status === 429) budget.pause(Date.now() + (after != null ? after * 1000 : reset != null ? Math.max(0, reset * 1000 - Date.now()) : 0) + 60e3);
    else if (remaining != null && remaining < BATCH && reset != null) budget.pause(reset * 1000);
  }

  function askFor(kind, indices) {
    const now = Date.now();
    const list = indices.filter((i) => due(i, kind, now));
    if (list.length) ask(kind, list);
  }
  const askCity = (i) => KINDS.forEach((k) => askFor(k, [i]));

  // --- what to show ----------------------------------------------------------------------------------------------
  const deg = (v) => (v == null ? "–" : `${v.toFixed(Math.abs(v) < 10 ? 1 : 0)}°`);
  const aqiText = (a) => (a.aqi == null ? "–" : a.above ? "401+" : String(a.aqi));
  const dot = (cat) => (cat == null ? "" : `<i class="live-dot" style="background:${AQI_CATEGORIES[cat].color}"></i>`);
  // Not asked yet (the tooltip asks after a moment) or being asked: "fetching…"; asked and nothing fresh: "no live data".
  const state = (i, kind) => (busy[kind].has(i) || recs[i]?.[`${kind}At`] == null ? "fetching…" : "no live data");

  function tooltipHtml(city) {
    const i = indexOf.get(city.id);
    if (i == null) return "";
    wantCity(i);
    const now = Date.now();
    const w = fresh(i, "weather", now), a = fresh(i, "air", now);
    const parts = [];
    parts.push(w
      ? `🌡️ <b>${deg(w.temp)}C</b> <span class="muted">feels ${deg(w.feels)} · humidity ${w.humidity ?? "–"}% · ${timeIST(w.time)}</span>`
      : `<span class="muted">🌡️ Weather now: ${state(i, "weather")}</span>`);
    parts.push(a && a.aqi != null
      ? `${dot(a.category)}<b>AQI ${aqiText(a)}</b> ${esc(AQI_CATEGORIES[a.category].name)} <span class="muted">· PM2.5 ${a.pm25 == null ? "–" : Math.round(a.pm25)} · ${timeIST(a.time)}</span>`
      : `<span class="muted">🌫️ Air now: ${state(i, "air")}</span>`);
    return parts.join("<br>");
  }

  function boxHtml(city) {
    const i = indexOf.get(city.id);
    const now = Date.now();
    const w = fresh(i, "weather", now), a = fresh(i, "air", now);
    const row = (label, value) => `<div class="live-row"><span>${label}</span><b>${value}</b></div>`;
    const weather = w ? `
      <div class="live-grid">
        ${row("Temperature", `${deg(w.temp)}C`)}
        ${row("Feels like", `${deg(w.feels)}C`)}
        ${row("Humidity", w.humidity == null ? "–" : `${w.humidity}%`)}
        ${row(`Rain, last ${w.interval ? Math.round(w.interval / 60) : 15} min`, w.precip == null ? "–" : `${w.precip.toFixed(1)} mm`)}
        ${row("Wind", w.wind == null ? "–" : `${Math.round(w.wind)} km/h${w.wind_dir != null && w.wind >= 1 ? ` from ${compass(w.wind_dir)}` : ""}`)}
      </div>
      <p class="live-when">Model value for ${timeIST(w.time)} (${ago(w.time, now)})</p>`
      : `<p class="live-none">Weather: ${state(i, "weather")}</p>`;
    const failed = KINDS.some((k) => state(i, k) === "no live data" && !fresh(i, k, now));
    const air = a && a.aqi != null ? `
      <div class="live-aqi">${dot(a.category)}<b>AQI ${aqiText(a)}</b> <span>${esc(AQI_CATEGORIES[a.category].name)}</span>
        <small>main pollutant ${POLLUTANT[a.dominant] || "–"}</small></div>
      <p class="live-health">${esc(AQI_CATEGORIES[a.category].health)} <small>(CPCB)</small></p>
      <div class="live-grid">
        ${row("PM2.5", a.pm25 == null ? "–" : `${Math.round(a.pm25)} μg/m³`)}
        ${row("PM10", a.pm10 == null ? "–" : `${Math.round(a.pm10)} μg/m³`)}
      </div>
      <p class="live-when">PM2.5 and PM10 for this hour. India's AQI (CPCB method) from ${a.pollutants} pollutants' 24-hour and 8-hour means of CAMS
        model values, for ${timeIST(a.time)} (${ago(a.time, now)}). An estimate, not a CPCB station reading.</p>`
      : `<p class="live-none">Air: ${state(i, "air")}</p>`;
    return `<h3>Now · live</h3>${weather}${air}${failed ? `<button type="button" class="btn" data-live-retry="${i}">${pick("Retry", "फिर कोशिश करें")}</button>` : ""}<p class="live-credit">${CREDIT}. Your browser asks Open-Meteo for
      these, so it sees your IP address. Nothing older than 2 hours is shown.</p>`;
  }

  // --- the rain of the next days ------------------------------------------------------------------------------------
  const FORECAST_AGE = 3 * 3600e3; // kept in memory only, and asked again after this long
  const forecasts = new Map(); // "lat,lon" → {at, days: Promise<list | null>}
  function forecast(point) {
    const key = `${point.lat.toFixed(2)},${point.lon.toFixed(2)}`, now = Date.now(), had = forecasts.get(key);
    if (had && now - had.at < FORECAST_AGE) return had.days;
    if (budget.room(now) < 1) return Promise.resolve(null);
    budget.spend(1, now);
    const days = fetch(forecastUrl(point), { signal: AbortSignal.timeout(TIMEOUT_MS) })
      .then((res) => { watchLimits(res); return res.ok ? res.json() : null; }).then(parseForecast)
      .catch((err) => { console.warn("live forecast:", err.message || err); return null; });
    forecasts.set(key, { at: now, days });
    days.then((d) => { if (!d) forecasts.delete(key); }); // a failed one may be asked again when the panel opens again
    return days;
  }
  /** Fills `el` with the rain expected in the next 7 days at a place of the map (km), for a city or the middle of a district. */
  app.paintRain = async (el, x, y, where = "") => {
    const h = where ? "" : `<h3>${pick("Rain, next 7 days", "अगले 7 दिन की बारिश")}</h3>`; // the district card has its own heading
    el.innerHTML = `${h}<p class="live-none">${pick("Fetching the forecast…", "पूर्वानुमान आ रहा है…")}</p>`;
    const days = await forecast(unproject(projection, x, y));
    if (!days) { el.innerHTML = `${h}<p class="live-none">${pick("No forecast could be fetched just now.", "अभी पूर्वानुमान नहीं मिल सका।")}</p><button type="button" class="btn">${pick("Retry", "फिर कोशिश करें")}</button>`; el.querySelector("button").onclick = () => app.paintRain(el, x, y, where); return; }
    const top = Math.max(10, ...days.map((d) => d.mm || 0));
    const name = (t) => new Date(t).toLocaleDateString(pick("en-IN", "hi-IN"), { weekday: "short", day: "numeric", timeZone: "Asia/Kolkata" });
    el.innerHTML = `${h}<div class="live-days">${days.map((d) => `<div title="${d.chance == null ? "" : pick(`Chance of rain ${d.chance}%`, `बारिश की संभावना ${d.chance}%`)}"><span class="ld-bar"><i style="height:${
      Math.round((100 * (d.mm || 0)) / top)}%"></i></span><b>${d.mm == null ? "–" : d.mm < 10 && d.mm > 0 ? d.mm.toFixed(1) : Math.round(d.mm)}</b><small>${name(d.time)}</small><small>${d.chance == null ? "–" : `${d.chance}%`}</small></div>`).join("")}</div>
      <p class="live-credit">${pick(`Millimetres a day and the chance of rain${where ? `, ${where}` : ""}. A weather model's forecast, not IMD's: for warnings see`,
        "रोज़ की बारिश मिलीमीटर में और उसकी संभावना। यह मौसम मॉडल का अनुमान है, IMD का नहीं; चेतावनी के लिए देखें")} <a href="https://mausam.imd.gov.in/" target="_blank" rel="noopener">mausam.imd.gov.in</a>. ${CREDIT.replace(" and CAMS", "")}.</p>`; // CAMS is the air
  };

  // "Retry" beside values that did not come: the visitor may ask again before the usual ten minutes are over.
  document.addEventListener("click", (e) => {
    const i = +(e.target.closest?.("[data-live-retry]")?.dataset.liveRetry ?? -1);
    if (!(i >= 0)) return;
    for (const k of KINDS) if (!fresh(i, k) && recs[i] && !busy[k].has(i)) recs[i][`${k}At`] = null;
    askCity(i);
    paintBoxes();
  });

  // --- tooltip ---------------------------------------------------------------------------------------------------
  let hoverTimer = 0, hoverCity = -1;
  function wantCity(i) {
    if (i === hoverCity) return;
    hoverCity = i;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => { if (hoverCity === i) askCity(i); }, HOVER_MS);
  }
  app.registerCityInfo({ id: "live", tooltip: tooltipHtml });
  app.on("hover", (h) => { if (!h?.city) { hoverCity = -1; clearTimeout(hoverTimer); } });

  // --- panels: the quick city panel and the City View --------------------------------------------------------------
  function paintBoxes() {
    const city = app.state.selectedCity;
    const panel = app.panels.element;
    if (city && panel && !panel.hidden) {
      const head = panel.querySelector(".cp-head");
      let box = panel.querySelector("[data-live-box]");
      if (head && !box) {
        box = document.createElement("section");
        box.className = "cp-section live-box";
        box.dataset.liveBox = "";
        (panel.querySelector("[data-weather]")?.closest(".cp-section") || head).after(box); // after the people, the work and the sights
      }
      if (box) box.innerHTML = boxHtml(city);
    }
    for (const headline of document.querySelectorAll(".cv-headline")) {
      const cvCity = app.cityView?.model?.city || city;
      if (!cvCity) continue;
      let box = headline.parentElement.querySelector("[data-live-box]");
      if (!box) {
        box = document.createElement("div");
        box.className = "live-box live-cv";
        box.dataset.liveBox = "";
        headline.after(box);
      }
      box.innerHTML = boxHtml(cvCity);
    }
  }
  const origCity = app.panels.city;
  app.panels.city = (city, ctx) => {
    origCity(city, ctx);
    addLive(city);
  };
  function addLive(city) {
    const i = indexOf.get(city?.id);
    if (i != null) askCity(i);
    paintBoxes();
    requestAnimationFrame(paintBoxes); // the City View may draw its dock a frame later
    const box = app.panels.element?.querySelector("[data-live-box]");
    if (!box) return;
    const rain = document.createElement("section");
    rain.className = "cp-section live-box";
    box.after(rain);
    app.paintRain(rain, city.x, city.y);
  }
  app.on("mode", () => requestAnimationFrame(paintBoxes));

  // --- lenses ----------------------------------------------------------------------------------------------------
  let cellCity = null; // Int32Array: the city index colouring each hex, or -1
  function fillLens(kind) {
    const lens = lenses[kind];
    if (!lens) return;
    const { grid, raw } = app.w;
    cellCity ||= nearestWithin(grid.size, (i) => [grid.cx(i), grid.cy(i)], (i) => raw.owner[i] >= 0, cities, RADIUS_KM);
    const now = Date.now();
    const vals = new Array(cities.length).fill(null), times = [];
    for (let i = 0; i < cities.length; i++) {
      const v = fresh(i, kind, now);
      const x = v == null ? null : kind === "weather" ? v.temp : v.category;
      if (x != null) { vals[i] = x; times.push(v.time); }
    }
    for (let c = 0; c < grid.size; c++) lens.values[c] = cellCity[c] < 0 ? null : vals[cellCity[c]];
    const shown = times.length;
    const asking = busy[kind].size > 0;
    if (shown) {
      const t0 = Math.min(...times), t1 = Math.max(...times);
      lens.note = `Live, model estimates from Open-Meteo for ${timeIST(t0)}${t1 !== t0 ? `–${timeIST(t1)}` : ""} (${shown} of ${cities.length} cities${waiting[kind] ? ", the rest within a minute" : asking ? ", fetching the rest" : ""}). Hexes beyond 50 km of a city have no value.`;
    } else {
      lens.note = waiting[kind] ? "Waiting for Open-Meteo's limit of calls a minute; the values come within a minute…" : asking ? "Fetching the cities' values from Open-Meteo…"
        : `No live data${lastError[kind] ? `: ${lastError[kind]}` : ""}. Values older than 2 hours are never shown.`;
    }
    if (app.state.lens === lens) app.refreshLens();
  }
  const liveKind = (lens) => (lens && lens === lenses.weather ? "weather" : lens && lens === lenses.air ? "air" : null);
  function lensTick() {
    const kind = liveKind(app.state.lens);
    if (!kind) return;
    askFor(kind, cities.map((_, i) => i));
    fillLens(kind);
  }
  app.on("lens", lensTick);

  // --- refresh ---------------------------------------------------------------------------------------------------
  let paintQueued = false;
  function changed() {
    if (paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(() => {
      paintQueued = false;
      paintBoxes();
      app.rehover();
      const kind = liveKind(app.state.lens);
      if (kind) fillLens(kind);
    });
  }
  // Each minute: ages move on, a value may pass 2 hours, and the lens or an open panel may be due a new value.
  setInterval(() => {
    if (document.hidden) return;
    const sel = app.cityView?.model?.city || app.state.selectedCity;
    const i = sel ? indexOf.get(sel.id) : null;
    if (i != null) askCity(i);
    lensTick();
    changed();
  }, 60e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { lensTick(); changed(); } });
  lensTick(); // a #lens=live_… link
  // A link to a city opens its panel before this file is here.
  const opened = app.state.selectedCity;
  if (opened && !app.panels.element?.hidden && !app.panels.element?.querySelector("[data-live-box]")) addLive(opened);
}

function injectCss() {
  if (document.getElementById("live-css")) return;
  const s = document.createElement("style");
  s.id = "live-css";
  s.textContent = `
.live-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 5px; vertical-align: 0;
  box-shadow: 0 0 0 1px rgba(0,0,0,.35); }
.live-box .live-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 14px; margin: 4px 0; }
.live-box .live-row { display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px; }
.live-box .live-row span { color: var(--muted, #a99f86); }
.live-box .live-aqi { margin: 8px 0 2px; font-size: 14px; }
.live-box .live-aqi small { color: var(--muted, #a99f86); margin-left: 6px; }
.live-box .live-when, .live-box .live-none, .live-box .live-credit { font-size: 11.5px; color: var(--muted, #a99f86); margin: 2px 0 6px; }
.live-box .live-credit a { color: inherit; }
.live-days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; text-align: center; margin: 6px 0; }
.live-days > div { display: flex; flex-direction: column; font-size: 12px; min-width: 0; }
.live-days small { font-size: 10.5px; color: var(--muted, #a99f86); white-space: nowrap; }
.live-days .ld-bar { height: 34px; display: flex; align-items: flex-end; border-bottom: 1px solid rgba(255,255,255,.2); }
.live-days .ld-bar i { display: block; width: 100%; background: #5fa8dc; border-radius: 2px 2px 0 0; }
.live-cv { margin: 10px 0 0; padding: 8px 10px; border-radius: 8px; background: rgba(255,255,255,.04); }
.live-cv h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; margin: 0 0 4px; }
`;
  document.head.appendChild(s);
}
