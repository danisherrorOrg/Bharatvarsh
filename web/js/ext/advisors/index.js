// Advisors: Civ-style exploration dashboards docked beside the map, linked both ways with it.
//
//   app mode "advisor", params {id, ...}  (id = an advisor id, or none for the council picker)
//   URL hash: #advisor=<id> ("council" for the picker)
//   top-bar button "Advisors"
// Each advisor is a module in views/ exporting mount(ctx) → {onMapHover?, onMapClick?, onEscape?, destroy?}.
// ctx = {app, data, el, link, params, on(name, fn), bubbles(id, opts), tip, setResourceFilter, setShowResources,
//        switchTo(id, params)} — everything registered through ctx is undone when the view goes away.
import { buildData } from "./core/data.js";
import { createLinker, createBubbles, createMapTip } from "./core/link.js";
import { emblem } from "./core/emblems.js";
import { frameNation } from "./core/frame.js";
import { esc, el, setHindiNames } from "./core/util.js";
import { pick } from "../../i18n/index.js";
import { icon } from "../../ui/icon.js";

export const ADVISORS = [
  { id: "energy", name: "Energy & Resources", role: "Minister of Power", color: "#d98a2b", dark: "#3a1f08", blurb: "Where the power comes from, and what lies underground.", load: () => import("./views/energy.js") },
  { id: "economy", name: "Economy", role: "Treasurer", color: "#c9a43a", dark: "#3a2c08", blurb: "What India's workers do, and what its states earn.", load: () => import("./views/economy.js") },
  { id: "people", name: "People", role: "Keeper of the Census", color: "#c46a4f", dark: "#3a140c", blurb: "Where people live, where they grow in number, how old and how crowded.", load: () => import("./views/people.js") },
  { id: "prosperity", name: "Prosperity & Homes", role: "Steward of the Hearth", color: "#3f9c82", dark: "#082a22", blurb: "Poverty, what homes have, and the income of the states.", load: () => import("./views/prosperity.js") },
  { id: "knowledge", name: "Knowledge", role: "Royal Scholar", color: "#4a86d6", dark: "#0a1c3a", blurb: "Literacy, graduates and the science workforce.", load: () => import("./views/knowledge.js") },
  { id: "land", name: "Land", role: "Surveyor General", color: "#6e9a3c", dark: "#18280a", blurb: "Forest, farmland, desert and city: what covers the country.", load: () => import("./views/land.js") },
  { id: "commerce", name: "Commerce", role: "Master of Trade", color: "#2fa4b8", dark: "#062630", blurb: "The major ports and the busiest airports, and the road and rail network.", load: () => import("./views/commerce.js") },
  { id: "culture", name: "Culture", role: "Keeper of Wonders", color: "#c25b9a", dark: "#2e0c22", blurb: "World Heritage Sites, national parks, top institutions and religion.", load: () => import("./views/culture.js") },
  { id: "beyond", name: "Better than expected", role: "Asker of Questions", color: "#3f7fb5", dark: "#0a2036", blurb: "Districts that do better than their homes and towns explain: reading, births, children, cooking.", load: () => import("./views/beyond.js") },
  { id: "explorer", name: "Explorer", role: "Cartographer", color: "#9a7bc9", dark: "#1e1236", blurb: "Slice and dice every number: any level, any columns, any chart.", load: () => import("./views/explorer.js") },
];
const byId = new Map(ADVISORS.map((a) => [a.id, a]));
// The council picker groups its advisors (any advisor not listed here is added to the last group).
const COUNCIL = (() => {
  const g = [
    { label: "Wealth and work", ids: ["economy", "prosperity", "commerce", "energy"] },
    { label: "People and land", ids: ["people", "knowledge", "culture", "land"] },
    { label: "Your own questions", ids: ["beyond", "explorer"] },
  ];
  const listed = new Set(g.flatMap((x) => x.ids));
  g[g.length - 1].ids.push(...ADVISORS.filter((a) => !listed.has(a.id)).map((a) => a.id));
  return g;
})();
// 460 px, narrower below 1200 px wide so the whole country still fits beside the dock (matches advisors.css).
const dockW = () => (innerWidth >= 1200 ? 460 : Math.round(Math.min(460, Math.max(340, innerWidth * 0.38))));

