// Live: the weather and air of each city now, from Open-Meteo (docs/DATA_CONTRACTS.md "Live data"). The visitor's
// browser asks for them while the map is open, so Open-Meteo sees the visitor's IP address (said in the Help and the
// README). Nothing is built into web/data.
//
// When it asks: one city (2 calls) when its tooltip stays up for a moment or its panel opens; every city, 100 at a time,
// while a live lens is on. A city is asked again once its value is 30 min (weather) or 60 min (air) old, and never
// twice within 10 min. The calls are counted against Open-Meteo's free limits (model.js createBudget). Every minute the
// shown values are checked again: one older than 2 hours turns into "no live data".
import { esc } from "../../format.js";
import { AQI_CATEGORIES } from "../../live.js";
import {
  isFresh, weatherUrl, airUrl, answerList, parseWeather, parseAir, createBudget, chunks, unproject, nearestWithin,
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
    for (const batch of chunks(list, BATCH)) {
      const now = Date.now();
      if (document.hidden) return;
      if (budget.room(now) < batch.length) {
        lastError[kind] = "the map has used its share of Open-Meteo's free calls for now";
        batch.forEach((i) => Object.assign(rec(i), { [`${kind}At`]: now, [`${kind}Failed`]: true }));
        changed();
        return;
      }
      batch.forEach((i) => busy[kind].add(i));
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
    const air = a && a.aqi != null ? `
      <div class="live-aqi">${dot(a.category)}<b>AQI ${aqiText(a)}</b> <span>${esc(AQI_CATEGORIES[a.category].name)}</span>
        <small>main pollutant ${POLLUTANT[a.dominant] || "–"}</small></div>
      <div class="live-grid">
        ${row("PM2.5", a.pm25 == null ? "–" : `${Math.round(a.pm25)} μg/m³`)}
        ${row("PM10", a.pm10 == null ? "–" : `${Math.round(a.pm10)} μg/m³`)}
      </div>
      <p class="live-when">PM2.5 and PM10 for this hour. India's AQI (CPCB method) from ${a.pollutants} pollutants' 24-hour and 8-hour means of CAMS
        model values, for ${timeIST(a.time)} (${ago(a.time, now)}). An estimate, not a CPCB station reading.</p>`
      : `<p class="live-none">Air: ${state(i, "air")}</p>`;
    return `<h3>Now · live</h3>${weather}${air}<p class="live-credit">${CREDIT}. Your browser asks Open-Meteo for
      these, so it sees your IP address. Nothing older than 2 hours is shown.</p>`;
  }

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
        head.after(box);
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
    const i = indexOf.get(city?.id);
    if (i != null) askCity(i);
    paintBoxes();
    requestAnimationFrame(paintBoxes); // the City View may draw its dock a frame later
  };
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
    const waiting = busy[kind].size > 0;
    if (shown) {
      const t0 = Math.min(...times), t1 = Math.max(...times);
      lens.note = `Live, model estimates from Open-Meteo for ${timeIST(t0)}${t1 !== t0 ? `–${timeIST(t1)}` : ""} (${shown} of ${cities.length} cities${waiting ? ", fetching the rest" : ""}). Hexes beyond 50 km of a city have no value.`;
    } else {
      lens.note = waiting ? "Fetching the cities' values from Open-Meteo…"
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
.live-cv { margin: 10px 0 0; padding: 8px 10px; border-radius: 8px; background: rgba(255,255,255,.04); }
.live-cv h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; margin: 0 0 4px; }
`;
  document.head.appendChild(s);
}
