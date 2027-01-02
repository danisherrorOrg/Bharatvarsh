// Share popover: copy a link to the current view, cite it, or make a picture of it (ext/picture: three shapes and a poster).
// The wide picture, 1600×900 with a caption strip, is composed here.
import { yearOf } from "../ext/advisors/core/provenance.js";
import { MORE_CREDITS } from "../moreLenses.js";
import { NEWER_CREDITS } from "../newer.js";
import { NO_DATA_CSS } from "../world.js";
import { drawIcon, hasIcon } from "../icons.js";
import { icon } from "../ui/icon.js";
import { drawn, lang, pick, placeName } from "../i18n/index.js";

// The address printed on shared images. Set it to the published site (e.g. "example.com/bharatvarsh"); when left
// empty, the page's own host and path are used, except on a local dev server, where SITE_FALLBACK is printed.
export const SITE_URL = "bharatvarsh-seven.vercel.app";
const SITE_FALLBACK = "bharatvarsh";

export function siteLabel() {
  if (SITE_URL) return SITE_URL;
  try {
    const { hostname, host, pathname } = location;
    const local = !hostname || /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(hostname) || /\.(localhost|test|local)$/.test(hostname);
    if (local || !/^https?:$/.test(location.protocol)) return SITE_FALLBACK;
    const path = pathname.replace(/\/index\.html?$/, "/").replace(/\/$/, "");
    return (host.replace(/^www\./, "") + path).slice(0, 60);
  } catch {
    return SITE_FALLBACK;
  }
}

export const IMG_W = 1600;
export const IMG_H = 900;
export const CAPTION_H = 118;
export const NO_DATA = pick("No data", "आंकड़े नहीं");
const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const SANS = '-apple-system, "Segoe UI", system-ui, sans-serif';
const MAP_CREDIT = "map: ESA, geoBoundaries";
const CREDIT = "Map: ESA WorldCover, NOAA, Natural Earth, OpenStreetMap, geoBoundaries";
// Lenses whose licence asks for credit wherever the figures are shown: this line replaces the general one.
const LENS_CREDIT = {
  floods: "Data: India Flood Inventory, IIT Delhi (CC BY-NC 4.0); map: ESA, geoBoundaries",
  landslides: "Data: Landslide Atlas of India, NRSC/ISRO 2023 (non-commercial); map: ESA, geoBoundaries",
  live_temperature: "Weather now: Open-Meteo.com (CC BY 4.0), model estimates; map: ESA, geoBoundaries",
  live_aqi: "Air now: Open-Meteo.com, CAMS (CC BY 4.0); AQI by the CPCB method; map: ESA, geoBoundaries",
};

// A lens names its source (sources.json id): how the picture says it.
const SOURCE_CREDIT = {
  census2011_pca: "Census of India 2011", census2011_hl: "Census of India 2010–11 (houses)", census2011_c01: "Census of India 2011", census2011_c16: "Census of India 2011",
  ...MORE_CREDITS, ...NEWER_CREDITS,
  census2011_a02: "Census of India 2011", des_apy: "Ministry of Agriculture (DES)", nfhs5_districts: "NFHS-5, 2019–21 (IIPS)", nfhs6_districts: "NFHS-6, 2023–24, provisional (IIPS)", niti_mpi: "NITI Aayog MPI (NFHS-5, 2019–21)",
  cru_ts_rain: "CRU TS 4.10, 1901–2025, Univ. of East Anglia", cru_cl2: "CRU CL 2.0, 1961–90, Univ. of East Anglia", worldcover: "ESA WorldCover 2021", ibtracs_ni: "IBTrACS (NOAA), IMD", usgs_earthquakes: "U.S. Geological Survey", wikidata_all_stations: "Wikidata", flight_airports: "AAI, Wikidata", osm_transport: "© OpenStreetMap contributors", osm_hospitals: "© OpenStreetMap contributors", etopo: "ETOPO1 (NOAA)", people_1901: "Census of India, table A-2", built_up: "GHSL, European Commission JRC (CC BY 4.0)", climate_2050: "World Bank CCKP, from NASA NEX-GDDP-CMIP6 (CC BY 4.0)", census2011_cities: "Census of India 2011",
};
// Two lenses in one map: whose figures both are, first the one whose licence asks for it.
const bothCredits = (pair) => `Data: ${[...new Set([...pair].sort((a, b) => (b.id in LENS_CREDIT) - (a.id in LENS_CREDIT)).map((l) => creditFor(l).split("; map:")[0].replace("Data: ", "")))].join("; ")}; ${MAP_CREDIT}`;
export const creditFor = (lens) => !lens ? CREDIT : lens.pair ? bothCredits(lens.pair) : LENS_CREDIT[lens.id]
  || (SOURCE_CREDIT[lens.source] ? `Data: ${SOURCE_CREDIT[lens.source]}; ${MAP_CREDIT}` : CREDIT);

