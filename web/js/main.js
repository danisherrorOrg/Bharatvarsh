import { withMoreNames, withTruePlaces, withTrueRows } from "./corrections.js";
import { patternLayer, patternTile, patternsOn } from "./ui/patterns.js";
import { initMapHints } from "./ui/mapHints.js";
import { initRecovery } from "./render/recover.js";
import { initExplain } from "./ui/explain.js";
import { createWarmUp } from "./render/warmUp.js";
import { createKeyCross } from "./render/keyCross.js";
import { createPlaceActions } from "./app/placeActions.js";
import { Camera } from "./camera.js";
import { prepareWorld, applyLens, stateIndex } from "./world.js";
import * as mapRender from "./render/map.js";
import { drawBanners } from "./render/banners.js";
import { renderTopbar } from "./ui/topbar.js";
import { initTopbarFit } from "./ui/topbarFit.js";
import { showCellTooltip, showCityTooltip, showHtmlTooltip, hideTooltip, tooltipShown } from "./ui/tooltip.js";
import { initLensDock, formatLensValue, lensValueAt } from "./ui/lenses.js";
import { openCityPanel, closeCityPanel } from "./ui/cityPanel.js";
import { openStatePanel, openDistrictPanel } from "./ui/statePanel.js";
import { lensInDistrict, peersOf } from "./ui/facts.js";
import { standoutSections } from "./app/standout.js";
import { setupHonours } from "./app/honours.js";
import { inDistrict, mapsUrl, middleOf } from "./app/around.js";
import { DISTRICT_LENS } from "./ext/advisors/core/provenance.js";
import { installSheetSwipe, refocus } from "./ui/infoPanel.js";
import { bigText, setBigText, textScale } from "./ui/bigText.js";
import { initDockFit } from "./ui/dockFit.js";
import { initLegendTop } from "./ui/legendTop.js";
import { districtNamesLayer } from "./render/districtNames.js";
import { initPedia } from "./ui/pedia.js";
import { initYieldReports } from "./ui/yieldReport.js";
import { Minimap } from "./ui/minimap.js";
import { icon } from "./ui/icon.js";
import { initSearch, NO_DROUGHT } from "./app/search.js";
import { createEmitter, createHashState, createModes, createUi, createMapToggles, shortLabel } from "./app/api.js";
import { drawHighlight, drawOverlays, invalidateHighlight, highlightBounds } from "./render/overlays.js";
import { resourceFilterSig, effectiveResourceFilter, layerActive, layerError, Z as LAYER_Z } from "./render/map.js";
import { installExtensions } from "./ext/index.js";
import { initShare } from "./app/share.js";
import { withFloodColumn, withFloodLens } from "./floods.js";
import { withNearestColumns, withNearestLenses } from "./nearest.js";
import { withClimateColumns } from "./climateColumns.js";
import { withMoreColumns, withMoreLenses } from "./moreLenses.js";
import { withNewerNation, withNewerStates } from "./newer.js";
import { withSurvey6Columns, withSurvey6Lenses, withSurvey6Nation, withSurvey6States } from "./survey6.js";
import { withLiveLenses } from "./live.js";
import { withDivisions } from "./app/physio.js";
import { initHelp } from "./app/help.js";
import { initWelcome } from "./app/welcome.js";
import { dayChip } from "./app/dayChip.js";
import "./app/offline/install.js"; // the browser offers to install the site before the extensions are there
import { millionsShown, setMillions } from "./format.js";
import { addNames, addPlaceNames, drawn, initI18n, lang, pick, placeName, setLang } from "./i18n/index.js";
import { pickPlace } from "./app/searchIndex.js";
import { aliasOf } from "./app/aliases.js";
import { topicEntries } from "./app/topics.js";
import { riversIn } from "./ui/placesHere.js";
import { regionItems } from "./app/regionCards.js";
import { initSiteCard } from "./ui/siteCard.js";

const { drawStatic, drawOverlay, OCEAN_BG } = mapRender;

async function loadJSON(name, optional = false) {
  const r = await fetch(new URL(`../data/${name}.json`, import.meta.url)); // beside js/: the published site keeps both in a versioned folder
  if (optional && r.status === 404) return null; // not built; any other failure is an error
  if (!r.ok) throw new Error(`data/${name}.json: HTTP ${r.status}`);
  return r.json();
}
// Files of the first page that did not arrive: the map starts without them and says so.
const failedAtStart = [];
const loadOrNull = (name) => loadJSON(name, true).catch((err) => {
  console.error(err);
  failedAtStart.push(name);
  return null;
});

// Optional data files (docs/DATA_CONTRACTS.md). Small map-layer files are fetched right after the first frame; the
// others only when something asks for them (app.loadData(name)). A missing file (404) loads as null; one that fails to
// arrive is asked for again when the visitor presses Retry, and its promise waits for that.
const EAGER_DATA = ["infrastructure", "wonders"];
const DATA_NAME = /^[a-z0-9_-]+$/;

// The National Highways as search entries: "NH48", "NH 48". Picking one frames it.
function highwayEntries(roads) {
  const cells = new Map();
  for (const [a, b, , names] of roads || []) {
    for (const n of names ? names.split(", ") : []) {
      if (/^NH\d/.test(n)) (cells.get(n) || cells.set(n, new Set()).get(n)).add(a).add(b);
    }
  }
  return [...cells].map(([name, set]) => ({ name, otherNames: `${name.replace("NH", "NH ")}, National Highway ${name.slice(2)}`, kind: "highway", label: "National Highway", sub: "National Highway",
    icon: "t-road", state: "", weight: Math.min(0.9, 0.3 + set.size / 100), cells: [...set], pick: showHighway }));
}

/** Go to a highway of highwayEntries and outline its hexes for a while. */
function showHighway(app) {
  const h = { cells: this.cells };
  app.ui.setMapToggle("roads", true);
  app.setHighlight(h);
  const b = app.highlightBounds(h);
  if (b) app.fitBounds(b.x0 ?? b[0], b.y0 ?? b[1], b.x1 ?? b[2], b.y1 ?? b[3], { maxScale: 4 });
  setTimeout(() => { if (app.state.highlight === h) app.setHighlight(null); }, 12000);
}

// render/snapshot.js draws a whole view into any canvas; optional, with a local fallback.
const snapshotModule = import("./render/snapshot.js").catch(() => null);

// The mines' switches in the Map menu: [id, label, icon, the types of resources.json].
const MINES = [
  ["mine-iron", "Iron ore", "r-iron", ["iron"]], ["mine-coal", "Coal", "r-coal_mine", ["coal_mine"]], ["mine-bauxite", "Bauxite (aluminium ore)", "r-bauxite", ["bauxite"]],
  ["mine-manganese", "Manganese and chromite", "r-manganese", ["manganese", "chromite"]], ["mine-metals", "Copper, lead, zinc, gold and uranium", "r-copper", ["copper", "lead_zinc", "gold", "uranium"]],
  ["mine-oil", "Oil and gas fields", "r-oil", ["oil", "gas"]],
];

const PANEL_W = 394; // city panel width + margins (css #city-panel)
// The top bar is one line high, two on phones (css --topbar-h).
const topbarH = () => document.getElementById("topbar")?.offsetHeight || 40;
const CACHE_MARGIN = 160; // css px of map rendered beyond each edge of the viewport, so short pans are a blit
const PAN_LEAD = 0.6; // a pan that runs off the cache re-renders it shifted this share of the margin ahead
const DOUBLE_MS = 260;
const SELECT_ANIM_MS = 33; // ~30 fps while a state's border highlight animates
const isMobile = () => matchMedia("(max-width: 700px)").matches;

/** cell → Set of the National Highways ("NH44") on the road links that meet in the hex. */
function highwaysByCell(roads) {
  const out = new Map();
  for (const [a, b, , names] of roads || []) {
    if (!names) continue;
    for (const c of [a, b]) {
      if (!out.has(c)) out.set(c, new Set());
      for (const n of names.split(", ")) out.get(c).add(n);
    }
  }
  return out;
}

