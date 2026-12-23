// Two places side by side: any two states, districts or cities, over every figure both have. The figures and their notes are the
// advisors' (ext/advisors/core/data.js), so a number here is the same number there.
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { pick, placeName } from "../../i18n/index.js";
import { aliasOf } from "../../app/aliases.js";

const LEVEL = { s: "states", d: "districts", c: "cities" };
const COLORS = ["#ffcf4d", "#6fd0ff"];
const START = ["s:JK", "s:KL"];
const DISTRICT = "the mix of work of the district the city is in";
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const GROUPS = ["People", "Economy", "Prosperity", "Knowledge", "Homes", "Health", "Farming", "Land", "Energy", "Hazards", "Religion", "Language", "Other"];

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel cmp-panel";
  el.hidden = true;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Compare two places");
  document.body.appendChild(el);
  let isOpen = false, data = null, kit = null, prov = null, places = null, refs = [...START], restore = null;

  async function load() {
    if (data) return;
    const [m, f, p] = await Promise.all([import("../advisors/core/data.js"), import("../advisors/core/fmt.js"), import("../advisors/core/provenance.js"), app.loadCounties(), app.loadData("citizens"), app.loadData("infrastructure")]);
    data = m.buildData(app);
    kit = f;
    prov = p;
    places = [];
    for (const [p, id] of Object.entries(LEVEL)) {
      for (const r of data.levels[id]?.rows || []) {
        const kind = id === "states" ? r.v.type : `${id === "cities" ? "City" : "District"}, ${r.sub}`;
        places.push({ ref: `${p}:${r.key}`, level: data.levels[id], row: r, label: `${r.name} (${kind})`, n: norm(`${r.name} ${placeName(r.name)} ${r.also || ""}`), pop: r.v.population || 0, rank: "scd".indexOf(p) });
      }
    }
  }
  /** Two places from what was asked for: a wrong or missing one is filled by another of the same kind. */
  function complete(next) {
    const [a, b] = next.map((r) => (at(r) ? r : null));
    const other = (ref) => {
      const p = at(ref), same = places.filter((x) => x.level === p.level && x.ref !== ref);
      if (ref.startsWith("s:")) return START.find((r) => r !== ref);
      const near = ref.startsWith("d:") ? same.filter((x) => x.row.v.state === p.row.v.state) : [];
      return (near.length ? near : same).reduce((m, x) => (x.pop > m.pop ? x : m)).ref;
    };
    if (a && b) return [a, b];
    return a ? [a, other(a)] : b ? [other(b), b] : START;
  }
  const at = (ref) => places.find((p) => p.ref === ref) || null;
  // A state may be written by its code in a link (s:JK); its key is the short form already.
  const find = (q) => {
    const t = norm(q).trim();
    if (!t) return [];
    return places.filter((p) => p.n.includes(t)).sort((a, b) => (b.n.startsWith(t) - a.n.startsWith(t)) || a.rank - b.rank || b.pop - a.pop).slice(0, 7);
  };

  const yearOf = (f, row) => (f.own ? f.year : prov.yearOf(f, row, data.nat.gdp_year));
  /** What only cities have: the age, schooling and work of their people (citizens.json), and the airport near them. */
  function cityRows(a, b) {
    const people = app.data.citizens?.cities || {}, one = (p) => people[p.ref.slice(2)] || {};
    const port = (p) => {
      const c = app.data.cities.find((x) => x.id === p.ref.slice(2));
      return (app.data.infrastructure?.airports || []).filter((x) => x.passengers != null && Math.hypot(x.x - c.x, x.y - c.y) <= 60).sort((x, y) => y.passengers - x.passengers)[0]?.passengers ?? null;
    };
    const own = (key, label, group, format, get, description, year = "2011", why = null) => ({ f: { own: true, why, key, label, group, format, unit: null, description, year }, va: get(a) ?? null, vb: get(b) ?? null });
    const job = (k) => (p) => one(p).workforce?.shares?.[k];
    return [
      own("median_age", "Median age", "People", "float", (p) => one(p).age?.median, "Half of the people are younger than this"),
      own("young", "Aged 15 to 29", "People", "pct", (p) => one(p).age?.shares?.young, "Share of the people"),
      own("graduates", "Graduates", "Knowledge", "pct", (p) => one(p).education?.graduates, "Share of the people of 25 and over with a degree"),
      own("office", "Work in offices, IT and finance", "Economy", "pct", job("office"), "Share of the workers", "2011", DISTRICT),
      own("maker", "Work in factories and workshops", "Economy", "pct", job("maker"), "Share of the workers", "2011", DISTRICT),
      own("trader", "Work in trade", "Economy", "pct", job("trader"), "Share of the workers", "2011", DISTRICT),
      own("airport", "Airport passengers a year", "Economy", "int", port, "The busiest airport within 60 km of the city", app.data.infrastructure?.airports?.[0]?.year || ""),
    ].filter((r) => r.va != null || r.vb != null);
  }

  function table(a, b) {
    const other = (f) => (b.level === a.level ? f : b.level.field(f.key));
    const rows = a.level.fields.filter((f) => f.group !== "Name" && other(f)).map((f) => ({ f, va: a.level.value(a.row, f.key), vb: b.level.value(b.row, f.key) }))
      .filter((r) => (r.va != null && r.va !== "") || (r.vb != null && r.vb !== ""))
      .filter((r) => r.f.group !== "Energy" || r.va || r.vb); // no power plant in either place says nothing
    const order = (g) => { const k = GROUPS.indexOf(g); return k < 0 ? GROUPS.length : k; };
    if (a.ref[0] === "c" && b.ref[0] === "c") rows.push(...cityRows(a, b));
    const groups = [...new Set(rows.map((r) => r.f.group))].sort((x, y) => order(x) - order(y));
    const cell = (f, v, w, side, row) => {
      const why = f.own ? f.why : prov.approxOf(f, row), year = yearOf(f, row);
      return `<td class="cmp-v ${side}${v == null ? " none" : ""}"${why ? ` title="≈ ${esc(why)}"` : ""}><span>${why ? "≈ " : ""}${esc(kit.fmtValue(f.format, v, f.unit))}</span>${
        year && v != null && perRow(f) ? ` <small>${esc(year)}</small>` : ""}${w == null ? "" : `<i style="width:${(w * 100).toFixed(1)}%"></i>`}</td>`;
    };
    // Crop years and state accounts can differ between the two places: then the year stands by each value.
    const perRow = (f) => yearOf(f, a.row) !== yearOf(f, b.row);
    const year = (f) => (perRow(f) ? "" : yearOf(f, a.row));
    return groups.map((g) => `<tbody><tr><th colspan="3" scope="colgroup">${esc(g)}</th></tr>${rows.filter((r) => r.f.group === g).map(({ f, va, vb }) => {
      const num = f.format !== "text" && Number.isFinite(va) && Number.isFinite(vb), max = num ? Math.max(Math.abs(va), Math.abs(vb)) : 0;
      return `<tr title="${esc([f.unit, f.description].filter(Boolean).join(". "))}">${cell(f, va, max ? Math.abs(va) / max : null, "l", a.row)}
        <td class="cmp-f">${esc(f.label.replace(/ ≈$/, ""))}${year(f) && !f.label.includes(year(f)) ? ` <small>${esc(year(f))}</small>` : ""}</td>${cell(f, vb, max ? Math.abs(vb) / max : null, "r", b.row)}</tr>`;
    }).join("")}</tbody>`).join("");
  }

  function render() {
    const [a, b] = refs.map(at);
    if (!a || !b) return;
    el.classList.remove("cmp-typing"); // the figures are these two places' now
    const box = (p, k) => `<div class="cmp-side" style="--c:${COLORS[k]}"><input type="search" data-k="${k}" value="${esc(p.label)}" autocomplete="off" spellcheck="false"
      role="combobox" aria-expanded="false" aria-controls="cmp-list-${k}" aria-label="${k ? "Second place" : "First place"}">
      <div class="cmp-list panel" id="cmp-list-${k}" role="listbox" hidden></div></div>`;
    el.innerHTML = `<button type="button" class="icon-btn cmp-close" aria-label="Close (Esc)">${icon("close", "✕", { size: 12 })}</button>
      <h2>Compare two places</h2>
      <div class="cmp-head">${box(a, 0)}<button type="button" class="icon-btn" data-swap aria-label="Swap the two places" title="Swap">⇄</button>${box(b, 1)}</div>
      <div class="cmp-body"><table>${table(a, b)}</table>
      <p class="muted">Bars compare the two values of a row with each other. ≈ marks an estimate: a city's or district's GSDP is its state's, shared out by people. The small year is when it was measured. Point at a row, or tap it, for what it measures.</p></div>`;
    el.querySelector(".cmp-close").onclick = close;
    el.querySelector("[data-swap]").onclick = () => set([refs[1], refs[0]]);
    el.querySelectorAll("input").forEach((i) => wire(i));
    el.style.setProperty("--a", COLORS[0]);
    el.style.setProperty("--b", COLORS[1]);
  }

  function wire(input) {
    const k = +input.dataset.k, list = input.nextElementSibling;
    let hits = [], sel = 0, typed = false; // typed: the figures below are still the last place's
    const draw = () => {
      const none = !hits.length && typed;
      list.hidden = !hits.length && !none;
      input.setAttribute("aria-expanded", String(!list.hidden));
      el.classList.toggle("cmp-typing", typed);
      list.innerHTML = none ? `<p class="muted">${/^(india|bharat|भारत)$/i.test(input.value.trim()) ? "India's own figures stand beside each state's in its panel. Pick a state, district or city here." : "No state, district or city has this name."}</p>` : hits.map((p, i) => `<div role="option" class="sr-item${i === sel ? " sel" : ""}" aria-selected="${i === sel}" data-i="${i}">${esc(p.label)}</div>`).join("");
    };
    const choose = (p) => { if (p) set(refs.map((r, i) => (i === k ? p.ref : r)), k); };
    input.addEventListener("focus", () => input.select());
    input.addEventListener("input", () => { hits = find(input.value); sel = 0; typed = !!input.value.trim(); draw(); });
    input.addEventListener("keydown", (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && hits.length) { e.preventDefault(); sel = (sel + step + hits.length) % hits.length; draw(); }
      if (e.key === "Enter") { e.preventDefault(); choose(hits[sel]); }
      if (e.key === "Escape" && !list.hidden) { e.stopPropagation(); hits = []; typed = false; draw(); input.value = at(refs[k]).label; }
    });
    input.addEventListener("blur", () => setTimeout(() => { if (input.isConnected) { hits = []; typed = false; draw(); input.value = at(refs[k]).label; } }, 150));
    list.addEventListener("pointerdown", (e) => { e.preventDefault(); const i = e.target.closest("[data-i]"); if (i) choose(hits[+i.dataset.i]); });
  }

  // Both places outlined on the map, each in its column's colour.
  app.registerOverlay({
    id: "compare", z: 40, space: "world",
    draw(ctx, cam) {
      if (!isOpen || !data) return;
      const { grid } = app.w;
      refs.map(at).forEach((p, k) => {
        if (!p) return;
        const cells = new Set(p.level.cellsOf(p.row));
        ctx.beginPath();
        for (const c of cells) {
          const x = grid.cx(c), y = grid.cy(c), C = grid.corners;
          for (let d = 0; d < 6; d++) {
            const j = grid.neighbour(c, d);
            if (j >= 0 && cells.has(j)) continue;
            ctx.moveTo(x + C[d][0], y + C[d][1]);
            ctx.lineTo(x + C[(d + 1) % 6][0], y + C[(d + 1) % 6][1]);
          }
        }
        ctx.lineCap = "round";
        for (const [w, c] of [[6, "rgba(10,10,14,.75)"], [3, COLORS[k]]]) { ctx.lineWidth = w / cam.scale; ctx.strokeStyle = c; ctx.stroke(); }
      });
    },
  });
  function frame() {
    let b = null;
    const { grid } = app.w;
    for (const p of refs.map(at)) for (const c of p?.level.cellsOf(p.row) || []) {
      const x = grid.cx(c), y = grid.cy(c);
      b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
    }
    if (b) app.fitBounds(b[0] - 60, b[1] - 60, b[2] + 60, b[3] + 60, { padRight: app.isMobile() ? 24 : el.offsetWidth + 40, padBottom: app.isMobile() ? el.offsetHeight - 40 : 24, maxScale: 1.6 });
  }
  function set(next, focus = null) {
    refs = next;
    render();
    frame();
    if (focus != null) el.querySelector(`input[data-k="${focus}"]`)?.blur();
    app.hash.update();
    app.requestDraw();
  }
  async function open(next = refs) {
    opened();
    if (!isOpen) restore = document.activeElement;
    isOpen = true;
    app.clearSelection();
    el.hidden = false;
    document.body.classList.add("cmp-on");
    if (!data) el.innerHTML = `<p class="muted">Loading the figures…</p>`;
    await load();
    if (!isOpen) return;
    set(complete(next));
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    const had = el.contains(document.activeElement);
    el.hidden = true;
    document.body.classList.remove("cmp-on");
    if (had) refocus(restore);
    app.hash.update();
    app.requestDraw();
  }
  app.hash.register("compare", {
    get: () => (isOpen ? refs.join(",") : null),
    set: (v) => { if (!v) close(); else if (!isOpen || refs.join(",") !== v) open(v.split(",")); },
  });
  return {
    open: () => {
      // Start from what is open: a state, district or city beside another of its kind.
      const s = app.state, r = s.selectedCity ? `c:${s.selectedCity.id}` : s.selectedDistrict != null ? `d:${app.w.raw.counties[s.selectedDistrict].code}`
        : s.selectedState != null ? `s:${app.w.raw.states[s.selectedState].abbr}` : null;
      open(!r ? refs : r[0] === refs[1][0] && r !== refs[1] ? [r, refs[1]] : [r]); // the last partner stays only if it is of the same kind
    },
    close, get isOpen() { return isOpen; },
  };
}