function injectCss() {
  if (document.getElementById("advisors-css")) return;
  const l = document.createElement("link");
  l.id = "advisors-css";
  l.rel = "stylesheet";
  l.href = new URL("../../../css/advisors.css", import.meta.url).href;
  document.head.appendChild(l);
}

export function install(app) {
  injectCss();
  let data = null, dataP = null;
  let dock = null;
  let active = null; // {adv, api, cleanup: [fn], bubbles: [b], token}
  let current = null; // advisor id or "council"
  let pendingTeardown = false;
  let token = 0;
  let lastId = null;
  let framedFor = null; // the advisor the map was last framed for
  let prevCam = null; // the camera when the advisors opened
  const link = createLinker(app);
  const tip = createMapTip();
  const canvas = document.getElementById("map");

  const ensureData = () => (dataP ??= app.loadCounties().catch(() => null).then(() => {
    setHindiNames(async () => {
      const n = await app.loadData("names_hi"), at = new Map((app.w.raw.counties || []).map((c, i) => [c.code, i])); // in world.json's order
      return (r) => (r.level === "districts" ? n?.districts[at.get(r.key)] : r.level === "cities" ? n?.cities[r.key] : null) || "";
    });
    return (data = buildData(app));
  }));

  // --- top-bar button ---------------------------------------------------------------------------------------------
  const btn = app.ui.addTopButton({
    id: "btn-advisors", icon: "g-people", label: "Advisors", title: "Advisors: explore the data behind the map",
    onClick: () => (app.mode === "advisor" ? app.setMode(null) : app.setMode("advisor", { id: lastId })),
  });
  if (btn) {
    btn.innerHTML = `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5 3 7v2h18V7z" fill="currentColor"/><path d="M5 10.5h2.6v7H5zM10.7 10.5h2.6v7h-2.6zM16.4 10.5H19v7h-2.6zM3.5 19h17v2.5h-17z" fill="currentColor"/></svg><span class="lbl">Advisors</span>`;
    btn.setAttribute("aria-pressed", "false");
  }
  app.on("mode", ({ name }) => btn?.setAttribute("aria-pressed", String(name === "advisor")));

  // --- dock shell -------------------------------------------------------------------------------------------------
  function shell() {
    dock = app.ui.dock("left", { width: dockW(), label: "Advisors" });
    if (dock.querySelector(".cn-root")) return dock.querySelector(".cn-root");
    dock.innerHTML = "";
    dock.classList.add("cn-dock");
    const root = el("div", "cn-root");
    root.innerHTML = `
      <div class="cn-grip" aria-hidden="true"></div>
      <header class="cn-head">
        <button type="button" class="cn-council-btn" data-advisor="council" title="All advisors">${icon("g-people", "👥", { size: 14 })}<span>Council</span></button>
        <nav class="cn-tabs" role="tablist" aria-label="Advisors">${ADVISORS.map((a) => `<button type="button" role="tab" data-advisor="${a.id}" aria-selected="false" title="${esc(`${a.name}: ${a.role}`)}" style="--adv:${a.color}">${emblem(a, 30)}<span class="sr-only">${esc(a.name)}</span></button>`).join("")}</nav>
        <button type="button" class="icon-btn cn-close" aria-label="Close the advisors (Esc)" title="Close (Esc)">${icon("close", "✕", { size: 12 })}</button>
      </header>
      <div class="cn-main" tabindex="-1"></div>`;
    dock.appendChild(root);
    root.addEventListener("click", (e) => {
      const t = e.target.closest("button");
      if (!t) return;
      if (t.classList.contains("cn-close")) return app.setMode(null);
      if (t.dataset.advisor) return switchTo(t.dataset.advisor === "council" ? null : t.dataset.advisor);
      if (t.dataset.pedia) return app.pedia?.open?.(t.dataset.pedia);
      if (t.hasAttribute("data-frame")) return link.frame() || frameNation(app);
    });
    root.querySelector(".cn-tabs").addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      const tabs = [...root.querySelectorAll(".cn-tabs [role=tab]")];
      let i = tabs.indexOf(document.activeElement);
      i = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      e.preventDefault();
      tabs[i].focus();
      switchTo(tabs[i].dataset.advisor);
    });
    return root;
  }

  function switchTo(id, params = {}) {
    if (app.mode === "advisor" && (id || "council") === current && !Object.keys(params).length) return;
    app.setMode("advisor", { ...params, id: id || null });
  }

  // --- views ------------------------------------------------------------------------------------------------------
  function teardownView() {
    if (!active) return;
    const a = active;
    active = null;
    try { a.api?.destroy?.(); } catch (err) { console.error("advisor destroy failed", err); }
    dispose(a);
    link.clear();
    tip.hide();
  }
  // Run (and forget) a view's cleanups and bubbles; safe to call again for anything registered later.
  function dispose(a) {
    const fns = a.cleanup.splice(0).reverse(), bs = a.bubbles.splice(0);
    for (const f of fns) { try { f(); } catch (err) { console.error(err); } }
    for (const b of bs) b.destroy();
  }

  async function show(id, params) {
    const my = ++token;
    const root = shell();
    const adv = id ? byId.get(id) : null;
    current = adv ? adv.id : "council";
    if (adv) lastId = adv.id;
    root.style.setProperty("--adv", adv?.color || "#c9a45c");
    root.querySelectorAll(".cn-tabs [role=tab]").forEach((b) => {
      const on = b.dataset.advisor === current;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on || (!adv && b === root.querySelector(".cn-tabs [role=tab]")) ? 0 : -1;
    });
    root.querySelector(".cn-council-btn").setAttribute("aria-pressed", String(!adv));
    teardownView();
    // Every advisor is national in scope: frame the whole country beside the dock when one opens (or the council
    // first appears), not when the same advisor is re-shown with new parameters.
    if (current !== framedFor) {
      framedFor = current;
      requestAnimationFrame(() => { if (my === token && app.mode === "advisor") frameNation(app); });
    }
    const main = root.querySelector(".cn-main");
    main.scrollTop = 0;
    dock.scrollTop = 0;
    if (!adv) {
      main.innerHTML = councilHtml();
      main.querySelectorAll(".cn-card").forEach((c) => c.addEventListener("click", () => switchTo(c.dataset.advisor)));
      return;
    }
    main.innerHTML = `${titleHtml(adv)}<div class="cn-body"><div class="cn-loading">${pick(`The ${esc(adv.role.toLowerCase())} is gathering the figures…`, "आंकड़े आ रहे हैं…")}</div></div>`;
    let mod;
    try {
      [mod] = await Promise.all([adv.load(), ensureData()]);
    } catch (err) {
      console.error(err);
      if (my === token) main.querySelector(".cn-body").innerHTML = `<p class="cn-empty pad">This advisor could not be loaded. <button type="button" class="btn" data-again>Retry</button></p>`;
      main.querySelector("[data-again]")?.addEventListener("click", () => show(id, params));
      return;
    }
    if (my !== token || app.mode !== "advisor") return;
    const body = main.querySelector(".cn-body");
    // The loading line stays while an advisor that awaits its own files mounts; it is removed once the view is up.
    const loading = body.querySelector(".cn-loading");
    body.replaceChildren(...(loading ? [loading] : []));
    const a = { adv, api: null, cleanup: [], bubbles: [], token: my };
    active = a;
    const ctx = {
      app, data, el: body, link, tip, params: { ...(adv.id === "explorer" && setup ? { setup } : adv.id === "energy" && sites ? { setup: sites } : adv.id === "beyond" && expected ? { setup: expected } : {}), ...params }, advisor: adv,
      on(name, fn) { const off = app.on(name, fn); a.cleanup.push(off); return off; },
      bubbles(id, opts = {}) {
        const b = createBubbles(app, `cn-${adv.id}-${id}`, opts);
        b.handlers = opts;
        a.bubbles.push(b);
        return b;
      },
      setResourceFilter(f) {
        if (!a.savedFilter) { a.savedFilter = { f: app.state.resourceFilter }; a.cleanup.push(() => app.setResourceFilter(a.savedFilter.f)); }
        app.setResourceFilter(f);
      },
      setShowResources(on) {
        if (!a.savedShow) { a.savedShow = { v: app.state.showResources }; a.cleanup.push(() => app.setShowResources(a.savedShow.v)); }
        app.setShowResources(on);
      },
      /** Colour the map with a lens (a lenses.json id, a lens object, or null) while this view is open. The lens the
       *  viewer had is restored on exit, unless they have picked another one themselves since. */
      setLens(ref) {
        if (!a.lensSaved) {
          a.lensSaved = { lens: app.state.lens, ours: new Set() };
          a.cleanup.push(() => {
            const cur = app.state.lens;
            if (cur === a.lensSaved.lens || (cur && !a.lensSaved.ours.has(cur))) return;
            app.setLens(a.lensSaved.lens || null);
          });
        }
        app.setLens(ref);
        if (app.state.lens) a.lensSaved.ours.add(app.state.lens);
      },
      switchTo,
      cleanup: (fn) => a.cleanup.push(fn),
    };
    try {
      a.api = (await mod.mount(ctx)) || {};
    } catch (err) {
      console.error(`advisor "${adv.id}" failed`, err);
      body.insertAdjacentHTML("beforeend", `<p class="cn-empty pad">Something went wrong drawing this advisor.</p>`);
      a.api = {};
    }
    loading?.remove();
    if (adv.id === "energy") { sites = null; app.hash.update(); }
    if (adv.id === "beyond") { expected = null; app.hash.update(); }
    if (adv.id === "explorer") { setup = null; app.hash.update(); }
    // The view may have been switched away while it awaited its files: undo what it registered.
    if (active !== a) {
      try { a.api?.destroy?.(); } catch (err) { console.error(err); }
      dispose(a);
      return;
    }
    // Map hover → dashboard, only while a view that wants it is open (the app skips hover work without listeners).
    if (a.api.onMapHover && active === a) {
      a.cleanup.push(app.on("hover", (h) => {
        try { a.api.onMapHover(h); } catch (err) { console.error(err); }
      }));
    }
  }

  function titleHtml(adv) {
    return `<div class="cn-title" style="--adv:${adv.color}">
      ${emblem(adv, 64)}
      <div class="cn-titles"><div class="cn-kind">${esc(adv.role)}</div><h2>${esc(adv.name)}</h2><p>${esc(adv.blurb)}</p></div>
    </div>`;
  }

  function councilHtml() {
    return `<div class="cn-title council"><div class="cn-titles"><div class="cn-kind">Your council</div><h2>Advisors</h2>
      <p>Each advisor opens a dashboard on one part of the real economy. Hover anything to see it on the map; hover the map to find it in the charts; click to drill in.</p></div></div>
      ${COUNCIL.map((g) => `<h4 class="cn-council-h">${esc(g.label)}</h4><div class="cn-council">${g.ids.map((id) => byId.get(id)).filter(Boolean).map((a) => `<button type="button" class="cn-card" data-advisor="${a.id}" style="--adv:${a.color}">
        ${emblem(a, 48)}<span class="t"><span class="r">${esc(a.role)}</span><b>${esc(a.name)}</b><span class="d">${esc(a.blurb)}</span></span></button>`).join("")}</div>`).join("")}
      <p class="cn-note pad">All figures are public data: the Census of India 2011, RBI state GDP, NFHS-5 and NFHS-6, ESA WorldCover, Natural Earth, WRI power plants, the Coal Directory, PPAC, MoPSW port and AAI airport traffic, UNESCO, NIRF, IBTrACS and USGS. Each dashboard lists its sources and caveats at the bottom.</p>`;
  }

  // --- map → dashboard --------------------------------------------------------------------------------------------
  let lastBubble = null;
  canvas?.addEventListener("pointermove", (e) => {
    if (app.mode !== "advisor" || !active || e.pointerType !== "mouse" || e.buttons) return;
    let hit = null, owner = null;
    for (const b of active.bubbles) {
      hit = b.hit(e.clientX, e.clientY);
      if (hit) { owner = b; break; }
    }
    if (hit !== lastBubble) {
      for (const b of active.bubbles) b.setHot(b === owner ? hit.key : null);
      lastBubble = hit;
      link.fromMap(() => {
        owner?.handlers.onHover?.(hit);
        if (!hit) for (const b of active.bubbles) b.handlers.onHover?.(null);
      });
    }
    if (hit && owner.handlers.tip) tip.show(e.clientX, e.clientY, owner.handlers.tip(hit));
    else tip.hide();
  });
  canvas?.addEventListener("pointerleave", () => {
    if (!lastBubble || !active) return;
    link.fromMap(() => { for (const b of active.bubbles) { b.setHot(null); b.handlers.onHover?.(null); } });
    lastBubble = null;
    tip.hide();
  });
  app.on("mapclick", (ev) => {
    if (app.mode !== "advisor" || !active) return false;
    for (const b of active.bubbles) {
      const hit = b.hit(ev.x, ev.y);
      if (hit && b.handlers.onClick) { b.handlers.onClick(hit); return true; }
    }
    return active.api?.onMapClick?.(ev) === true;
  });

  // --- mode -------------------------------------------------------------------------------------------------------
  app.registerMode("advisor", {
    enter(params) {
      // Remember where the camera was when the advisors opened (not on a switch between advisors), to fly back on exit.
      if (!pendingTeardown && !current) prevCam = { x: app.cam.x, y: app.cam.y, scale: app.cam.scale };
      pendingTeardown = false;
      if (app.isMobile()) app.clearSelection(); // the card of a place would lie over the advisor
      show(params?.id && byId.has(params.id) ? params.id : null, params);
    },
    exit() {
      // A switch between advisors is exit() + enter() in one go: keep the dock and only rebuild its content.
      pendingTeardown = true;
      token++;
      queueMicrotask(() => {
        if (!pendingTeardown) return;
        pendingTeardown = false;
        teardownView();
        current = null;
        framedFor = null;
        // Back to the view the advisors were opened from (unless another mode, e.g. the City view, took over).
        const p = prevCam;
        prevCam = null;
        if (p && app.mode == null) {
          const fs = app.cam.fitScale;
          if (fs > 0 && Math.abs(p.scale / fs - 1) < 0.03) app.home();
          else { app.cam.flyTo(p.x, p.y, p.scale, 650); app.requestDraw(); }
        }
        // Leave the left dock alone if another mode has already put its own content there.
        const d = dock, root = d?.querySelector(".cn-root");
        dock = null;
        if (!d || !root) return;
        root.remove();
        d.classList.remove("cn-dock");
        if (!d.children.length) app.ui.undock("left");
      });
    },
    onEscape() {
      if (active?.api?.onEscape?.() === true) return true;
      return false;
    },
  });

  app.hash.register("advisor", {
    get: () => (app.mode === "advisor" ? current || "council" : null),
    set(v) {
      if (v) {
        const id = byId.has(v) ? v : null;
        if (app.mode !== "advisor" || (id || "council") !== current) app.setMode("advisor", { id });
      } else if (app.mode === "advisor") app.setMode(null);
    },
  });

  // The Explorer's own table (level, columns, filters, sort, search), so a link shows the same one.
  let setup = null; // from a link, until the Explorer has opened
  app.hash.register("table", {
    get: () => (current === "explorer" && app.mode === "advisor" ? active?.api?.setup?.() ?? setup : null),
    set(v) {
      if (current === "explorer" && active?.api?.applySetup) { if (v) active.api.applySetup(v); } else setup = v;
    },
  });
  // The Energy advisor's filter: fuels, least size and state.
  let sites = null;
  app.hash.register("sites", {
    get: () => (current === "energy" && app.mode === "advisor" ? (active?.api?.setup?.() ?? sites) || null : null),
    set(v) {
      if (current === "energy" && active?.api?.applySetup) active.api.applySetup(v || ""); else sites = v;
    },
  });
  // Which of the four lists of "Better than expected" is open.
  let expected = null;
  app.hash.register("expected", {
    get: () => (current === "beyond" && app.mode === "advisor" ? (active?.api?.setup?.() ?? expected) || null : null),
    set(v) {
      if (current === "beyond" && active?.api?.applySetup) active.api.applySetup(v || ""); else expected = v;
    },
  });
  /** For "Cite this view": what the open advisor shows, and its sources; null when none is open. */
  const cite = () => {
    if (app.mode !== "advisor" || !active) return null;
    return active.api?.cite?.() || { what: `${active.adv.name}: advisor's dashboard`, sources: (dock?.querySelector("[data-sources]")?.dataset.sources || "").split(" ").filter(Boolean) };
  };

  app.advisors = { cite, list: ADVISORS, open: (id, params) => switchTo(id, params), get current() { return current; }, data: () => data, ensureData };
}