async function main() {
  const [world, citiesData, nationData, lenses, sources, resources, statesData, floods, survey6, more, newer, nearest, landslides] = await Promise.all([
    loadJSON("world"), ...["cities", "nation", "lenses", "sources", "resources", "states", "floods", "nfhs6", "more_lenses", "newer", "nearest", "landslides"].map(loadOrNull),
  ]);
  // Until Bharatvarsh's cities and yields are built (TODO.md Phase 4) the map runs without them.
  const cities = Array.isArray(citiesData) ? citiesData : [];
  const nation = withNewerNation(withSurvey6Nation(nationData, survey6), newer) || { vintage: "", year: null, gdp_vintage: null, nation: {}, yields: [], industries: {} };
  const lensFile = lenses && Array.isArray(lenses.lenses) ? withMoreLenses(withMoreLenses(lenses, more, world), newer, world) : { vintage: "", groups: [], lenses: [] };
  lensFile.lenses = withSurvey6Lenses(withFloodLens(withFloodLens(lensFile.lenses, landslides), floods), survey6);
  Object.assign(lensFile, withNearestLenses(lensFile, nearest));
  const w = prepareWorld(world, cities, { resources });
  lensFile.lenses = withDivisions(lensFile.lenses, w);
  Object.assign(lensFile, withLiveLenses(lensFile, w.grid.size)); // filled by ext/live while the map is open
  const state = {
    cities, lens: null, band: null, hoverCell: -1, selectedCity: null, selectedState: null,
    // Only the land is asked for (the preset "Mountains and rivers"): far out the city banners and state names step back for its names.
    get physical() { const on = (ui?.mapToggles?.() || []).filter((t) => t.on).map((t) => t.id); return on.includes("mountains") && on.includes("waters") && on.every((id) => ["mountains", "waters", "dams", "passes"].includes(id)); },
    get capitals() { return this.selectedState == null ? [] : (states?.[this.selectedState]?.capitals || []).map((c) => cityById.get(c.city)).filter(Boolean); }, // their banners always show
    showResources: !!w.resources,
    highlight: null, // {cells?, cities?, states?, resources?, dimOthers?, color?} (render/overlays.js)
    resourceFilter: null, // {types?: Set<typeId>, minValue?: number}, set by advisors
    resourceExclude: new Set(), // resource types that the Map menu hides (hideResources)
    lens2: null, split: 0.5, // two lenses side by side (ext/explore/split.js): the second one, and where it starts (0..1 of the map's width)
    onClick: null, // takes every click on the map while set (the quiz)
    quiet: false, // no tooltips: the quiz asks for a place and must not name it
    clean: false, // the clean map: terrain, water, forests and borders only, no banners, icons, names or layers
  };
  const states = Array.isArray(statesData) ? withNewerStates(withSurvey6States(statesData, survey6), newer) : null;
  const lensById = new Map(lensFile.lenses.map((l) => [l.id, l]));
  const cityById = new Map(cities.map((c) => [c.id, c]));
  const dataLoads = new Map(); // loadData(): name → Promise<data | null>. Up here, because the search box asks for names while the page is set up
  const overlays = []; // app.registerOverlay(), sorted by z
  const staticLayers = []; // app.registerStaticLayer(), sorted by z (stable): drawn inside the cached static map
  const events = createEmitter();
  const panelEl = document.getElementById("city-panel");
  // The extension API object; filled in under "extension API" below, before anything can run against it.
  const app = {};
  const modes = createModes(app);
  events.on("mode", () => hideTooltip()); // a stale tooltip must not float over a mode's panels
  let ui = null;
  let siteCard = null; // the card of a place (ui/siteCard.js), made at the end
  const snapshot = await snapshotModule;

  const canvas = document.getElementById("map");
  let welcome = null; // the first-visit card, made below
  const legendTop = initLegendTop(isMobile);
  const ctx = canvas.getContext("2d");
  const cam = new Camera(world.width, world.height);
  let dpr = 1;
  let hits = [];
  let queued = false;
  let userMoved = false;
  let gestureZoom = false; // a two-finger pinch is in progress: keep blitting the scaled cache, render at the end
  let dockFramed = false; // the camera was framed for open docks (onDocksChanged) and the user has not moved it since
  let lastFrame = 0;
  let animTimer = 0;
  let lastCamSig = "";
  let lastUrlCamSig = "";
  const perf = { static: [], frame: [], warm: [] }; // ms per static render / frame / idle warm-up strip

  const minimap = new Minimap(document.getElementById("minimap"), w, cam, (x, y) => {
    userMoved = true;
    cam.centerOn(x, y);
    requestDraw();
    url.schedule();
  }, (x0, y0, x1, y1) => {
    // A box drawn on the minimap: show exactly that area (as far as the zoom limits allow).
    fitBounds(x0, y0, x1, y1, { padLeft: 0, padRight: 0, padTop: 0, padBottom: 0, ms: 500 });
    url.schedule();
  });
  const pedia = initPedia({ onPage: () => url?.schedule(), world, nation, lenses: lensFile, sources: sources || [], w, resources, states, waters: () => app.waters, mountains: () => app.mountains,
    nature: () => app.nature, heritage: () => app.heritage,
    // The lists of the layers' things need the layers' files, which load only when wanted.
    counties: () => app.data.counties, onLens: (id) => app.setLens(id),
    ensure: (names) => Promise.all(names.map((n) => (n === "counties" ? app.loadCounties() : app.ensure?.(n)))) });
  const help = initHelp();

  // --- static layer cache ----------------------------------------------------------------------------------------
  // Tiles, glyphs, rivers, borders, labels and resources are rendered into an offscreen canvas covering the view
  // plus a margin. Panning blits it; zooming blits it scaled and re-renders once the camera settles.
  const cache = { cv: document.createElement("canvas"), key: null, vp: null, hits: { resources: [] } };
  const cctx = cache.cv.getContext("2d");
  const second = { cv: document.createElement("canvas"), ctx: null, w: null, lens: null }; // the second lens's map (state.lens2)
  second.ctx = second.cv.getContext("2d");
  // Each registered layer's id, visibility and own sig() are part of the key, so toggling or restyling a layer
  // re-renders the cache (and nothing else does).
  // The clean map keeps only the layers that are the land itself (lakes, forests), marked keepClean.
  const shownLayers = () => (state.clean ? staticLayers.filter((l) => l.keepClean) : staticLayers);
  const showRes = () => state.showResources && !state.clean;
  const layersSig = () => shownLayers().map((l) => {
    let vis = 1, sig = "";
    try {
      vis = typeof l.visible !== "function" || l.visible() !== false ? 1 : 0;
      sig = vis && typeof l.sig === "function" ? String(l.sig() ?? "") : "";
    } catch (err) {
      layerError(l, "sig", err);
    }
    return `${l.id}:${vis}:${sig}`;
  }).join(";");
  const cacheKey = () =>
    `${state.lens?.id ?? "terrain"}|${state.lens2?.id ?? ""}|${state.band ? state.band.join(",") : ""}|${showRes() ? 1 : 0}|${state.clean ? 1 : 0}|${dpr}|${cam.w}x${cam.h}` +
    `|${state.selectedCity?.id ?? ""}|${state.selectedState ?? ""}|${siteCard?.current ? `${siteCard.current.layer}:${siteCard.current.info.id}` : ""}|${resourceFilterSig(effectiveResourceFilter(state.resourceFilter, state.resourceExclude))}|${layersSig()}`;

  // The open card's pin on a camera: [x, y, width of the name beside it] in css px, or null (a region has a ring instead).
  function pinAt(at) {
    const site = siteCard?.current;
    return site && !site.info.ring ? [...at.toScreen(site.info.x, site.info.y), site.labelW * textScale()] : null;
  }
  // The names of cities step back where the map writes others: the rivers and ranges of the whole country, or what a lesson speaks of (ext/explore/stepMarks.js).
  const stepBack = (s) => state.lessonNames || state.physical && !state.lens && w.grid.R * s < 8;
  // Where the city banners stand on the static layer `vp` (css px of its canvas), so no name is written under one.
  function bannerBoxes(vp) {
    if (state.clean) return [];
    const [ox, oy] = [vp.x0 * vp.s, vp.y0 * vp.s];
    const at = { scale: vp.s, w: vp.cssW, h: vp.cssH, toScreen: (x, y) => [x * vp.s - ox, y * vp.s - oy] };
    const pin = pinAt(at), z = textScale();
    // The opened pin writes its own name (ui/siteCard.js): the layer does not write it once more.
    const named = pin ? [{ x: pin[0] - 12, y: pin[1] - 40 * z, w: pin[2] + 26, h: 40 * z, city: { name: siteCard.current.item?.data?.name ?? siteCard.current.item?.name ?? "" } }] : [];
    return [...named, ...drawBanners(ctx, at, w, { ...state, ...((stepBack(vp.s) || state.lens?.past) && { cities: [] }), hoverCell: -1, bannerBounds: null, pin }, nation.yields, nation, { layoutOnly: true })];
  }

  // lead: [-1|0|1, -1|0|1], the direction a pan ran off the cache; the new cache reaches further that way (and less
  // the other way, same size), so a steady pan re-renders less often.
  function renderStatic(lead = null) {
    const t0 = performance.now();
    const s = cam.scale;
    const v = cam.view();
    const m = CACHE_MARGIN / s;
    const ox = lead ? lead[0] * PAN_LEAD * m : 0, oy = lead ? lead[1] * PAN_LEAD * m : 0;
    const vp = {
      x0: v.x0 - m + ox, y0: v.y0 - m + oy, x1: v.x1 + m + ox, y1: v.y1 + m + oy, s, dpr,
      cssW: cam.w + 2 * CACHE_MARGIN, cssH: cam.h + 2 * CACHE_MARGIN,
    };
    const W = Math.ceil(vp.cssW * dpr), H = Math.ceil(vp.cssH * dpr);
    if (cache.cv.width !== W || cache.cv.height !== H) {
      cache.cv.width = W;
      cache.cv.height = H;
    }
    const hitsOut = {};
    drawStatic(cctx, vp, w, {
      lens: state.lens, showResources: showRes(), resourceFilter: effectiveResourceFilter(state.resourceFilter, state.resourceExclude),
      selectedCity: state.selectedCity, hits: hitsOut, layers: shownLayers(), app,
      cities: !state.clean, labels: !state.clean && !stepBack(s), banners: () => bannerBoxes(vp),
    });
    cache.hits = { resources: hitsOut.resources || [] };
    if (state.lens2) {
      // The same view once more in the second lens's colours, on a canvas of its own; draw() shows its right-hand part.
      second.w ??= Object.create(w); // its own colours, everything else shared
      if (second.lens !== state.lens2) { applyLens(second.w, state.lens2, null); second.lens = state.lens2; }
      if (second.cv.width !== W || second.cv.height !== H) { second.cv.width = W; second.cv.height = H; }
      drawStatic(second.ctx, vp, second.w, {
        lens: state.lens2, showResources: showRes(), resourceFilter: effectiveResourceFilter(state.resourceFilter, state.resourceExclude),
        selectedCity: state.selectedCity, layers: shownLayers(), app, cities: !state.clean, labels: !state.clean, banners: () => bannerBoxes(vp),
      });
    }
    cache.vp = vp;
    cache.key = cacheKey();
    showHints(vp);
    record(perf.static, performance.now() - t0);
  }

  const mapHints = initMapHints({
    zoomIn: () => { cam.flyTo(cam.x, cam.y, 12 / w.grid.R, 600); moved(); requestDraw(); },
    home: () => {
      if (isMobile()) { siteCard.close(); clearSelection(); } // its card would cover half of the country
      app.home();
    },
  });
  const showHints = (vp) => mapHints({
    Rpx: w.grid.R * vp.s, clean: state.clean, layers: staticLayers,
    // An advisor that draws its own circles (link.js createBubbles) already shows them.
    noResources: showRes() && Boolean(state.resourceFilter) && !cache.hits.resources.length && !overlays.some((o) => String(o.id).startsWith("cn-")), far: userMoved && cam.scale >= fitScale() * 1.6,
  });

  const scheduleWarm = createWarmUp({
    cam, margin: CACHE_MARGIN, dpr: () => dpr, busy: () => gestureZoom, sig: cacheKey,
    paint(ctx, vp) {
      const t0 = performance.now();
      mapRender.warmSprites(ctx, vp, w, { lens: state.lens, selectedCity: state.selectedCity, layers: staticLayers, app });
      record(perf.warm, performance.now() - t0);
    },
  });

  function record(list, ms) {
    list.push(ms);
    if (list.length > 60) list.shift();
  }

  function draw(moving) {
    const t0 = performance.now();
    const v = cam.view();
    const c = cache.vp;
    const sameKey = c && cache.key === cacheKey();
    const covers = sameKey && v.x0 >= c.x0 && v.y0 >= c.y0 && v.x1 <= c.x1 && v.y1 <= c.y1;
    const ratio = c ? cam.scale / c.s : 1;
    // Re-render when the cache misses the view, when the zoom has settled, or when a zoom-in gets too blurry.
    // A pinch counts as moving: the scale changes every pointer event, and re-rendering each one would stall.
    const settling = moving || gestureZoom;
    if (!covers || (!settling && Math.abs(ratio - 1) > 1e-3) || ratio > 2) {
      // A pure pan (same layer, same zoom) that ran off an edge: lead the new cache in that direction.
      const pan = sameKey && cam.scale === c.s && !gestureZoom
        ? [v.x0 < c.x0 ? -1 : v.x1 > c.x1 ? 1 : 0, v.y0 < c.y0 ? -1 : v.y1 > c.y1 ? 1 : 0] : null;
      renderStatic(pan);
      if (!settling) scheduleWarm();
    }

    const vp = cache.vp;
    const k = cam.scale / vp.s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = OCEAN_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    const [dx, dy] = cam.toScreen(vp.x0, vp.y0);
    ctx.drawImage(cache.cv, dx, dy, vp.cssW * k, vp.cssH * k);
    if (state.lens2) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cam.w * state.split, 0, cam.w, cam.h);
      ctx.clip();
      ctx.drawImage(second.cv, dx, dy, vp.cssW * k, vp.cssH * k);
      ctx.restore();
    }

    const s = cam.scale;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (cam.w / 2 - cam.x * s), dpr * (cam.h / 2 - cam.y * s));
    drawOverlay(ctx, cam, w, state);
    if (state.highlight) drawHighlight(ctx, cam, w, state, { resourceHits: cache.hits.resources, items: resources?.items, cityById });
    if (overlays.length) drawOverlays(ctx, cam, overlays, app, { dpr, zMax: 100 });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Plates of cities beside an open dock stay clear of it (desktop docks only; phones use a bottom sheet).
    const d = isMobile() ? null : dockState();
    state.bannerBounds = d && d.open ? { x0: d.l, x1: cam.w - d.r } : null;
    state.pin = pinAt(cam);
    hits = state.clean ? [] : drawBanners(ctx, cam, w, stepBack(s) || state.lens?.past ? { ...state, cities: [] } : state, nation.yields, nation);
    if (overlays.length) drawOverlays(ctx, cam, overlays, app, { dpr, zMin: 100 });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    minimap.draw();
    record(perf.frame, performance.now() - t0);
  }

  function frame(now) {
    queued = false;
    const dt = lastFrame ? (now - lastFrame) / 1000 : 1 / 60;
    const moving = cam.step(dt);
    draw(moving);
    lastFrame = moving ? now : 0;
    const camSig = `${cam.x},${cam.y},${cam.scale}`;
    if (camSig !== lastCamSig) {
      lastCamSig = camSig;
      emitCamera();
    }
    // The link follows a flight's destination (written right away), and otherwise the camera itself, debounced so
    // it catches up once a pan or zoom settles. Re-scheduling on every flight frame would hold it back until landing.
    const f = cam.flight;
    const urlCamSig = f ? `f${f.x1},${f.y1},${f.s1}` : camSig;
    if (urlCamSig !== lastUrlCamSig) {
      lastUrlCamSig = urlCamSig;
      url.schedule();
    }
    if (moving) requestDraw();
    else if (selectionAnimates() && !document.hidden && !animTimer) {
      // Keep the selected state's border highlight animating, at a gentle frame rate.
      animTimer = setTimeout(() => { animTimer = 0; requestDraw(); }, SELECT_ANIM_MS);
    }
  }
  // render/map.js says whether the selected state's border pulses (off with prefers-reduced-motion).
  function selectionAnimates() {
    if (typeof mapRender.isAnimating === "function") return !!mapRender.isAnimating(state);
    return state.selectedState != null && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  initRecovery([ctx, cctx, minimap.canvas.getContext("2d"), minimap.base.getContext("2d")], () => {
    cache.key = null;
    minimap.rebuild();
    window.dispatchEvent(new Event("bv-repaint"));
    window.dispatchEvent(new Event("resize")); // the small canvases (legend, charts) paint themselves again on this
  });
  function requestDraw() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(frame);
    }
  }

  // --- view ----------------------------------------------------------------------------------------------------
  // Home view: the land's bounding box framed in the visible area (below the top bar, above the mobile dock), with
  // extra room left and right so the coastal city banners (~120 px, centred on the city) are not clipped.
  const HOME_M = 190; // fallback frame if the world has no owned cells: world.json margin is 200 km
  const HOME_PAD_X = 92;
  const HOME_PAD_Y = 26;
  const landBox = (() => {
    const g = w.grid, own = w.raw.owner;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < g.size; i++) {
      if (!(own[i] >= 0)) continue;
      const x = g.cx(i), y = g.cy(i);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (!Number.isFinite(x0)) return { x0: HOME_M, y0: HOME_M, x1: world.width - HOME_M, y1: world.height - HOME_M };
    return { x0: x0 - g.R, y0: y0 - g.R, x1: x1 + g.R, y1: y1 + g.R };
  })();
  // Portrait phones: start a little closer in, with less room beside the land than on wide screens.
  const isPortraitPhone = () => cam.w <= 700 && cam.h > cam.w * 1.15;
  const PORTRAIT_ZOOM = 1.14; // all of India stays on screen, edge to edge
  // The scale that frames the whole land in the visible area (URL zoom levels are relative to it).
  const fitIn = (a, padFrac = 0.1) => {
    const padX = Math.min(HOME_PAD_X, (a.x1 - a.x0) * padFrac);
    const s = Math.min((a.x1 - a.x0 - 2 * padX) / (landBox.x1 - landBox.x0), (a.y1 - a.y0 - 2 * HOME_PAD_Y) / (landBox.y1 - landBox.y0));
    return s > 0 && Number.isFinite(s) ? s : cam.scale || 1;
  };
  const fitScale = () => fitIn(visibleArea(false, false));
  // The furthest zoom-out allowed: a bit beyond the home view, and always far enough that the whole country fits
  // beside open docks (an advisor dashboard at 1024 px leaves only ~560 px of map).
  function updateMinScale(fs = fitScale()) {
    const base = fs * (isPortraitPhone() ? 0.9 : 0.6);
    const d = dockState();
    const docked = d.open ? fitIn(visibleArea(false, d), 0.08) * 0.9 : Infinity;
    cam.minScale = Math.min(base, docked);
  }
  // Centre and scale of the home view.
  function homeView() {
    const fs = fitScale();
    const a = visibleArea(false, false, true); // clear of the toolbar, which would hide the south of India
    const s = isPortraitPhone() ? fs * PORTRAIT_ZOOM : Math.min(fs, fitIn(a));
    // The welcome card stands over the west on a narrow window: the land moves beside it, for as long as it is there.
    const card = document.getElementById("welcome"), edge = !isMobile() && card && !card.hidden ? card.getBoundingClientRect().right : 0;
    if (edge && (a.x0 + a.x1) / 2 - ((landBox.x1 - landBox.x0) / 2) * s < edge + 40 && a.x1 - edge > 400) {
      a.x0 = edge;
      return viewIn(a, Math.min(fs, fitIn(a, 0.04)), fs);
    }
    return viewIn(a, s, fs);
  }
  function viewIn(a, s, fs) {
    const cx = (landBox.x0 + landBox.x1) / 2, cy = (landBox.y0 + landBox.y1) / 2;
    // Put the land's centre in the middle of the visible area, not of the whole canvas.
    return { x: cx - ((a.x0 + a.x1) / 2 - cam.w / 2) / s, y: cy - ((a.y0 + a.y1) / 2 - cam.h / 2) / s, s, fs };
  }
  function home() {
    if (!(cam.w > 160 && cam.h > 160)) return false; // hidden or still being laid out
    const h = homeView();
    cam.stop();
    cam.scale = h.s;
    cam.fitScale = h.fs;
    updateMinScale(h.fs);
    cam.x = h.x;
    cam.y = h.y;
    return true;
  }

  function resize() {
    dpr = window.devicePixelRatio || 1;
    const cw = Math.max(1, innerWidth), ch = Math.max(1, innerHeight);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    cam.resize(cw, ch);
    // Keep refitting until the user has moved the map (the first layout may be tiny or hidden).
    if (!userMoved || !(cam.scale > 0)) home();
    else updateMinScale();
    requestDraw();
    events.emit("resize", { w: cam.w, h: cam.h, dpr });
  }

  function moved() {
    userMoved = true;
    dockFramed = false;
    hideTooltip();
    url.schedule();
  }

  // The part of the screen not covered by the top bar, the docks (app.ui.dock) and an open panel / bottom sheet
  // (css px). Open docks always count (an extension's dashboard covers the map whether or not a panel is open);
  // only the home fit calls visibleArea(false, false), so URL zoom levels stay comparable.
  const TOOLBAR = 40; // px of the bottom that the toolbar takes, on a desktop
  const panelShown = () => !!panelEl && !panelEl.hidden;
  const NO_DOCKS = { l: 0, r: 0, open: false };
  const dockState = () => (ui
    ? { l: ui.dockWidth("left") || 0, r: ui.dockWidth("right") || 0, open: !!(ui.isDockOpen("left") || ui.isDockOpen("right")) }
    : NO_DOCKS);

  // Docks opening, closing or changing width change the usable map area. Unless something is already flying the
  // camera (an extension framing its own view right after docking), keep the map readable:
  //  * from the home view (or a view this function framed), fit the whole land into what is left, and go back home
  //    when the last dock closes;
  //  * otherwise keep whatever was in the middle of the usable area in the middle (on phones this lifts the map
  //    above the bottom sheet).
  let lastDocks = NO_DOCKS;
  function onDocksChanged() {
    const prevD = lastDocks, now = dockState();
    lastDocks = now;
    if (prevD.l === now.l && prevD.r === now.r && prevD.open === now.open) return;
    updateMinScale();
    if (cam.moving || !(cam.w > 160 && cam.h > 160) || !(cam.scale > 0)) return;
    const panel = panelShown();
    const a = visibleArea(panel, now);
    const acx = (a.x0 + a.x1) / 2, acy = (a.y0 + a.y1) / 2;
    if (!userMoved || dockFramed) {
      if (now.open) {
        const h = homeView();
        const fit = fitIn(a, 0.08);
        const s = cam.clampScale(Math.min(h.s, fit));
        const cx = (landBox.x0 + landBox.x1) / 2, cy = (landBox.y0 + landBox.y1) / 2;
        cam.flyTo(cx - (acx - cam.w / 2) / s, cy - (acy - cam.h / 2) / s, s, 450);
        userMoved = true;
        dockFramed = true;
      } else if (dockFramed) {
        const h = homeView();
        cam.flyTo(h.x, h.y, h.s, 450);
        userMoved = false;
        dockFramed = false;
      }
    } else {
      const p = visibleArea(panel, prevD);
      const [wx, wy] = cam.toWorld((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2);
      const s = cam.scale;
      cam.flyTo(wx - (acx - cam.w / 2) / s, wy - (acy - cam.h / 2) / s, s, 350);
    }
    requestDraw();
  }
  // `docks`: true = the docks as they are now, false = none, or a dockState()-shaped object.
  // toolbar: leave the bottom toolbar out too (the zoom of links, fitScale, never does).
  function visibleArea(panelOpen = panelShown(), docks = true, toolbar = docks !== false) {
    const d = docks === true ? dockState() : docks || NO_DOCKS;
    if (isMobile()) {
      const sheet = panelOpen || d.open;
      const card = docks && !d.open ? document.getElementById("site-card") : null, top = card && !card.hidden ? card.getBoundingClientRect().top : 0;
      if (top > 200) return { x0: 0, y0: topbarH() + legendTop(), x1: cam.w, y1: top };
      return { x0: 0, y0: topbarH() + (docks ? legendTop() : 0), x1: cam.w, y1: sheet ? cam.h * 0.45 : cam.h - 56 };
    }
    const dl = d.l, dr = d.r;
    const x1 = cam.w - dr - (panelOpen && cam.w > 760 ? PANEL_W : 0);
    return { x0: Math.min(dl, x1 - 100), y0: topbarH(), x1, y1: cam.h - (toolbar ? TOOLBAR : 0) };
  }

  // Fly so that world point (x, y) lands in the middle of the visible area at scale s.
  function flyToVisible(x, y, s, ms = 750, a = visibleArea()) {
    updateMinScale();
    s = cam.clampScale(s);
    hideTooltip();
    const vx = (a.x0 + a.x1) / 2, vy = (a.y0 + a.y1) / 2;
    cam.flyTo(x - (vx - cam.w / 2) / s, y - (vy - cam.h / 2) / s, s, ms);
    userMoved = true;
    dockFramed = false;
    requestDraw();
  }

  function focusCity(city) {
    const s = Math.min(cam.maxScale, Math.max(cam.scale, 0.8));
    flyToVisible(w.grid.cx(city.cell), w.grid.cy(city.cell), s);
  }

  const stateBoxes = new Map();
  function stateBox(idx) {
    if (stateBoxes.has(idx)) return stateBoxes.get(idx);
    const g = w.grid;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < g.size; i++) {
      if (w.raw.owner[i] !== idx) continue;
      const x = g.cx(i), y = g.cy(i);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const box = Number.isFinite(x0) ? { x0: x0 - g.R, y0: y0 - g.R, x1: x1 + g.R, y1: y1 + g.R } : null;
    stateBoxes.set(idx, box);
    return box;
  }

  // Frame a km rectangle in the visible area, with extra css-px padding on each side. Returns the target scale.
  function fitBounds(x0, y0, x1, y1, { padLeft = 24, padRight = 24, padTop = 24, padBottom = 24, maxScale = cam.maxScale, ms = 750 } = {}) {
    hideTooltip();
    updateMinScale();
    const a = visibleArea();
    const ax0 = a.x0 + padLeft, ax1 = a.x1 - padRight, ay0 = a.y0 + padTop, ay1 = a.y1 - padBottom;
    const bw = Math.max(1e-6, x1 - x0), bh = Math.max(1e-6, y1 - y0);
    let s = Math.min(Math.max(20, ax1 - ax0) / bw, Math.max(20, ay1 - ay0) / bh);
    s = cam.clampScale(Math.min(maxScale, s));
    const vx = (ax0 + ax1) / 2, vy = (ay0 + ay1) / 2;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    cam.flyTo(cx - (vx - cam.w / 2) / s, cy - (vy - cam.h / 2) / s, s, ms);
    userMoved = true;
    dockFramed = false;
    requestDraw();
    return s;
  }

  // The box of a district's hexes; of the hex it lies in when it is smaller than one.
  function districtBox(k) {
    let b = null;
    w.raw.county.forEach((c, i) => {
      if (c !== k) return;
      const x = w.grid.cx(i), y = w.grid.cy(i), R = w.grid.R;
      b = b ? { x0: Math.min(b.x0, x - R), y0: Math.min(b.y0, y - R), x1: Math.max(b.x1, x + R), y1: Math.max(b.y1, y + R) }
        : { x0: x - R, y0: y - R, x1: x + R, y1: y + R };
    });
    const at = b ? null : districtRow(k)?.cell; // the hex it lies in, which another district holds
    if (Number.isInteger(at)) { const x = w.grid.cx(at), y = w.grid.cy(at), R = w.grid.R; b = { x0: x - R, y0: y - R, x1: x + R, y1: y + R }; }
    return b;
  }

  // Frame a state, or one of its districts with some of what lies around it.
  function focusState(idx, district = null) {
    const d = district != null ? districtBox(district) : null;
    const m = 3 * w.grid.R;
    const b = d ? { x0: d.x0 - m, y0: d.y0 - m, x1: d.x1 + m, y1: d.y1 + m } : stateBox(idx);
    if (!b) return;
    const a = visibleArea(true), site = document.getElementById("site-card");
    if (!isMobile() && site && !site.hidden) a.x0 = Math.max(a.x0, site.getBoundingClientRect().right); // opened from a card: clear of that too
    const pad = 36;
    const s = Math.min((a.x1 - a.x0 - 2 * pad) / (b.x1 - b.x0), (a.y1 - a.y0 - 2 * pad) / (b.y1 - b.y0));
    flyToVisible((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, Math.min(2.2, Math.max(fitScale(), s * 0.85)), 750, a); // a little context around it
  }

  // --- lens ------------------------------------------------------------------------------------------------------
  registerStaticLayer(patternLayer(w.grid, w.raw.owner, (lens) => (lens === state.lens ? state.band : null)));
  registerStaticLayer(districtNamesLayer(w, () => state.quiet));
  const dock = initLensDock({
    lenses: lensFile, sources: sources || [], w,
    onPick: (lens) => setLens(lens),
    onBand: (band) => setBand(band),
    onPatterns: () => requestDraw(),
    onLegend: (el, lens) => app.onLegend?.(el, lens), // ext/explore/lensTable.js
  });

  let minimapQueued = false;
  const rebuildMinimap = () => {
    if (minimapQueued) return;
    minimapQueued = true;
    requestAnimationFrame(() => { minimapQueued = false; minimap.rebuild(); });
  };

  function setLens(lens) {
    const changed = lens !== state.lens;
    if (changed) welcome?.close();
    state.lens = lens;
    state.band = null;
    applyLens(w, lens, null);
    dock.render(lens, null);
    rebuildMinimap();
    describeCanvas();
    requestDraw();
    url.schedule();
    if (lens && Object.values(DISTRICT_LENS).includes(lens.id)) loadData("counties").then(() => app.rehover?.()); // the tooltip shows the district's own figure
    if (changed) redrawDistrict();
    if (changed) {
      events.emit("lens", lens);
      announce(lens ? pick(`Map coloured by ${lens.name}`, `नक्शा अब ${drawn(lens.name)} दिखा रहा है`) + (lens.unit ? `, ${drawn(lens.unit)}` : "") : pick("Lens off, showing terrain", "लेंस बंद, भूभाग दिख रहा है"));
    }
  }

  /** The open district's card once more, whose head has the figures of the lenses that are on. */
  function redrawDistrict() {
    if ((state.selectedDistrict == null && state.selectedState == null) || !reopenPanel || panelEl.hidden) return;
    const top = panelEl.scrollTop;
    reopenPanel();
    panelEl.scrollTop = top;
  }

  function setBand(band) {
    if (!state.lens) return;
    state.band = band;
    applyLens(w, state.lens, band);
    rebuildMinimap();
    requestDraw(); // the cache key includes the band, so the static layer re-renders
  }

  // --- selection -------------------------------------------------------------------------------------------------
  const announceEl = document.getElementById("announce");
  const announce = (text) => {
    announceEl.textContent = "";
    setTimeout(() => (announceEl.textContent = text), 30);
  };
  // "Pune selected": what every selection says, by name.
  const announceSelected = (name, more = "") => announce(pick(`${name} selected.`, `${name} चुना गया।`) + (more ? ` ${more}` : ""));
  const stateName = (idx) => states?.[idx]?.name || w.raw.states[idx]?.name || "State";

  function describeCanvas() {
    const parts = [pick("Hex map of India", "भारत का षट्भुज नक्शा"), state.lens ? pick(`coloured by the ${state.lens.name} lens`, `${drawn(state.lens.name)} के रंगों में`) : pick("showing terrain", "भूभाग दिख रहा है")];
    const name = state.selectedCity?.name ?? (state.selectedDistrict != null ? w.raw.counties[state.selectedDistrict].name : state.selectedState != null ? stateName(state.selectedState) : null);
    if (name) parts.push(pick(`${name} selected`, `${placeName(name)} चुना गया`));
    canvas.setAttribute("aria-label", parts.join(", "));
    nameTab();
  }

  // The tab, the history and a bookmark say what is open: the place, else the lens, else what the site is.
  function nameTab() {
    const site = siteCard?.current?.name, place = state.selectedCity?.name ?? (state.selectedDistrict != null ? w.raw.counties[state.selectedDistrict].name : state.selectedState != null ? stateName(state.selectedState) : null);
    const what = site ? drawn(placeName(site)) : place ? placeName(place) : state.lens ? drawn(state.lens.name) : null;
    document.title = what ? `${what} · ${pick("Bharatvarsh", "भारतवर्ष")}` : pick("Bharatvarsh: The real India, drawn like a game map", "भारतवर्ष: असली भारत, खेल के नक्शे जैसा");
  }

  const panelCtx = () => ({
    w, nation, states, cities, resources: resources?.items,
    onClose: () => clearSelection(),
    onPedia: () => pedia.open("Yields"),
    onState: (idx) => selectState(idx, { fly: true }),
    onCity: (city) => selectCity(city, { fly: true }),
    onPlace: (x, y) => flyToVisible(x, y, Math.max(cam.scale, 4)),
    onRank: () => rankDistricts(),
    onRanks: (abbr) => app.explore?.mystate.show(abbr),
    onAges: () => extensionsIn.then(() => app.explore?.ages.open()),
    since1901: (el, place) => extensionsIn.then(() => app.explore?.people.card(el, place)), // ext/moving/people.js
    onBrief: () => showBrief(),
    onNeighbour: () => app.explore?.compare.withNeighbour(w.raw.counties[state.selectedDistrict].code), onPoster: () => extensionsIn.then(() => app.explore?.picture.open("poster")),
    onCite: () => citeView(),
    near: nearPlaces,
    honours: (kind, what) => app.honours?.(kind, what) || "",
    onPlaceEntry: (e) => pickPlace(app, e),
    // The lists of ui/placesHere.js: the search entries, the regions, and a state's rivers.
    entries: () => allPlaces(),
    regions: () => (regionList ??= regionItems(w.raw.projection)),
    riversOf: (idx) => loadData("waters").then((f) => riverEntries(riversIn(f, w.grid, w.raw.owner.flatMap((o, i) => (o === idx ? [i] : []))))),
    onRegion: (r) => { r.kind ? pickPlace(app, r) : app.openSite("regions", r.id, { fly: true, focus: true }); },
  });
  let regionList = null;
  // Rivers as search entries, so that a button opens one just as the search box does.
  const riverEntries = (list) => allPlaces().then((all) => {
    const by = new Map(all.filter((e) => e.kind === "river").map((e) => [e.id, e]));
    return list.filter((r) => by.has(r.id)).map((r) => ({ ...by.get(r.id), km: r.km })).sort((a, b) => b.weight - a.weight); // the great rivers first
  });

  const { allPlaces, nearPlaces, rankDistricts, showBrief, citeView } = createPlaceActions({
    app: () => app, w, state, states, nation, resources, flushUrl: () => url.flush(), loadData, stateName, districtRow, toast: (msg) => toast(msg),
  });

  /** A card is about to open: the legend folds, and on a phone the card of a place, which would stand in front, closes. */
  function makeRoom() {
    dock.fold();
    if (isMobile()) siteCard?.close();
  }

  function selectCity(city, { fly = true } = {}) {
    if (!city) return clearSelection();
    makeRoom();
    state.selectedCity = city;
    state.selectedState = null;
    app.panels.city(city, panelCtx());
    if (fly && city.cell != null) focusCity(city);
    announceSelected(placeName(city.name), city.full && city.full !== city.name && lang() !== "hi" ? city.full : "");
    afterSelect();
    focusPanel();
  }

  // The clicked district (index into world.json counties) as a counties.json row object, or null.
  function districtRow(k) {
    const d = app.data?.counties;
    if (k == null || k < 0 || !d?.rows?.[k]) return null;
    return Object.fromEntries(d.columns.map((c, j) => [c, d.rows[k][j]]));
  }

  // Districts smaller than a hex own none, so no click can hit them. The panel lists those of the state, and those
  // whose own place is the clicked hex even when a neighbouring state holds it (Puducherry inside Viluppuram).
  const districtHexes = new Set(w.raw.county);
  function smallDistricts(idx, cell) {
    const d = app.data?.counties;
    if (!d?.rows) return [];
    const at = d.columns.indexOf("cell"), code = w.raw.states[idx].code;
    return w.raw.counties.flatMap((c, k) =>
      !districtHexes.has(k) && (c.state === code || (cell != null && d.rows[k][at] === cell)) ? [{ k, name: c.name }] : []);
  }

  let extensionsDone;
  const extensionsIn = new Promise((done) => { extensionsDone = done; });
  let reopenPanel = null; // redraws the open district card, whose head shows the lens that is on
  const cellsOfDistrict = new Map();
  function districtCells(k, row) {
    if (!cellsOfDistrict.size) w.raw.county.forEach((c, i) => { if (c >= 0) cellsOfDistrict.has(c) ? cellsOfDistrict.get(c).push(i) : cellsOfDistrict.set(c, [i]); });
    return cellsOfDistrict.get(k) || (Number.isInteger(row?.cell) ? [row.cell] : []);
  }

  // What the lens that is on says of district k: {value, own, hexes}, or null (facts.js lensInDistrict).
  function lensOfDistrict(k, row = districtRow(k), lens = state.lens) {
    if (lens?.ofDistrict) return { value: lens.ofDistrict[k], own: true, hexes: 0 }; // two lenses in one map
    const col = lens && Object.keys(DISTRICT_LENS).find((c) => DISTRICT_LENS[c] === lens.id);
    return lensInDistrict(lens, row, districtCells(k, row), col);
  }

  function selectState(idx, { fly = false, cell = null, district = null } = {}) {
    if (idx == null || !w.raw.states[idx]) return clearSelection();
    makeRoom();
    state.selectedCity = null;
    state.selectedState = idx;
    // A cell owned by one state but sampled into another state's district (border slivers) shows the state only.
    let k = cell != null && cell >= 0 ? w.raw.county[cell] : -1;
    if (k >= 0 && w.raw.counties[k]?.state !== w.raw.states[idx].code) k = -1;
    if (district != null) k = district;
    state.selectedDistrict = k >= 0 ? k : null;
    const open = () => {
      const d = districtRow(state.selectedDistrict);
      const ctx = { ...panelCtx(), districtFields: app.data?.counties?.fields || null,
        beside: { state: states?.[idx], india: nation.nation, peers: peersOf(app.data?.counties, w.raw.states[idx]?.abbr), all: peersOf(app.data?.counties, null) }, districtNames2011: app.data?.counties?.census_2011_names,
        smallDistricts: smallDistricts(idx, cell).filter((s) => s.k !== state.selectedDistrict),
        onDistrict: (j) => selectState(w.raw.states.findIndex((s) => s.code === w.raw.counties[j].state), { district: j, fly: true }) };
      if (!d) return app.panels.state(idx, { ...ctx, lens: state.lens, lensOfState: (i) => Promise.all([extensionsIn, loadData("counties")]).then(() => (l) => app.explore?.table.ofState(typeof l === "string" ? lensById.get(l) : l, i) || null) });
      const kd = state.selectedDistrict, name = w.raw.counties[kd].name, lens = state.lens;
      const mine = new Set(districtCells(kd, d)); // of the small districts, those on this district's own hexes
      const at = Number.isInteger(d.cell) ? d.cell : districtCells(kd, d)[0]; // a hex near its middle
      app.panels.district(d, { ...ctx, smallDistricts: ctx.smallDistricts.filter((s) => mine.has(districtRow(s.k)?.cell)), stateIdx: idx, k: kd, standout: standoutSections(app, kd), lens, lensValue: lensOfDistrict(kd, d),
        lens2: state.lens2, lensValue2: state.lens2 ? lensOfDistrict(kd, d, state.lens2) : null,
        rainYear: d?.rainfall_recent ?? null,
        rivers: () => loadData("waters").then((f) => riverEntries(riversIn(f, w.grid, districtCells(kd, d)))),
        rain: at == null ? null : async (el) => {
          await extensionsIn; // a link may open the card before the live weather is there
          if (el.isConnected) app.paintRain?.(el, w.grid.cx(at), w.grid.cy(at), pick("in the middle of the district", "ज़िले के बीच में"));
        },
        cityMap: () => extensionsIn.then(() => { const c = cities.find((x) => x.id === d.city); return c && app.cityMap?.button(c.id, c.name); }),
        women: () => extensionsIn.then(() => (id) => app.explore?.table.ofDistrict(lensById.get(id), kd, idx) || null),
        places: () => allPlaces().then((list) => inDistrict(list, name, w.raw.states[idx].name)) });
    };
    reopenPanel = open;
    open();
    if (!app.data?.counties) {
      loadData("counties").then(() => { if (state.selectedState === idx && state.selectedDistrict === (k >= 0 ? k : null)) open(); });
    }
    if (fly) focusState(idx, state.selectedDistrict);
    const dName = state.selectedDistrict != null ? placeName(w.raw.counties[state.selectedDistrict].name) : "";
    announceSelected(`${dName ? pick(`${dName} district, `, `${dName} ज़िला, `) : ""}${placeName(stateName(idx))}`);
    afterSelect();
    focusPanel();
  }

  function clearSelection() {
    const had = state.selectedCity || state.selectedState != null;
    state.selectedCity = null;
    state.selectedState = null;
    state.selectedDistrict = null;
    app.panels.close();
    if (had) announce(pick("Selection closed.", "चयन बंद किया गया।"));
    afterSelect();
  }

  let quietFocus = false; // true while the address is being applied
  let lastSelSig = "";
  function afterSelect() {
    if (state.selectedCity || state.selectedState != null) welcome?.close();
    hideTooltip();
    describeCanvas();
    requestDraw();
    url.schedule();
    events.emit("viewed", null); // any place opened, a district too (Compare starts from the last ones)
    const sig = state.selectedCity ? `c${state.selectedCity.id}` : state.selectedState != null ? `s${state.selectedState}` : "";
    if (sig !== lastSelSig) {
      lastSelSig = sig;
      events.emit("select", state.selectedCity ? { kind: "city", city: state.selectedCity }
        : state.selectedState != null ? { kind: "state", index: state.selectedState, state: states?.[state.selectedState] ?? null, info: w.raw.states[state.selectedState] }
          : null);
    }
  }

  installSheetSwipe(() => clearSelection());
  initExplain();

  // --- URL state -------------------------------------------------------------------------------------------------
  // #state= accepts a state code ("IN-KL"), its short form ("KL", "kl") or a name ("Kerala"). Links keep the form
  // they were opened with; the app itself writes the code.
  function stateFromHash(ref) {
    const t = String(ref ?? "").trim();
    if (!t) return -1;
    const k = stateIndex(w, t.toUpperCase());
    if (k >= 0) return k;
    const name = t.toLowerCase().replace(/[_+]/g, " ");
    const called = (st, i) => (states?.[i]?.name || st.name || "");
    const now = w.raw.states.findIndex((st, i) => called(st, i).toLowerCase() === name);
    return now >= 0 ? now : w.raw.states.findIndex((st, i) => aliasOf(called(st, i)).toLowerCase() === name); // "Kerala", "Orissa"
  }
  let stateHashRef = null; // {idx, raw}: the form of the #state value the current selection came from
  const url = createHashState({
    // What Back closes though the address does not name it (app/api.js).
    panels: () => [pedia, ...(app.explore?.loose() || [])],
    // A flight is not "busy": read() reports its destination. Pans and wheel zooms are, until they settle.
    busy: () => cam.moving && !cam.flight && !held.size,
    say: (msg) => toast(msg, 12000),
    read() {
      const sel = state.selectedCity ? { city: state.selectedCity.id }
        : state.selectedState != null ? {
          state: stateHashRef && stateHashRef.idx === state.selectedState ? stateHashRef.raw : w.raw.states[state.selectedState]?.code,
          district: state.selectedDistrict != null ? w.raw.counties[state.selectedDistrict].code : null,
        } : {};
      return {
        lens: state.lens?.pair ? null : state.lens?.id || null, // two in one map have an address of their own (ext/explore/two.js)
        ...sel,
        // at = [x km, y km, log2(scale / home-fit scale)]; during a flight, where it will land.
        at: userMoved ? (cam.flight ? [cam.flight.x1, cam.flight.y1, Math.log2(cam.flight.s1 / fitScale())]
          : [cam.x, cam.y, Math.log2(cam.scale / fitScale())]) : null,
      };
    },
    apply(p, { initial }) {
      if (!initial) welcome?.close(); // a link asks for something else
      quietFocus = true; // a link or Back moves no focus
      setTimeout(() => { quietFocus = false; });
      const lens = p.lens ? lensById.get(p.lens) || null : null;
      if (/^droughts?$/.test(p.lens || "")) toast(pick(...NO_DROUGHT), 12000); // an old link to a lens that was taken out
      if (lens !== state.lens || state.band) setLens(lens);
      if (lens) dock.remember(lens.id);
      const city = p.city ? cities.find((c) => c.id === p.city) : null;
      const sIdx = p.state ? stateFromHash(p.state) : -1;
      stateHashRef = sIdx >= 0 ? { idx: sIdx, raw: p.state } : null;
      if (city) {
        if (city !== state.selectedCity) selectCity(city, { fly: !p.at });
      } else if (sIdx >= 0) {
        const k = p.district ? w.raw.counties.findIndex((c) => c.code === p.district) : -1;
        const district = k >= 0 ? k : null;
        if (sIdx !== state.selectedState || district !== state.selectedDistrict) selectState(sIdx, { fly: !p.at, district });
      } else if (state.selectedCity || state.selectedState != null) clearSelection();
      if (p.at) {
        // A link typed by hand can hold any number: stay on the map, or the flight there ends in NaN.
        const [x, y] = cam.inside(p.at[0], p.at[1]), z = Math.min(12, Math.max(-6, p.at[2]));
        const s = cam.clampScale(fitScale() * 2 ** z);
        if (initial) {
          cam.stop();
          cam.x = x;
          cam.y = y;
          cam.scale = s;
          cam.clamp();
        } else cam.flyTo(x, y, s, 650);
        userMoved = true;
      } else if (!initial && !city && sIdx < 0) {
        const h = homeView();
        cam.flyTo(h.x, h.y, h.s, 650);
        userMoved = false;
      }
      requestDraw();
    },
  });

  // --- top bar, search, share, help ------------------------------------------------------------------------------
  const setBtn = (id, html) => {
    const b = document.getElementById(id);
    if (b) b.innerHTML = html;
    return b;
  };
  setBtn("btn-share", `${icon("share", "🔗", { size: 15 })}<span class="lbl">Share</span>`);
  const langBtn = setBtn("btn-lang", lang() === "hi" ? "English" : "हिन्दी");
  if (langBtn) langBtn.onclick = () => { url.flush(); setLang(lang() === "hi" ? "en" : "hi"); };
  setBtn("btn-help", icon("help", "?", { size: 15 }));
  setBtn("btn-pedia", `${icon("pedia", "📖", { size: 16 })}<span class="lbl">Almanac</span>`);
  for (const id of ["btn-share", "btn-help", "btn-pedia", "btn-lenses"]) shortLabel(document.getElementById(id));
  const searchIc = document.querySelector(".search-ic");
  if (searchIc) searchIc.innerHTML = icon("search", "🔍", { size: 14 });
  document.querySelector(".search-kbd")?.setAttribute("title", "Press / or Ctrl K to search");

  const search = initSearch({
    cities,
    states: w.raw.states.map((s, i) => ({ name: states?.[i]?.name || s.name, abbr: s.abbr, type: s.type, population: states?.[i]?.population })),
    districts: w.raw.counties.map((d) => ({ name: d.name, state: states?.[stateIndex(w, d.state)]?.name || "" })),
    lenses: lensFile.lenses,
    loadNames: () => loadData("names_hi"),
    distance: (e) => Math.hypot(e.x - cam.x, e.y - cam.y),
    placeAt: (e) => (e.kind === "city" ? e.city : e.kind === "place" ? (e.place.x != null && !e.place.box ? e.place : null) : e.index != null ? middleOf(w, e.kind, e.index) : null),
    announce: (text) => announce(text),
    async loadPlaces() {
      const [list, infra] = await Promise.all([allPlaces(), loadData("infrastructure")]);
      return [...highwayEntries(infra?.roads), ...list];
    },
    onPick(r) {
      welcome.close();
      if (r.kind === "lens") { setLens(r.lens); dock.remember(r.lens.id); r.table ? app.explore?.table.open({ by: r.table }) : showLensHere(); return; }
      // The card or panel of the last place goes first: it says nothing about the new one.
      siteCard.close();
      app.explore?.leave(); // a story or the animals speak of the last place, too
      if (r.kind === "place") {
        if (state.selectedCity || state.selectedState != null) clearSelection();
        canvas.focus({ preventScroll: true }); // until a card takes it
        keyCross(false); // else it reads out what the middle of the map crosses on the way ("Outside India")
        announceSelected(pick(r.place.name, r.place.hi || placeName(r.place.name))); // a river or a lens has no card to say it
        lend(() => pickPlace(app, r.place));
        return;
      }
      if (r.kind === "city") selectCity(r.city, { fly: true });
      else if (r.kind === "district") selectState(stateIndex(w, w.raw.counties[r.index].state), { fly: true, district: r.index });
      else selectState(r.index, { fly: true });
    },
  });

  // A lens picked in the search box: the card of a place says nothing of it and its zoom shows a few hexes. The district of
  // that place opens instead, whose head has the lens's figure, with its whole state in view.
  const districtOfCity = (c) => { const k = w.raw.counties.findIndex((d) => d.code === c.district); return k >= 0 ? k : w.raw.county[c.cell]; };
  function showLensHere() {
    const site = siteCard.current?.info, city = state.selectedCity;
    // (a card that lists several places, such as a pilgrimage circuit, has no district of its own: the country stays)
    let k = site ? (site.list ? null : site.district ?? w.raw.county[w.grid.cellAt(site.x, site.y)]) : city ? districtOfCity(city) : state.selectedDistrict;
    siteCard.close();
    dropLent();
    app.explore?.leave();
    k = w.raw.counties[k ?? -1] ? k : null;
    const idx = k != null ? stateIndex(w, w.raw.counties[k].state) : state.selectedState;
    if (idx != null && idx >= 0) {
      if (k !== state.selectedDistrict || idx !== state.selectedState) selectState(idx, { district: k });
      focusState(idx);
    }
    canvas.focus({ preventScroll: true });
    keyCross(false);
  }

  search.add(topicEntries(w.raw.projection));

  const toastEl = document.getElementById("toast");
  let toastTimer = 0;
  const toast = (msg, ms = 1800) => {
    if (toastEl.classList.contains("ask")) return; // a question stays until it is answered
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.hidden = true), ms);
  };
  // "Could not load …" with a button, until it is pressed. One message for all the files that failed.
  const failures = new Map(); // what failed → how to try again
  const FILE_WORDS = { counties: "the district figures", cities: "the cities", nation: "India's totals", states: "the state figures", lenses: "the lenses", resources: "the mines and plants",
    sources: "the list of sources", floods: "the flood figures", landslides: "the landslide figures", nfhs6: "the newest health figures", more_lenses: "some of the lenses", newer: "the figures of 2025", nearest: "the distances", waters: "the rivers and lakes", mountains: "the mountains", nature: "the forests and parks", transport: "the stations and ports",
    towns: "the towns", heritage: "the temples and forts", infrastructure: "the roads and railways", wonders: "the World Heritage Sites", search: "the names for the search box", names_hi: "the Hindi names", outlines: "the exact borders", relief: "the heights of the ground", place_facts: "the facts of the places", cyclones: "the cyclones", climate_2050: "the climate figures", ages: "the ages", built_up: "the built-up ground", voices: "the recordings", trains: "the trains", eras: "the eras of history" };
  function loadFailed(what, retry) {
    failures.set(what, retry);
    clearTimeout(toastTimer);
    const hi = lang() === "hi";
    toastEl.classList.add("ask");
    toastEl.textContent = hi ? "कुछ आंकड़े नहीं आ पाए। " : `Could not load ${[...new Set([...failures.keys()].flatMap((k) => k.split(", ")).map((k) => FILE_WORDS[k] || "a part of the map"))].join(", ")}. `;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn";
    b.textContent = hi ? "फिर कोशिश करें" : "Retry";
    b.onclick = () => {
      const all = [...failures.values()];
      failures.clear();
      toastEl.classList.remove("ask");
      toastEl.hidden = true;
      new Set(all).forEach((f) => f());
    };
    toastEl.append(b);
    toastEl.hidden = false;
  }
  if (failedAtStart.length) loadFailed(failedAtStart.join(", "), () => location.reload());

  ui = createUi(app, {
    toast,
    // A dock opened, closed or changed width: the usable map area changed.
    onLayout: () => { onDocksChanged(); requestDraw(); events.emit("resize", { w: cam.w, h: cam.h, dpr, docks: true }); },
  });

  // Renders the current view (minus panels) into an offscreen canvas for the share image.
  function renderShareMap(target, W, H, least = 1) {
    const a = visibleArea();
    const [cx, cy] = cam.toWorld((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2);
    const vw = (a.x1 - a.x0) / cam.scale, vh = (a.y1 - a.y0) / cam.scale;
    // Lay the frame out at about the on-screen size and render it at a higher pixel ratio, so banners and labels
    // keep the proportions they have on screen instead of shrinking on a 1600 px canvas.
    const k = Math.min(2, Math.max(least, W / Math.max(1, a.x1 - a.x0)));
    const cssW = W / k, cssH = H / k;
    const snap = new Camera(world.width, world.height);
    snap.resize(cssW, cssH);
    snap.minScale = 1e-6;
    snap.maxScale = 1e6;
    // The image (about 2:1) is wider than most screens. "Contain" framing would pad it with wide bands of
    // off-world fog, "cover" would crop a lot of the view: zoom in from contain until the frame is no wider than
    // the world plus a little (the whole country still fits at home; the vignette sinks the rest into deep
    // water), but never past cover.
    const sContain = Math.min(cssW / vw, cssH / vh), sCover = Math.max(cssW / vw, cssH / vh);
    // ...and, zoomed out, keep the whole height of the land (with the northern banners) in the frame.
    const sNoFog = Math.min(cssW / (world.width * 1.2), (cssH - 40) / (landBox.y1 - landBox.y0));
    snap.scale = Math.min(sCover, Math.max(sContain, sNoFog));
    // Keep the frame (nearly) inside the world rectangle: it may overhang by a tenth of its size, which the
    // vignette turns into open water, so a coastal selection is not shoved against the image edge.
    const fw = cssW / snap.scale, fh = cssH / snap.scale;
    const inside = (c, f, W) => {
      const m = f * 0.1;
      return f >= W + 2 * m ? W / 2 : Math.min(W - f / 2 + m, Math.max(f / 2 - m, c));
    };
    snap.x = inside(cx, fw, world.width);
    snap.y = inside(cy - 14 / snap.scale, fh, world.height); // nudged up: banners stand above their cities
    const shot = { ...state, ...(stepBack(snap.scale) && { cities: [] }), hoverCell: -1 };
    const c = target.getContext("2d");
    c.fillStyle = OCEAN_BG;
    c.fillRect(0, 0, W, H);
    // Map first, then a vignette that sinks any off-world fog at the frame edges into deep water, then banners.
    const s = snap.scale;
    if (typeof snapshot?.renderToCanvas === "function") {
      snapshot.renderToCanvas(target, snap, w, shot, nation, {
        banners: false, dpr: k, scale: s, x: snap.x, y: snap.y, app, overlays: overlays.filter((o) => o.snapshot && (o.z ?? 0) < 100),
        staticLayers: shownLayers().filter((l) => l.snapshot !== false),
      });
    } else {
      const v = snap.view();
      drawStatic(c, { x0: v.x0, y0: v.y0, x1: v.x1, y1: v.y1, s, dpr: k, cssW, cssH }, w, {
        lens: state.lens, showResources: showRes(), layers: shownLayers().filter((l) => l.snapshot !== false), app, snapshot: true, cities: !state.clean, labels: !state.clean,
      });
      c.setTransform(k * s, 0, 0, k * s, k * (cssW / 2 - snap.x * s), k * (cssH / 2 - snap.y * s));
      drawOverlay(c, snap, w, shot, 0);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    shareVignette(c, W, H, snap, k);
    c.setTransform(k, 0, 0, k, 0, 0);
    if (!state.clean) drawBanners(c, snap, w, state.lens?.past ? { ...shot, cities: [] } : shot, nation.yields, nation);
    c.setTransform(1, 0, 0, 1, 0, 0);
    return true;
  }

  // Edge treatment for the share image (device px). Where the frame reaches past the world rectangle, the flat
  // off-world fog fades into deep water; elsewhere a light vignette frames the picture.
  function shareVignette(c, W, H, snap, k) {
    const deep = (a) => `rgba(9,24,42,${a})`;
    const [wx0, wy0] = snap.toScreen(0, 0).map((v) => v * k);
    const [wx1, wy1] = snap.toScreen(world.width, world.height).map((v) => v * k);
    const fade = 70; // px the fade reaches into the world
    const band = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, deep(0.92));
      g.addColorStop(1, deep(0));
      c.fillStyle = g;
      c.fillRect(rx, ry, rw, rh);
    };
    if (wx0 > -fade) band(0, 0, wx0 + fade, 0, 0, 0, Math.max(0, wx0 + fade), H);
    if (wx1 < W + fade) band(W, 0, wx1 - fade, 0, wx1 - fade, 0, W - (wx1 - fade), H);
    if (wy0 > -fade) band(0, 0, 0, wy0 + fade, 0, 0, W, Math.max(0, wy0 + fade));
    if (wy1 < H + fade) band(0, H, 0, wy1 - fade, 0, wy1 - fade, W, H - (wy1 - fade));
    const r = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.55, W / 2, H / 2, Math.hypot(W, H) / 2);
    r.addColorStop(0, deep(0));
    r.addColorStop(1, deep(0.38));
    c.fillStyle = r;
    c.fillRect(0, 0, W, H);
  }

  const shareInfo = () => ({
    renderMap: renderShareMap,
    lens: state.lens,
    pattern: patternsOn() ? patternTile : null,
    formatValue: (lens, t) => formatLensValue(lens, lensValueAt(lens, t)),
    selection: siteCard.current ? { kind: "place", sub: "Place", name: siteCard.current.name }
      : state.selectedDistrict != null ? { kind: "state", sub: pick(`District in ${stateName(state.selectedState)}`, `${placeName(stateName(state.selectedState))} का ज़िला`), name: w.raw.counties[state.selectedDistrict].name }
      : state.selectedCity ? { kind: "city", name: state.selectedCity.name }
      : state.selectedState != null ? { kind: "state", sub: w.raw.states[state.selectedState].type === "ut" ? "Union territory" : "State", name: stateName(state.selectedState) } : null,
  });
  const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const share = initShare({
    button: document.getElementById("btn-share"),
    onPicture: () => extensionsIn.then(() => app.explore?.picture.open("tall")),
    beforeCopy: () => url.flush(),
    fileName: () => {
      const sel = shareInfo().selection;
      return `bharatvarsh-${state.lens?.id || "terrain"}${sel ? "-" + slug(sel.name) : ""}.png`;
    },
    onCite: () => citeView(),
    shareText: () => { const s = shareInfo().selection; return [s?.name, state.lens?.name].filter(Boolean).join(", "); },
    onToast: toast,
  });

  function focusPanel() {
    const p = document.getElementById("city-panel");
    if (!p || p.hidden || quietFocus || p.contains(document.activeElement)) return;
    if (!p.hasAttribute("tabindex")) p.tabIndex = -1;
    p.focus({ preventScroll: true });
  }

  // National reports under the top-bar stats.
  const REOPEN_KEY = "bharatvarsh.reopenReport"; // set just before the US$ switch reloads the page
  const reports = initYieldReports({
    nation, states, cities, lenses: lensFile.lenses, lensVintage: lensFile.vintage,
    // A row picked from a report opens the place's panel; keyboard focus follows it there.
    onState: (idx) => selectState(idx, { fly: true }),
    onCity: (city) => selectCity(city, { fly: true }),
    // Every panel formats its own money: reload with the same address (it holds the view) so all of them follow,
    // and come back to the report the switch is in.
    onUsd: (key) => {
      try { sessionStorage.setItem(REOPEN_KEY, key); } catch { /* storage blocked: the report just closes */ }
      url.flush();
      location.reload();
    },
    onLens: (id) => {
      const lens = lensById.get(id);
      if (!lens) return;
      if (lens !== state.lens) setLens(lens);
      dock.remember(lens.id);
    },
  });

  // First-visit card: what the map is and where to start. Help opens it again.
  welcome = initWelcome({
    find: () => search.focus(),
    tour: () => extensionsIn.then(() => app.explore?.tour.open()),
    story: () => extensionsIn.then(() => app.explore?.stories.open()),
    citymaps: () => extensionsIn.then(() => app.cityMap?.open()),
    study: () => extensionsIn.then(() => app.explore?.study.open()),
    play: () => extensionsIn.then(() => app.explore?.games.open()),
    mystery: () => extensionsIn.then(() => app.explore?.mystery.open()),
    millions: () => app.switchMillions(),
    ask: () => extensionsIn.then(() => app.setMode("advisor", { id: "explorer" })),
  });
  new MutationObserver(() => { if (!userMoved && !isMobile() && !cam.moving) { const h = homeView(); cam.flyTo(h.x, h.y, h.s, 450); requestDraw(); } })
    .observe(document.getElementById("welcome"), { attributes: true, attributeFilter: ["hidden"] });
  // Any button of the bars, the toolbar or the minimap asks for something: the welcome is out of its way.
  document.addEventListener("click", (e) => {
    if (welcome.isOpen && e.target.closest?.("#topbar button, #lens-area button, #minimap-wrap, .minimap-toggle, .whole-btn, .map-hint button")) welcome.close(false);
  }, true);
  document.addEventListener("click", (e) => { if (e.target.closest?.("[data-bigtext]")) setBigText(!bigText()); });
  window.addEventListener("bv-text", () => {
    cache.key = null;
    resize();
    announce(bigText() ? pick("Bigger text on", "बड़े अक्षर चालू") : pick("Bigger text off", "बड़े अक्षर बंद"));
  });
  document.querySelector(".skip[data-bigtext]").setAttribute("aria-pressed", String(bigText()));
  for (const a of document.querySelectorAll("[data-skip]")) {
    a.addEventListener("click", (e) => { // not by the address: it holds the view
      e.preventDefault();
      document.getElementById(a.dataset.skip)?.focus();
    });
  }
  document.getElementById("help").addEventListener("click", (e) => {
    const tour = e.target.closest("[data-tour]");
    if (!tour && !e.target.closest("[data-welcome]")) return;
    help.close();
    tour ? extensionsIn.then(() => { welcome.close(false); app.explore?.tour.open(); }) : welcome.open();
  });

  document.getElementById("btn-home").onclick = () => startAgain();
  document.getElementById("btn-help").onclick = () => help.toggle();
  document.getElementById("btn-pedia").onclick = () => pedia.open();

  // --- the first two rows of the layers menu: resources, and hiding all labels ------------------------------------
  const resBtn = document.getElementById("btn-res"), cleanBtn = document.getElementById("btn-clean");
  const firstRow = (b, sign, text) => { b.innerHTML = `<span class="ml-ic">${icon(sign, "•", { size: 16 })}</span><span class="ml-lbl">${text}</span><span class="ml-switch" aria-hidden="true"></span>`; };
  const syncRow = (b, on) => { b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); };
  const syncRows = () => { // no resource shows while the labels are hidden: then its switch is off too
    syncRow(resBtn, showRes());
    syncRow(cleanBtn, state.clean);
  };
  const setRes = (on) => {
    state.showResources = !!on;
    syncRows();
    requestDraw();
  };
  resBtn.hidden = !w.resources;
  firstRow(resBtn, "resources", "Resources");
  firstRow(cleanBtn, "clean", "Hide labels");
  resBtn.onclick = () => {
    const on = !showRes();
    if (on && state.clean) setClean(false);
    setRes(on);
  };
  // Hide labels (C): everything drawn on top of the land goes, so the land itself is easy to read.
  const setClean = (on) => {
    state.clean = !!on;
    syncRows();
    document.body.classList.toggle("map-clean", state.clean);
    hideTooltip();
    requestDraw();
    url.schedule();
    announce(state.clean ? pick("Labels hidden.", "नाम छिपे हैं।") : pick("Labels shown.", "नाम दिख रहे हैं।"));
  };
  cleanBtn.onclick = () => setClean(!state.clean);
  syncRows();
  url.register("pedia", { get: () => pedia.address, set: (v) => { if (!v) pedia.close(); else if (v !== pedia.address) pedia.openAt(v); } });
  url.register("clean", { get: () => (state.clean ? "1" : null), set: (v) => { if ((v === "1") !== state.clean) setClean(v === "1"); } });
  const mmBtn = document.getElementById("btn-minimap");
  if (mmBtn) {
    mmBtn.innerHTML = icon("terrain", "🗺️", { size: 18 });
    mmBtn.onclick = () => {
      const on = !document.body.classList.contains("minimap-on");
      document.body.classList.toggle("minimap-on", on);
      mmBtn.setAttribute("aria-pressed", String(on));
      mmBtn.setAttribute("aria-label", on ? "Hide the minimap" : "Show the minimap");
      minimap.draw();
    };
  }

  // Map layer switches (app.ui.addMapToggle), in the layers menu; kept in the hash (layers=).
  // Layers that only a search switched on: they go off when the card it opened closes, or with the next search. Once the visitor
  // switches one in the menu, or opens another place of it on the map, it is theirs and stays.
  const lent = new Set();
  const layersOn = () => new Set(mapToggles.list().filter((t) => t.on).map((t) => t.id));
  function dropLent() {
    const ids = [...lent];
    lent.clear();
    ids.forEach((id) => mapToggles.set(id, false));
  }
  async function lend(open) {
    dropLent();
    const before = layersOn();
    await open();
    for (const id of layersOn()) if (!before.has(id)) lent.add(id);
  }
  const mapToggles = createMapToggles({
    dock: document.getElementById("lens-dock"), first: document.getElementById("ml-first"), area: document.getElementById("lens-area"),
    hash: { register: url.register, update: url.schedule, value: url.value },
    onChange: () => { requestDraw(); if (lent.size) { const on = layersOn(); lent.forEach((id) => on.has(id) || lent.delete(id)); } },
    onPick: () => { if (state.clean) setClean(false); }, // what was switched on would not show
  });
  ui.addMapToggle = mapToggles.add;
  ui.mapToggles = mapToggles.list;
  ui.setMapToggle = mapToggles.set;
  ui.closeMenus = () => { // whatever hangs open from the bars
    if (dock.pickerOpen) dock.closePicker(false);
    if (mapToggles.isOpen) mapToggles.close(false);
    if (search.isOpen) search.close();
  };
  ui.setMapLayers = mapToggles.only; // exactly these switches on, the others off

  // Mines apart: while a switch of theirs is on, the map shows only those of the resources (and the power plants, by their switch).
  const hiddenTypes = new Set(), minesOn = new Set();
  function hideResources() {
    const only = new Set(MINES.filter((m) => minesOn.has(m[0])).flatMap((m) => m[3]));
    const rest = only.size ? (resources?.types || []).filter((t) => !only.has(t.id) && t.unit !== "MW").map((t) => t.id) : [];
    state.resourceExclude = new Set([...hiddenTypes, ...rest]);
    requestDraw();
  }
  if (w.resources) {
    for (const [id, label, sign] of MINES) {
      ui.addMapToggle({ id, label, icon: sign, get: () => minesOn.has(id), set(on) {
        on ? minesOn.add(id) : minesOn.delete(id);
        if (on && !state.showResources) setRes(true);
        hideResources();
      } });
    }
  }

  // --- input -----------------------------------------------------------------------------------------------------
  const hitCity = (mx, my) => hits.find((h) => mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h)?.city;
  const cellAt = (mx, my) => w.grid.cellAt(...cam.toWorld(mx, my));
  // The resource icon under a screen point (css px), from where the cached static layer placed the icons.
  function hitResource(mx, my) {
    if (!showRes() || !cache.vp) return null;
    const k = cam.scale / cache.vp.s; // the cache is blitted scaled while a zoom settles
    for (const p of cache.hits.resources) {
      const [sx, sy] = cam.toScreen(p.x, p.y);
      const r = p.r * k + 1;
      if ((mx - sx) ** 2 + (my - sy) ** 2 <= r * r) return p.item;
    }
    return null;
  }
  // The topmost registered static layer item under a screen point (css px): {layer, item} or null. Layers are asked
  // from the highest z down, only when drawn at the current zoom, with the pointer in world km.
  function hitLayer(mx, my) {
    const layers = shownLayers();
    if (!layers.length) return null;
    const Rpx = w.grid.R * cam.scale;
    let xy = null;
    for (let k = layers.length - 1; k >= 0; k--) {
      const l = layers[k];
      if (typeof l.hit !== "function" || !layerActive(l, Rpx) || (l.noLens && state.lens)) continue;
      xy ??= cam.toWorld(mx, my);
      let item = null;
      try {
        item = l.hit(xy[0], xy[1], Rpx);
      } catch (err) {
        layerError(l, "hit", err);
      }
      if (item != null) return { layer: l, item };
    }
    return null;
  }
  let lastHover = { cell: -1, city: null, resource: null, layer: null, item: null };
  function emitHover(cell, city, resource, x = null, y = null, lh = null) {
    const layer = lh?.layer.id ?? null, item = lh?.item ?? null;
    if (cell === lastHover.cell && city === lastHover.city && resource === lastHover.resource && layer === lastHover.layer && item === lastHover.item) return;
    // x, y: screen css px of the pointer (null when it left the map); layer / item: a static layer's hit, or null
    lastHover = { cell, city, resource, x, y, layer, item };
    events.emit("hover", lastHover);
  }
  // "camera" events: at most every 100 ms while moving, plus once when the camera settles.
  let camEmitAt = 0, camTimer = 0;
  function emitCamera() {
    const now = performance.now();
    const fire = () => {
      camEmitAt = performance.now();
      camTimer = 0;
      events.emit("camera", { x: cam.x, y: cam.y, scale: cam.scale, Rpx: w.grid.R * cam.scale, moving: cam.moving });
    };
    if (now - camEmitAt >= 100) {
      clearTimeout(camTimer);
      fire();
    } else if (!camTimer) camTimer = setTimeout(fire, 100 - (now - camEmitAt));
    if (!cam.moving) {
      clearTimeout(camTimer);
      camTimer = setTimeout(fire, 120); // trailing event with the settled view
    }
  }
  const pointers = new Map(); // pointerId -> {x, y}
  let drag = null; // {moved}
  let pinch = null; // {dist, cx, cy}
  let lastTap = null; // {t, x, y}
  let pendingTap = 0;

  const cityInfo = new Map(); // app.registerCityInfo: id → {tooltip(city) → html}
  const cityExtra = (city) => [...cityInfo.values()].map((c) => {
    try { return c.tooltip?.(city) || ""; } catch (err) { console.error(`city info ${c.id}:`, err); return ""; }
  }).filter(Boolean).join("<br>");
  // app.registerCellInfo: id → {tooltip(cell, x, y) → html}, x/y the pointer in map km (lines for the hex tooltip)
  const cellInfo = new Map();
  const cellExtraAt = (x, y) => (cell) => [...cellInfo.values()].map((c) => {
    try { return c.tooltip?.(cell, x, y) || ""; } catch (err) { console.error(`cell info ${c.id}:`, err); return ""; }
  }).filter(Boolean).join("<br>");
  // The lens's figure of the district under the pointer, as its card has it (null for rain, height and the like, which are
  // measured hex by hex: the tooltip then has the hex's own).
  function tipLens(cell, lens = state.lens) {
    const k = w.raw.county[cell], v = lens && k >= 0 ? lensOfDistrict(k, districtRow(k), lens) : null;
    return v?.own ? v : null;
  }
  let lastPointer = null; // [mx, my] of the last hover, for app.rehover()

  function hover(mx, my) {
    lastPointer = [mx, my];
    const city = hitCity(mx, my);
    const cell = cellAt(mx, my);
    if (cell !== state.hoverCell) {
      state.hoverCell = cell;
      requestDraw();
    }
    if (state.quiet) {
      hideTooltip();
      if (events.has("hover")) emitHover(cell, null, null, mx, my, null);
      return;
    }
    const lh = city ? null : hitLayer(mx, my);
    let tip = null;
    if (lh && typeof lh.layer.tooltip === "function") {
      try {
        tip = lh.layer.tooltip(lh.item);
      } catch (err) {
        layerError(lh.layer, "tooltip", err);
      }
    }
    if (city) showCityTooltip(mx, my, city, cityExtra(city));
    else if (tip != null && tip !== "") showHtmlTooltip(mx, my, tip);
    else if (cell >= 0) {
      const cellExtra = cellInfo.size ? cellExtraAt(...cam.toWorld(mx, my)) : null;
      showCellTooltip(mx, my, w, cell, state.lens, state.showResources, cityExtra, cellExtra, tipLens(cell));
    }
    else hideTooltip();
    if (events.has("hover")) emitHover(cell, city || w.cityByCell.get(cell) || null, hitResource(mx, my), mx, my, lh);
  }

  canvas.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    cam.stop();
    if (pointers.size === 1) drag = { moved: 0 };
    else if (pointers.size === 2) {
      drag = { moved: 99 }; // a two-finger gesture is never a tap
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      hideTooltip();
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === "mouse") hover(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pinch && pointers.size >= 2) {
      // Two pointers: zoom about their midpoint and pan with it.
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      if (pinch.dist > 0 && dist > 0) cam.zoomAt(cx, cy, dist / pinch.dist);
      gestureZoom = true;
      cam.panBy(cx - pinch.cx, cy - pinch.cy);
      pinch = { dist, cx, cy };
      moved();
      requestDraw();
      return;
    }
    if (drag) {
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 4) {
        canvas.classList.add("dragging");
        cam.panBy(dx, dy);
        moved();
        requestDraw();
      }
    }
  });
  canvas.addEventListener("pointerup", (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (gestureZoom && pointers.size < 2) { gestureZoom = false; requestDraw(); } // render the settled zoom
    if (pointers.size > 0) return;
    canvas.classList.remove("dragging");
    const wasTap = drag && drag.moved <= 4;
    drag = null;
    if (!wasTap) return;
    const mx = e.clientX, my = e.clientY;
    const now = performance.now();
    keyCross(false);
    if (lastTap && now - lastTap.t < DOUBLE_MS && Math.hypot(mx - lastTap.x, my - lastTap.y) < 12) {
      // Double click / double tap: zoom in, never select.
      clearTimeout(pendingTap);
      lastTap = null;
      cam.zoomBy(mx, my, 2);
      moved();
      requestDraw();
      return;
    }
    lastTap = { t: now, x: mx, y: my };
    openAt(mx, my, e.pointerType);
  });
  // Open what is at a point of the screen: a click, or Enter with the map in focus.
  const targetAt = (mx, my) => {
    const cell = cellAt(mx, my), banner = hitCity(mx, my);
    return { cell, city: banner || w.cityByCell.get(cell), lh: banner ? null : hitLayer(mx, my), resource: hitResource(mx, my) }; // a layer's site wins over the city tile under it, not its banner
  };
  /** The name of the site or the mine at a target, as its card will have it. */
  const siteAt = ({ lh, resource }) => {
    if (modes.mode) return "";
    const html = lh?.layer.card?.(lh.item) && lh.layer.tooltip?.(lh.item), name = html && /<b>([^<]*)<\/b>/.exec(html)?.[1];
    if (name) return placeName(new DOMParser().parseFromString(name, "text/html").body.textContent);
    return !lh && resource ? placeName(resource.name || resources.types.find((t) => t.id === resource.type)?.name || "") : "";
  };
  /** target: what was read out a moment ago (the keyboard), so that exactly that opens. */
  function openAt(mx, my, pointerType, target = null) {
    // Resolve the target from the release position now; act once we know it was not a double click.
    const { cell, city, lh, resource } = target ?? targetAt(mx, my);
    const owner = cell >= 0 ? w.raw.owner[cell] : -1;
    clearTimeout(pendingTap);
    pendingTap = setTimeout(() => {
      // Extensions (e.g. a mode) may take the click: a "mapclick" handler that returns true consumes it.
      const ev = {
        cell, city: city || null, resource, state: owner >= 0 ? owner : null, x: mx, y: my, pointerType,
        layer: lh?.layer.id ?? null, item: lh?.item ?? null,
      };
      if (state.onClick) return state.onClick(ev);
      // A static layer's click(item, ev) returning true consumes the click (e.g. opening its own card). It goes
      // before the "mapclick" handlers, except while a mode (City View, advisors) is active: the mode owns clicks.
      const layerClick = () => {
        if (!lh) return false;
        try {
          if (lh.layer.click?.(lh.item, ev) === true) return true;
        } catch (err) {
          layerError(lh.layer, "click", err);
        }
        if (modes.mode || !siteCard.show(lh.layer, lh.item)) return false;
        lent.clear(); // the layer is in use now
        return true;
      };
      if (!modes.mode && (layerClick() || (resource && siteCard.showResource(resource)))) return;
      if (events.emit("mapclick", ev)) return;
      siteCard.close();
      if (modes.mode && layerClick()) return;
      if (city) selectCity(city);
      else if (owner >= 0) {
        // On phones the bottom sheet would hide the state, so bring it into the visible part of the map.
        const k = w.raw.county[cell];
        if (owner !== state.selectedState || (k >= 0 && k !== state.selectedDistrict)) selectState(owner, { fly: isMobile() && owner !== state.selectedState, cell });
      } else if (state.selectedCity || state.selectedState != null) clearSelection();
    }, pointerType === "keyboard" ? 0 : DOUBLE_MS);
    // A click changes what is on screen (a panel, a mode, a flight), so drop the tooltip until the pointer moves again.
    hideTooltip();
  }
  canvas.addEventListener("pointercancel", (e) => {
    pointers.delete(e.pointerId);
    pinch = null;
    if (gestureZoom) { gestureZoom = false; requestDraw(); }
    drag = null;
    canvas.classList.remove("dragging");
  });
  canvas.addEventListener("pointerleave", () => {
    if (pointers.size) return;
    state.hoverCell = -1;
    hideTooltip();
    requestDraw();
    if (events.has("hover")) emitHover(-1, null, null);
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    cam.zoomBy(e.clientX, e.clientY, Math.exp(-Math.max(-300, Math.min(300, delta)) * 0.0022));
    moved();
    requestDraw();
  }, { passive: false });
  canvas.addEventListener("dblclick", (e) => e.preventDefault()); // handled in pointerup

  // Keyboard: held arrows / WASD pan smoothly; +/- zoom with easing.
  const PAN_SPEED = 750; // px per second
  const PAN_KEYS = {
    ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1],
  };
  const held = new Set();
  let spoken = null; // what was read out last, and where the map stood
  let panFrom = null; // where the keys began to move the map, until the move is read out
  const WAYS = [["east", "पूर्व"], ["south-east", "दक्षिण-पूर्व"], ["south", "दक्षिण"], ["south-west", "दक्षिण-पश्चिम"], ["west", "पश्चिम"], ["north-west", "उत्तर-पश्चिम"], ["north", "उत्तर"], ["north-east", "उत्तर-पूर्व"]];
  /** "40 km east": a move of the map by (dx, dy) km. */
  const wayTo = (dx, dy) => {
    const km = Math.round(Math.hypot(dx, dy)), [en, hi] = WAYS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
    return km < 1 ? "" : pick(`${km} km ${en}`, `${km} किमी ${hi}`);
  };
  // A cross in the middle of the free map while the keyboard drives it; what lies under it is read out, and Enter opens it.
  const middle = () => { const a = visibleArea(true); return [(a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2]; };
  const keyCross = createKeyCross({ overlays, middle, redraw: () => requestDraw(), say(x, y) {
    const target = targetAt(x, y), { cell, city } = target, s = cell >= 0 ? w.raw.owner[cell] : -1, site = siteAt(target);
    spoken = { target, x: cam.x, y: cam.y, scale: cam.scale };
    const went = panFrom ? wayTo(cam.x - panFrom[0], cam.y - panFrom[1]) : "";
    panFrom = null;
    if (s < 0 && !city && !site) return announce([went, pick("Outside India", "भारत के बाहर")].filter(Boolean).join(", "));
    const k = w.raw.county[cell], d = w.raw.counties[k], lens = state.lens;
    const v = lens && d ? lensOfDistrict(k)?.value : null;
    const said = lens && d ? `${drawn(lens.name)}: ${v == null ? pick("no data", "आंकड़ा नहीं") : drawn(formatLensValue(lens, v))}` : ""; // the colour, in words
    // What Enter opens comes first. A city's plate may lie over another district: then only the city is named.
    if (site) return announce([went, site].filter(Boolean).join(", "));
    if (city && w.cityByCell.get(cell) !== city) return announce([went, pick(`${placeName(city.name)}, city`, `${placeName(city.name)}, शहर`)].filter(Boolean).join(", "));
    announce([went, city && placeName(city.name), d && pick(`${d.name} district`, `${placeName(d.name)} ज़िला`), placeName(stateName(s)), said].filter(Boolean).join(", "));
  } });
  canvas.addEventListener("focus", () => { if (canvas.matches(":focus-visible")) keyCross(true); });
  canvas.addEventListener("blur", () => keyCross(false));
  const updatePan = () => {
    let x = 0, y = 0;
    for (const k of held) { x += PAN_KEYS[k][0]; y += PAN_KEYS[k][1]; }
    cam.pan.x = Math.sign(x) * PAN_SPEED;
    cam.pan.y = Math.sign(y) * PAN_SPEED;
    if (x || y) { panFrom ??= [cam.x, cam.y]; moved(); requestDraw(); }
    if (document.activeElement === canvas) keyCross(true);
  };
  const typing = (t) => t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
  // Focus on a control (a button, the legend slider) should keep arrow keys for that control.
  const ownsArrows = (t) => t && t !== document.body && (t.getAttribute?.("role") === "slider" || t.closest?.("#lens-picker, #share-pop, #yield-report"));

  // Esc closes the topmost thing: help, search, share, a top-bar report, lens picker, Almanac, then the panel.
  function escape() {
    if (help.isOpen) return help.close();
    if (search.isOpen) return search.close();
    if (share.isOpen) return share.close();
    if (reports.isOpen) return reports.close();
    if (dock.pickerOpen) return dock.closePicker();
    if (mapToggles.isOpen) return mapToggles.close();
    if (pedia.isOpen) return pedia.close();
    if (modes.escape()) return; // the active mode (e.g. the City view) goes before the panels
    if (siteCard.isOpen) return siteCard.close();
    if (events.emit("escape", {})) return;
    if (state.selectedCity || state.selectedState != null) return clearSelection();
    if (welcome.isOpen) welcome.close();
  }

  // The star in the top bar: everything closed and switched off, and the whole of India, as on a first visit.
  function startAgain() {
    help.close();
    pedia.close();
    share.close();
    reports.close(false);
    welcome.close(false);
    ui.closeMenus();
    events.emit("startagain", {}); // the extensions' own panels and views
    if (modes.mode) modes.setMode(null);
    siteCard.close();
    clearSelection();
    const input = document.getElementById("search-input");
    input.value = "";
    search.close();
    const plain = () => {
      app.setSplit(null);
      mapToggles.only([]);
      setLens(null);
      setClean(false);
      setRes(true);
      app.circuit?.clear();
      app.regions?.mark(null);
      app.stepMarks?.();
      app.setHighlight(null);
      app.setResourceFilter(null);
      app.home();
    };
    plain();
    setTimeout(plain, 60); // what closed may have put its own view back a moment later
    setTimeout(() => { if (!userMoved && !modes.mode) app.home(); }, 450); // and a dock that goes shifts the map
    welcome.open(); // the ways in, as on the first visit
    announce(pick("Whole of India in view.", "पूरा भारत दिख रहा है।"));
  }

  // +, −: what the map shows now, said for those who cannot see it move.
  const zoomKey = (f) => {
    cam.zoomBy(cam.w / 2, cam.h / 2, f);
    moved();
    requestDraw();
    const to = cam.zoomTarget?.scale ?? cam.scale, end = f > 1 ? to >= cam.maxScale * 0.999 : to <= cam.minScale * 1.001;
    announce(f > 1 ? (end ? pick("Closest view.", "सबसे पास का नज़ारा।") : pick("Closer in.", "नक्शा पास आया।")) : end ? pick("Farthest view.", "सबसे दूर का नज़ारा।") : pick("Farther out.", "नक्शा दूर गया।"));
  };

  window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if ((e.metaKey || e.ctrlKey) && !e.altKey && k === "k") {
      e.preventDefault();
      if (!help.isOpen && !pedia.isOpen) search.focus();
      return;
    }
    if (k === "Escape") { escape(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
    if (k === "?") { e.preventDefault(); help.toggle(); return; }
    if (help.isOpen || pedia.isOpen) return;
    if (k === "/") {
      e.preventDefault();
      search.focus();
    } else if (PAN_KEYS[k] && !(k.startsWith("Arrow") && ownsArrows(e.target))) {
      e.preventDefault();
      held.add(k);
      updatePan();
    } else if (k === "+" || k === "=") zoomKey(1.5);
    else if (k === "-" || k === "_") zoomKey(1 / 1.5);
    else if (k === "l") {
      const all = [null, ...lensFile.lenses];
      const step = e.shiftKey ? -1 : 1;
      setLens(all[(all.indexOf(state.lens) + step + all.length) % all.length]);
    } else if (k === "r" && w.resources) {
      resBtn?.click();
      announce(showRes() ? pick("Resources shown.", "संसाधन दिख रहे हैं।") : pick("Resources hidden.", "संसाधन छिपे हैं।"));
    }
    else if (k === "c") cleanBtn?.click();
    else if (k === "h") { app.home(); announce(pick("Whole of India in view.", "पूरा भारत दिख रहा है।")); }
    else if (k === "Enter" && e.target === canvas) {
      e.preventDefault();
      const [x, y] = middle();
      openAt(x, y, "keyboard", spoken && spoken.x === cam.x && spoken.y === cam.y && spoken.scale === cam.scale ? spoken.target : null);
    }
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (held.delete(k)) updatePan();
  });
  window.addEventListener("blur", () => { held.clear(); updatePan(); });
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => !document.hidden && resize());

  // --- extension API ---------------------------------------------------------------------------------------------
  // The `app` object handed to ext/*/install(app) and exposed as window.__app. See the README of this API in
  // app/api.js and the summary below; names here are a stable contract with the extensions in ext/.
  function loadData(name) {
    if (!DATA_NAME.test(String(name))) return Promise.reject(new Error(`loadData: bad name "${name}"`));
    if (!dataLoads.has(name)) {
      const get = () => loadJSON(name, true).catch((err) => new Promise((resolve) => {
        console.error(err);
        loadFailed(name, () => resolve(get()));
      }));
      dataLoads.set(name, get().then((d) => {
        if (name === "wonders") d = withTruePlaces(d);
        if (name === "search") d = withTrueRows(d);
        if (name === "names_hi") d = withMoreNames(d);
        if (name === "counties") d = withClimateColumns(withNearestColumns(withMoreColumns(withMoreColumns(withSurvey6Columns(withFloodColumn(withFloodColumn(d, landslides), floods), survey6), more), newer), nearest), lensById, w.raw);
        app.data[name] = d ?? null;
        if (name === "infrastructure") w.highways = highwaysByCell(d?.roads); // for the tile tooltip
        events.emit("data", { name, data: app.data[name] });
        return app.data[name];
      }));
    }
    return dataLoads.get(name);
  }
  function registerStaticLayer(l) {
    if (!l || !l.id || typeof l.draw !== "function") throw new Error("registerStaticLayer({id, z, draw(ctx, vp, w, o)})");
    const k = staticLayers.findIndex((x) => x.id === l.id);
    if (k >= 0) staticLayers.splice(k, 1);
    staticLayers.push(l);
    staticLayers.sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
    cache.key = null;
    scheduleWarm();
    requestDraw();
    return () => unregisterStaticLayer(l);
  }
  function unregisterStaticLayer(idOrLayer) {
    const k = staticLayers.findIndex((x) => x === idOrLayer || x.id === idOrLayer);
    if (k < 0) return false;
    staticLayers.splice(k, 1);
    cache.key = null;
    requestDraw();
    return true;
  }
  Object.assign(app, {
    // data. Optional files arrive via loadData(name) (and the "data" event); see docs/DATA_CONTRACTS.md.
    data: { world, cities, states, nation, lenses: lensFile, resources, sources: sources || [], counties: null },
    loadData,
    loadCounties: () => loadData("counties"),
    w, cam, state, cityById, lensById,
    // drawing
    requestDraw,
    invalidate() { cache.key = null; invalidateHighlight(); requestDraw(); },
    // a lens whose values changed in place (the live lenses): repaint it if it is on
    refreshLens() {
      second.lens = null;
      if (!state.lens) return;
      applyLens(w, state.lens, state.band);
      dock.render(state.lens, state.band);
      rebuildMinimap();
      cache.key = null;
      requestDraw();
    },
    registerCityInfo(c) {
      if (!c || !c.id) throw new Error("registerCityInfo({id, tooltip(city)})");
      cityInfo.set(c.id, c);
      return () => cityInfo.delete(c.id);
    },
    registerCellInfo(c) {
      if (!c || !c.id) throw new Error("registerCellInfo({id, tooltip(cell, x, y)})");
      cellInfo.set(c.id, c);
      return () => cellInfo.delete(c.id);
    },
    allPlaces, // () → promise of the search entries
    /** What a lens says at a hex: its district's own figure where there is one. */
    lensAt: (cell, lens) => (tipLens(cell, lens) || { value: lens.values[cell] }).value,
    rehover() { if (lastPointer && tooltipShown()) hover(...lastPointer); },
    registerOverlay(o) {
      if (!o || typeof o.draw !== "function") throw new Error("registerOverlay({id, z, space, draw})");
      const k = overlays.findIndex((x) => x.id === o.id && o.id != null);
      if (k >= 0) overlays.splice(k, 1);
      overlays.push(o);
      overlays.sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
      requestDraw();
      return () => app.unregisterOverlay(o.id ?? o);
    },
    unregisterOverlay(idOrOverlay) {
      const k = overlays.findIndex((x) => x === idOrOverlay || x.id === idOrOverlay);
      if (k >= 0) overlays.splice(k, 1);
      requestDraw();
    },
    // static map layers (drawn into the cached map; see render/map.js Z for the slots)
    registerStaticLayer,
    unregisterStaticLayer,
    staticLayers: () => [...staticLayers],
    layerZ: LAYER_Z,
    hitLayer: (mx, my) => {
      const h = hitLayer(mx, my);
      return h ? { layer: h.layer.id, item: h.item } : null;
    },
    setHighlight(h) { state.highlight = h || null; requestDraw(); },
    highlightBounds: (h = state.highlight) => highlightBounds(w, h),
    setResourceFilter(f) { state.resourceFilter = f || null; requestDraw(); },
    // Map-menu switches: hide or show resource types whatever an advisor's filter says.
    setResourceTypesHidden(types, hidden) {
      for (const t of types) hidden ? hiddenTypes.add(t) : hiddenTypes.delete(t);
      hideResources();
    },
    setShowResources(on) {
      if (!!on !== state.showResources && w.resources) setRes(on);
    },
    // selection, lenses, camera
    selectCity(city, { fly = true } = {}) {
      if (typeof city === "string") city = cityById.get(city) || null;
      return city ? selectCity(city, { fly }) : clearSelection();
    },
    selectState(ref, { fly = true, district = null } = {}) {
      const idx = stateIndex(w, ref);
      return idx >= 0 ? selectState(idx, { fly, district }) : clearSelection();
    },
    /** Lakh and crore, or millions: every panel formats its own numbers, so the page loads again with the same view. */
    switchMillions(on = !millionsShown()) { setMillions(on); url.flush(); location.reload(); },
    clearSelection,
    setLens(ref, { remember = true } = {}) { // remember: false leaves the row of recent lenses alone
      const lens = ref == null ? null : typeof ref === "string" ? lensById.get(ref) || null : ref;
      if (lens !== state.lens) setLens(lens);
      // A mode's own lens (an advisor colouring the map) shows on the lens button but does not take a quick slot.
      if (lens && remember && !modes.mode) dock.remember(lens.id);
    },
    setBand,
    /** Show a second lens on the right-hand part of the map (null: off); at: where it starts, 0..1 of the width. */
    setSplit(ref, at = state.split) {
      const was = state.lens2;
      state.lens2 = ref == null ? null : lensById.get(typeof ref === "string" ? ref : ref.id) || null;
      state.split = Math.max(0.05, Math.min(0.95, at));
      if (!state.lens2) { second.cv.width = second.cv.height = 1; second.lens = null; }
      if (state.lens2 !== was) redrawDistrict();
      requestDraw();
    },
    setClean,
    flyTo(x, y, scale = cam.scale, ms = 750) { flyToVisible(x, y, scale, ms); },
    fitBounds,
    districtCells: (k) => districtCells(k, districtRow(k)),
    redrawLegend: () => dock.redrawLegend(),
    home() { const h = homeView(); cam.flyTo(h.x, h.y, h.s, 750); userMoved = false; requestDraw(); },
    visibleArea: () => visibleArea(),
    isMobile,
    // hit testing (screen css px)
    cellAt,
    hitResource,
    hitCity: (mx, my) => hitCity(mx, my) || null,
    // events
    on: events.on, off: events.off, emit: events.emit,
    // modes + URL
    registerMode: modes.registerMode,
    setMode: modes.setMode,
    hasMode: modes.hasMode,
    hash: { register: url.register, update: url.schedule, soon: url.soon, flush: url.flush, hold: url.hold, release: url.release, value: url.value, panels: url.panels },
    // DOM hosts; panels can be replaced by an extension (e.g. the City view)
    ui,
    panels: { city: openCityPanel, state: openStatePanel, district: openDistrictPanel, close: closeCityPanel, element: panelEl },
    // the built-in modules, for poking at things from the console
    search, share, help, lensDock: dock, reports, pedia, minimap, shareInfo, url, perf,
    stats() {
      const avg = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
      return { staticAvg: avg(perf.static), staticLast: perf.static.at(-1), frameAvg: avg(perf.frame), frameLast: perf.frame.at(-1) };
    },
  });
  Object.defineProperties(app, {
    mode: { get: () => modes.mode, enumerable: true }, // name of the active mode or null
    modeParams: { get: () => modes.modeParams, enumerable: true },
  });
  // The card of a place: what "open the district here" does, and where the card must not hide its place.
  siteCard = initSiteCard(app, {
    visibleArea: () => visibleArea(),
    flyTo: (x, y, s = Math.max(cam.scale, 4)) => flyToVisible(x, y, s),
    near: nearPlaces,
    cite: () => citeView(),
    panelName: () => (panelEl.hidden ? null : state.selectedCity?.name ?? (state.selectedDistrict != null ? w.raw.counties[state.selectedDistrict].name : state.selectedState != null ? stateName(state.selectedState) : null)),
    mapsUrl: (x, y) => mapsUrl(w.raw.projection, x, y),
    openDistrict: {
      // The district of the place itself, not of the 32 km hex under it, which may be a neighbour's.
      at(x, y, district) {
        const d = w.raw.counties[district ?? -1];
        if (d) return { label: / \(no district data\)$/.test(d.name) ? d.name.replace(/ \(.*/, "") : `${d.name} district`, open: () => selectState(stateIndex(w, d.state), { district, fly: true }) };
        const cell = w.grid.cellAt(x, y), idx = cell >= 0 ? w.raw.owner[cell] : -1;
        return idx >= 0 ? { label: stateName(idx), open: () => selectState(idx, { fly: true }) } : null;
      },
    },
  });
  // An advisor or the City View that opens takes the focus, and gives it back to the button that opened it.
  let modeOpener = null;
  events.on("mode", ({ name, prev }) => {
    const at = document.activeElement, inDock = at?.closest?.(".app-dock");
    if (name) {
      welcome.close(false);
      if (!prev) modeOpener = at;
      if (!inDock && !quietFocus) {
        const h = document.querySelector(".app-dock:not([hidden]) h2") || document.querySelector(".app-dock:not([hidden]) .cn-main");
        if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
      }
    } else if (prev && (!at || at === document.body || inDock)) refocus(modeOpener);
  });
  // Between a phone and a laptop there is no room for an advisor and a card with the map between them: the older of the two goes.
  const tight = () => innerWidth > 700 && innerWidth < 1000 && modes.mode === "advisor" && !panelEl.hidden;
  events.on("mode", () => { if (tight()) clearSelection(); });
  events.on("viewed", () => { if (tight()) modes.setMode(null); });
  events.on("site", (name) => { if (name) { dock.fold(); welcome.close(false); announceSelected(placeName(name)); } });
  app.siteCard = siteCard;
  new MutationObserver(() => { nameTab(); if (!siteCard.isOpen) dropLent(); }).observe(document.getElementById("site-card"), { attributes: true, attributeFilter: ["hidden", "aria-label"] });
  app.openSite = siteCard.openSite;
  window.__app = app;

  // --- go --------------------------------------------------------------------------------------------------------
  renderTopbar(nation);
  initI18n();
  initTopbarFit();
  initDockFit();
  resize();
  setLens(null);
  dock.render(null, null);
  const plainVisit = location.hash.length < 2; // a shared link opens on its own view, without the welcome
  url.mapFirst(["advisor", "compare", "ranks", "world", "story", "view3d", "citymap", "size", "drift", "table", "running"]);
  url.applyCurrent(true); // after the home fit, so "at" zoom is relative to it
  document.getElementById("loading").remove();
  // Small optional map-layer files load once the first frame is on screen (extensions can await app.loadData).
  // (A timer backs up the frame callback, which never fires while the page is in a background tab.)
  let eagerKicked = false;
  const kickEager = () => { if (!eagerKicked) { eagerKicked = true; EAGER_DATA.forEach((n) => loadData(n)); } };
  requestAnimationFrame(() => setTimeout(kickEager, 0));
  setTimeout(kickEager, 400);
  // Extensions load after the first frame is on its way; a missing extension folder is fine.
  if (lang() === "hi") {
    loadData("names_hi").then((n) => {
      if (!n) return;
      addPlaceNames(n.places);
      // The names already drawn on the map are measured and kept: they are made again.
      addNames([...w.raw.counties.map((c, i) => [c.name, n.districts[i]]), ...cities.map((c) => [c.name, n.cities[c.id]])]);
      app.invalidate();
      app.emit("layer", "names"); // an open card writes its title again
      describeCanvas();
      loadData("towns").then((t) => t && addNames(t.towns.map((r) => [r[1], n.places[r[0]]])));
      loadData("waters").then((d) => d && addNames(Object.entries(n.rivers)));
    });
  }
  setupHonours(app);
  const extensions = installExtensions(app);
  extensions.then(extensionsDone, extensionsDone);
  let reopen = null;
  try { reopen = sessionStorage.getItem(REOPEN_KEY); sessionStorage.removeItem(REOPEN_KEY); } catch { /* storage blocked */ }
  if (reopen) {
    // After the extensions: the report links to the advisors.
    extensions.then(() => { reports.open(reopen); document.querySelector("#yield-report [data-usd]")?.focus(); });
  } else if (welcome.openOnce(plainVisit) === false && plainVisit) extensions.then(() => dayChip(app));
}

main().catch((err) => {
  console.error(err);
  const el = document.getElementById("loading");
  if (!el) return;
  el.classList.add("error");
  const hi = lang() === "hi", b = document.createElement("button"); // what failed is in the console
  el.textContent = hi ? "नक्शा लोड नहीं हो सका। इंटरनेट देखकर फिर कोशिश करें। " : "The map could not be loaded. Check your connection and try again. ";
  b.type = "button";
  b.className = "btn";
  b.textContent = hi ? "फिर कोशिश करें" : "Retry";
  b.onclick = () => location.reload();
  el.append(b);
});