/** What a lens measures and when, for the picture: "of people aged 7+ · 2011". A lens whose unit names its years says them once. */
export function lensSays(lens) {
  const year = yearOf({ source: lens.source, key: lens.id }) || { cru_cl2: "1961–90" }[lens.source] || "", unit = lens.unit || "";
  return [unit, /\d{4}/.test(`${lens.name} ${unit}`) ? "" : year].filter(Boolean).join(" · ");
}

/** The named colours of a category lens, in a box on the map's left edge above the caption. */
function drawCategories(ctx, lens, bottom, pattern) {
  const used = new Set(lens.values), list = [...lens.categories.map((c, k) => ({ ...c, k })).filter((c) => used.has(c.k)), { name: NO_DATA, color: NO_DATA_CSS, k: -1 }].map((c) => ({ ...c, name: drawn(c.name) }));
  const cols = list.length > 16 ? 2 : 1, rows = Math.ceil(list.length / cols), row = 25;
  ctx.font = `16px ${SANS}`;
  const colW = Math.max(...list.map((c) => ctx.measureText(c.name).width)) + 56, w = cols * colW + 14, h = rows * row + 20, x0 = 24, y0 = bottom - h - 22;
  ctx.fillStyle = "rgba(14,22,32,.88)";
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = "rgba(201,164,92,.7)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
  list.forEach((c, i) => {
    const x = x0 + 14 + Math.floor(i / rows) * colW, y = y0 + 10 + (i % rows) * row;
    ctx.fillStyle = c.color;
    ctx.fillRect(x, y + 3, 24, 19);
    const tile = c.k >= 0 ? pattern?.(c.k) : null;
    if (tile) {
      const pat = ctx.createPattern(tile, "repeat");
      pat.setTransform(new DOMMatrix().translate(x, y + 3));
      ctx.fillStyle = pat;
      ctx.fillRect(x, y + 3, 24, 19);
    }
    ctx.fillStyle = "#f3e6c4";
    ctx.fillText(c.name, x + 34, y + 18);
  });
}

