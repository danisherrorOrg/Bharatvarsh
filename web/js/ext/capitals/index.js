// Capitals: a gold star on the map at the capital of every state and union territory (summer, winter and joint
// capitals and Goa's assembly seat too), with its name, and the "States & UTs" list in the top bar: all 28 states
// and 8 union territories with their capitals, a click opening the state's panel. Data: states.json `capitals`.
import { esc } from "../../format.js";
import { LABEL_FONT } from "../../world.js";

const ROLE = { capital: "Capital", summer: "Summer capital", winter: "Winter capital", joint: "Joint capital", legislature: "Legislature" };
const STAR = `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.5l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.7l7.1-.6z"/></svg>`;

const CSS = `
.cap-pop { position: fixed; z-index: 40; width: min(340px, calc(100vw - 16px)); max-height: calc(100vh - var(--topbar-h) - 24px);
  overflow: auto; padding: 8px; }
.cap-pop h3 { font-family: var(--serif); color: var(--gold); font-size: 11px; font-weight: normal; letter-spacing: .18em;
  text-transform: uppercase; margin: 6px 6px 4px; }
.cap-pop h3:first-child { margin-top: 2px; }
.cap-row { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 2px 10px; width: 100%; text-align: left;
  padding: 6px 8px; border-radius: 4px; cursor: pointer; background: none; border: 1px solid transparent; color: var(--ink); font: 13px var(--sans); }
.cap-row:hover, .cap-row:focus-visible { background: rgba(201,164,92,.15); border-color: rgba(201,164,92,.35); }
.cap-row[aria-current="true"] { border-color: var(--gold); }
.cap-row .cn { font-family: var(--serif); color: var(--gold-bright); font-size: 14px; }
.cap-row .ca { color: var(--ink-dim); font-size: 11px; grid-column: 1 / -1; }
.cap-row .ca b { color: var(--ink); font-weight: 600; }
.cap-row .cs { display: inline-block; width: 7px; height: 7px; border-radius: 2px; margin-right: 6px; vertical-align: 1px; }
`;

/** One map point per place: Chandigarh is the capital of three, so its roles are merged. */
function capitalPoints(states) {
  const byKey = new Map();
  for (const s of states) {
    for (const c of s.capitals || []) {
      const k = `${c.name}|${c.x}|${c.y}`;
      if (!byKey.has(k)) byKey.set(k, { name: c.name, x: c.x, y: c.y, city: c.city, main: false, of: [] });
      const p = byKey.get(k);
      p.of.push({ abbr: s.abbr, state: s.name, role: c.role, note: c.note });
      if (c === s.capitals[0]) p.main = true;
    }
  }
  return [...byKey.values()];
}

function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    ctx[i ? "lineTo" : "moveTo"](x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  ctx.closePath();
}

const roleText = (p) => p.of.map((o) => `${ROLE[o.role] || "Capital"} of ${esc(o.state)}`).join("<br>");