/** Save a blob as a file. */
export function saveFile(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the legacy path */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function spaced(ctx, px) {
  if ("letterSpacing" in ctx && lang() !== "hi") // it would pull the letters of a Hindi word apart
    ctx.letterSpacing = px + "px";
}

/**
 * Compose the share image.
 * info: {renderMap(canvas, w, h) → bool, lens (lens object or null), formatValue(lens, t) → string,
 *        selection: {kind, name, sub} | null, pattern(k) → the canvas tile of category k, or null when patterns are off}
 */
export function composeImage(info, { height = IMG_H } = {}) {
  const imgH = Math.max(CAPTION_H + 100, Math.round(height)); // a shorter frame serves 1.91:1 social cards
  const cv = document.createElement("canvas");
  cv.width = IMG_W;
  cv.height = imgH;
  const ctx = cv.getContext("2d");
  const mapH = imgH - CAPTION_H;

  // --- map ---
  ctx.fillStyle = "#0d2a47";
  ctx.fillRect(0, 0, IMG_W, mapH);
  const map = document.createElement("canvas");
  map.width = IMG_W;
  map.height = mapH;
  let ok = false;
  try {
    ok = info.renderMap(map, IMG_W, mapH);
  } catch (err) {
    console.warn("share: map render failed", err);
  }
  if (ok) ctx.drawImage(map, 0, 0);

  // --- caption strip ---
  const y0 = mapH;
  const g = ctx.createLinearGradient(0, y0, 0, imgH);
  g.addColorStop(0, "#24364a");
  g.addColorStop(1, "#111a25");
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, IMG_W, CAPTION_H);
  ctx.fillStyle = "#c9a45c";
  ctx.fillRect(0, y0, IMG_W, 3);
  ctx.fillStyle = "rgba(0,0,0,.6)";
  ctx.fillRect(0, y0 + 3, IMG_W, 1);
  ctx.fillStyle = "rgba(236,208,142,.25)";
  ctx.fillRect(0, y0 + 7, IMG_W, 1);
  const cy = y0 + CAPTION_H / 2 + 3;

  // Emblem + title
  const ex = 64;
  emblem(ctx, ex, cy, 30);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ecd08e";
  ctx.font = `bold 36px ${SERIF}`;
  spaced(ctx, 5);
  ctx.fillText(pick("BHARATVARSH", "भारतवर्ष"), 112, cy + 2);
  spaced(ctx, 0);
  ctx.fillStyle = "#b9ab88";
  ctx.font = `italic 17px ${SERIF}`;
  ctx.fillText(pick("A strategy-map atlas of the real India", "असली भारत का एटलस, खेल के नक्शे जैसा"), 114, cy + 28);

  // Lens + legend ramp
  const mx = 640;
  const lens = info.lens;
  const iconOk = (id) => id && hasIcon(id);
  const lensIcon = lens ? (iconOk(lens.icon) ? lens.icon : null) : "terrain";
  if (lensIcon) drawIcon(ctx, lensIcon, mx + 20, cy - 16, 40, { shadow: true });
  ctx.fillStyle = "#ecd08e";
  ctx.font = `24px ${SERIF}`;
  spaced(ctx, 1.5);
  ctx.fillText((lens ? drawn(lens.name) : pick("Terrain", "भू-भाग")).toUpperCase() + (lens ? pick(" LENS", "") : ""), mx + 50, cy - 8);
  spaced(ctx, 0);
  if (lens?.categories?.length) {
    drawCategories(ctx, lens, mapH, info.pattern);
    ctx.font = `15px ${SANS}`;
    ctx.fillStyle = "#b9ab88";
    ctx.fillText(fit(ctx, drawn(lensSays(lens)), 420), mx + 50, cy + 16);
  } else if (lens?.ramp?.length) {
    ctx.font = `15px ${SANS}`;
    ctx.fillStyle = "#d8cba8";
    ctx.fillText(fit(ctx, drawn(lensSays(lens)), 420), mx + 50, cy + 11);
    const rx = mx + 50, ry = cy + 19, rw = 270, rh = 11;
    const rg = ctx.createLinearGradient(rx, 0, rx + rw, 0);
    lens.ramp.forEach((c, i) => rg.addColorStop(i / (lens.ramp.length - 1), c));
    ctx.fillStyle = "rgba(0,0,0,.6)";
    ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
    ctx.fillStyle = rg;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.font = `14px ${SANS}`;
    ctx.fillStyle = "#d8cba8";
    ctx.textAlign = "left";
    ctx.fillText("≤ " + info.formatValue(lens, 0), rx, ry + rh + 18);
    ctx.textAlign = "right";
    ctx.fillText("≥ " + info.formatValue(lens, 1), rx + rw, ry + rh + 18);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.fillRect(rx + rw + 17, ry - 2, 17, 15);
    ctx.fillStyle = NO_DATA_CSS;
    ctx.fillRect(rx + rw + 18, ry - 1, 15, 13);
    ctx.fillStyle = "#d8cba8";
    ctx.fillText(NO_DATA, rx + rw + 40, ry + 11);
  } else {
    ctx.font = `15px ${SANS}`;
    ctx.fillStyle = "#b9ab88";
    ctx.fillText(pick("Land cover, relief, rivers and resources", "ज़मीन, ऊंचाई, नदियां और संसाधन"), mx + 50, cy + 16);
  }

  // Selection, credits, site
  const rx = IMG_W - 44;
  ctx.textAlign = "right";
  const sel = info.selection;
  if (sel?.name) {
    ctx.font = `13px ${SANS}`;
    ctx.fillStyle = "#b9ab88";
    spaced(ctx, 2);
    ctx.fillText(drawn(sel.sub || (sel.kind === "state" ? "State" : "City")).toUpperCase(), rx, cy - 30);
    spaced(ctx, 0);
    ctx.font = `bold 24px ${SERIF}`;
    ctx.fillStyle = "#f3e6c4";
    ctx.fillText(fit(ctx, placeName(sel.name), 460), rx, cy - 6);
  }
  ctx.font = `13px ${SANS}`;
  ctx.fillStyle = "#b9ab88";
  const credit = drawn(creditFor(lens)), room = lens?.pair ? 640 : 525;
  if (lens?.pair) ctx.font = `${Math.max(10, Math.min(13, (13 * room) / ctx.measureText(credit).width))}px ${SANS}`; // the sources of two: smaller, never cut off
  ctx.fillText(fit(ctx, credit, room), rx, cy + 20);
  ctx.font = `bold 17px ${SERIF}`;
  ctx.fillStyle = "#c9a45c";
  spaced(ctx, 1);
  ctx.fillText(siteLabel(), rx, cy + 42);
  spaced(ctx, 0);
  ctx.textAlign = "left";

  // Thin gold frame around the whole picture
  ctx.strokeStyle = "rgba(201,164,92,.85)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, IMG_W - 2, imgH - 2);
  return cv;
}