export function install(app) {
  const states = app.data.states;
  if (!Array.isArray(states) || !states.some((s) => s.capitals?.length)) {
    console.info("capitals: states.json has no capitals; skipped");
    return;
  }
  const { w } = app;
  const points = capitalPoints(states);
  const on = { capitals: true };

  // --- the map layer ----------------------------------------------------------------------------------------------
  const layer = {
    id: "capitals", z: 67, // over the city tiles and sites, under the fog
    visible: () => on.capitals, sig: () => "cap1",
    draw(ctx, vp, _w, o) {
      o.screen();
      const W = (vp.x1 - vp.x0) * o.s, H = (vp.y1 - vp.y0) * o.s, shown = [];
      const big = o.Rpx >= 6;
      for (const p of points) {
        const [x, y] = o.toScreen(p.x, p.y);
        if (x < -60 || y < -20 || x > W + 60 || y > H + 20) continue;
        const r = (p.main ? 7 : 5.5) * (big ? 1.15 : 1);
        starPath(ctx, x, y, r);
        ctx.fillStyle = p.main ? "#f4c542" : "#e9dcb4";
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = "#3a2508";
        ctx.fill();
        ctx.stroke();
        shown.push([p, x, y, r]);
      }
      if (o.lens) return;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(20,14,6,.85)";
      // Main capitals first; a name that would overlap one already drawn is left out (its star still shows).
      const boxes = [];
      shown.sort((a, b) => b[0].main - a[0].main);
      for (const [p, x, y, r] of shown) {
        ctx.font = `${p.main ? "700" : "600"} ${p.main ? 11 : 10}px ${LABEL_FONT}`;
        const hw = ctx.measureText(p.name).width / 2 + 2, top = y + r + 1, box = [x - hw, top, x + hw, top + 13];
        if (boxes.some((b) => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) continue;
        boxes.push(box);
        ctx.fillStyle = p.main ? "#fbe7a6" : "#efe4c6";
        ctx.strokeText(p.name, x, y + r + 1);
        ctx.fillText(p.name, x, y + r + 1);
      }
    },
    hit(x, y, Rpx) {
      const reach = (9 * layer.R) / Rpx; // ~9 css px
      let best = null, bd = reach;
      for (const p of points) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bd) { bd = d; best = p; }
      }
      return best && { kind: "capital", data: best };
    },
    tooltip: (it) => `<b>★ ${esc(it.data.name)}</b><br>${roleText(it.data)}${
      it.data.of.filter((o) => o.note).map((o) => `<br><span class="muted">${esc(o.note)}</span>`).join("")}`,
    R: w.grid.R,
  };
  app.registerStaticLayer(layer);
  app.ui.addMapToggle({
    id: "capitals", label: "Capitals", icon: "g-people", default: true,
    title: "Capitals of the states and union territories, with their summer, winter and joint capitals",
    get: () => on.capitals,
    set: (v) => { on.capitals = !!v; app.requestDraw(); },
  });

  // Small capitals that are not census cities can be searched for too (the cities already are).
  app.search?.add?.(points.filter((p) => !p.city).map((p) => ({
    name: p.name, icon: "g-people", size: 50_000,
    sub: p.of.map((o) => `${ROLE[o.role] || "Capital"} of ${o.state}`).join(" · "),
    pick: (a) => { a.ui.setMapToggle?.("capitals", true); a.selectState(p.of[0].abbr, { fly: false }); a.flyTo(p.x, p.y, 4); },
  })));

  // --- the States & UTs list --------------------------------------------------------------------------------------
  if (!document.getElementById("capitals-css")) {
    const st = document.createElement("style");
    st.id = "capitals-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const pop = document.createElement("div");
  pop.id = "capitals-pop";
  pop.className = "panel cap-pop";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "States and union territories");
  pop.hidden = true;
  document.body.appendChild(pop);

  const idx = new Map(w.raw.states.map((s, i) => [s.abbr, i]));
  const color = (abbr) => {
    const c = w.stateColor?.[idx.get(abbr)];
    return c ? `rgb(${c[0]},${c[1]},${c[2]})` : "transparent";
  };
  const row = (s) => `<button type="button" class="cap-row" data-abbr="${esc(s.abbr)}">
      <span class="cn"><span class="cs" style="background:${color(s.abbr)}"></span>${esc(s.name)}</span>
      <span class="ca">${(s.capitals || []).map((c) => `${esc(ROLE[c.role] || "Capital")}: <b>${esc(c.name)}</b>`).join(" · ") || "–"}</span>
    </button>`;
  const byName = (a, b) => a.name.localeCompare(b.name);
  const full = states.filter((s) => s.type !== "ut").sort(byName);
  const uts = states.filter((s) => s.type === "ut").sort(byName);
  pop.innerHTML = `<h3>${full.length} states</h3>${full.map(row).join("")}<h3>${uts.length} union territories</h3>${uts.map(row).join("")}`;

  let btn = null;
  const place = () => {
    const b = btn?.getBoundingClientRect();
    const top = (document.getElementById("topbar")?.offsetHeight || 40) + 6;
    pop.style.top = `${top}px`;
    const width = pop.offsetWidth || 340;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, (b ? b.right : innerWidth) - width))}px`;
  };
  const mark = () => {
    const sel = app.state?.selectedState;
    pop.querySelectorAll(".cap-row").forEach((r) => r.setAttribute("aria-current", String(idx.get(r.dataset.abbr) === sel)));
  };
  const close = () => {
    if (pop.hidden) return;
    pop.hidden = true;
    btn?.setAttribute("aria-expanded", "false");
  };
  const open = () => {
    pop.hidden = false;
    btn?.setAttribute("aria-expanded", "true");
    mark();
    place();
    (pop.querySelector('.cap-row[aria-current="true"]') || pop.querySelector(".cap-row"))?.focus();
  };
  btn = app.ui.addTopButton({
    id: "btn-states", label: "States & UTs", title: "All states and union territories with their capitals",
    onClick: (e) => { e.stopPropagation(); pop.hidden ? open() : close(); },
  });
  if (btn) {
    btn.innerHTML = `${STAR}<span class="lbl">States &amp; UTs</span>`;
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "capitals-pop");
  }
  pop.addEventListener("click", (e) => {
    const r = e.target.closest(".cap-row");
    if (!r) return;
    close();
    app.selectState(r.dataset.abbr, { fly: true });
  });
  pop.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.stopPropagation(); close(); btn?.focus(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const rows = [...pop.querySelectorAll(".cap-row")];
      const k = rows.indexOf(document.activeElement);
      rows[(k + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length]?.focus();
      e.preventDefault();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!pop.hidden && !pop.contains(e.target) && !btn?.contains(e.target)) close();
  });
  addEventListener("resize", () => { if (!pop.hidden) place(); });
}