function fit(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 3 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

/** The site's sign: a star on blue in a gold ring, r px to its edge. */
export function emblem(ctx, x, y, r) {
  for (const [part, color] of [[1, "#120d06"], [28 / 30, "#c9a45c"], [24.5 / 30, "#2a4d8f"]]) {
    ctx.beginPath();
    ctx.arc(x, y, r * part, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  star(ctx, x, y + r / 30, r * (14 / 30), r * 0.2, "#f8f0d8");
}

function star(ctx, x, y, R, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r : R;
    ctx[i ? "lineTo" : "moveTo"](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// The phone's own share menu takes a picture (Web Share API, level 2): https://developer.mozilla.org/docs/Web/API/Navigator/canShare
export const canSend = () => {
  try { return !!navigator.canShare?.({ files: [new File([""], "map.png", { type: "image/png" })] }); } catch { return false; }
};

/**
 * opts: {button, fileName() → string, shareText() → string, onPicture(), onCite(), onToast(msg)}
 */
export function initShare(opts) {
  const btn = opts.button;
  const pop = document.getElementById("share-pop");
  if (!btn || !pop) return { close() {}, get isOpen() { return false; } };
  let restore = null;

  pop.innerHTML = `
    <div class="sp-title">Share this view</div>
    <button class="sp-item" data-act="copy">${icon("share", "🔗", { size: 16 })}<span>Copy link</span></button>
    <button class="sp-item" data-act="cite">${icon("pedia", "❝", { size: 16 })}<span>Cite this view</span></button>
    <button class="sp-item" data-act="image">${icon("terrain", "🖼️", { size: 16 })}<span>${pick("Make a picture", "चित्र बनाएं")} <span class="muted">${pick("wide, square or tall", "चौड़ा, चौकोर या लंबा")}</span></span></button>
    <div class="sp-status" role="status" aria-live="polite"></div>
    <input class="sp-url" type="text" readonly hidden aria-label="Link to this view">`;
  const status = pop.querySelector(".sp-status");
  const urlBox = pop.querySelector(".sp-url");

  function position() {
    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth || 250;
    pop.style.top = r.bottom + 8 + "px";
    pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + "px";
  }
  function open() {
    restore = document.activeElement;
    status.textContent = "";
    urlBox.hidden = true;
    pop.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    position();
    pop.querySelector(".sp-item")?.focus();
  }
  function close(restoreFocus = true) {
    if (pop.hidden) return;
    pop.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (restoreFocus && restore && document.contains(restore)) restore.focus();
  }
  btn.addEventListener("click", () => (pop.hidden ? open() : close()));
  document.addEventListener("pointerdown", (e) => {
    if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) close(false);
  });
  window.addEventListener("resize", () => !pop.hidden && position());

  pop.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "copy") {
      opts.beforeCopy?.();
      const link = location.href;
      if (await copyText(link)) {
        status.textContent = "Link copied to the clipboard";
        opts.onToast?.("Link copied");
      } else {
        status.textContent = "Copy this link:";
        urlBox.hidden = false;
        urlBox.value = link;
        urlBox.focus();
        urlBox.select();
      }
    } else if (b.dataset.act === "cite") {
      opts.beforeCopy?.();
      opts.onCite?.();
      close();
    } else if (b.dataset.act === "image") {
      close();
      opts.onPicture?.();
    }
  });

  return {
    open,
    close,
    fileName: opts.fileName,
    shareText: opts.shareText,
    get isOpen() { return !pop.hidden; },
  };
}
