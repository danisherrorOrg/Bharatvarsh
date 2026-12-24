// Two lenses side by side: the lens on the left, a second one right of a line you can drag, on one map.
import { esc } from "../../format.js";
import { icon, glyph } from "../../ui/icon.js";
import { formatLensValue } from "../../ui/lenses.js";
import { pick } from "../../i18n/index.js";

const START = ["literacy", "mpi_poor"]; // the pair a first visit opens on
const CATS = 6; // the categories a key names

export function setup(app, { opened }) {
  const { state } = app;
  const lenses = [...app.lensById.values()];
  const el = document.createElement("div");
  el.className = "split";
  el.hidden = true;
  el.innerHTML = `<div class="split-bar panel" role="group" aria-label="Two lenses side by side">
      <select data-side="left" aria-label="Lens on the left"></select>
      <button type="button" class="icon-btn" data-swap title="Swap the two lenses" aria-label="Swap the two lenses">⇄</button>
      <select data-side="right" aria-label="Lens on the right"></select>
      <button type="button" class="icon-btn" data-close aria-label="Back to one map">${icon("close", "✕", { size: 12 })}</button></div>
    <div class="split-line" role="slider" tabindex="0" aria-label="Line between the two lenses" aria-valuemin="5" aria-valuemax="95"><span aria-hidden="true">⇔</span></div>
    <div class="split-key left panel" aria-hidden="true"></div><div class="split-key right panel" aria-hidden="true"></div>`;
  document.body.appendChild(el);
  const line = el.querySelector(".split-line"), keys = el.querySelectorAll(".split-key"), sel = (s) => el.querySelector(`[data-side="${s}"]`);
  const groups = app.data.lenses.groups || [];
  for (const s of ["left", "right"]) {
    sel(s).innerHTML = groups.map((g) => {
      const list = lenses.filter((l) => l.group === g.id);
      return list.length ? `<optgroup label="${esc(g.name)}">${list.map((l) => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join("")}</optgroup>` : "";
    }).join("");
  }
  let isOpen = false, had = null;

  function sync() {
    if (!isOpen) return;
    if (!state.lens || !state.lens2) return close();
    sel("left").value = state.lens.id;
    sel("right").value = state.lens2.id;
    line.style.left = `${state.split * 100}%`;
    line.setAttribute("aria-valuenow", String(Math.round(state.split * 100)));
    // Each lens's colours beside the line, on its own half: the one large legend would lie over the other's map.
    el.style.setProperty("--split", `${state.split * 100}%`);
    [state.lens, state.lens2].forEach((l, k) => { if (keys[k].dataset.lens !== l.id) { keys[k].dataset.lens = l.id; keys[k].innerHTML = keyOf(l); } });
  }
  function keyOf(lens) {
    const l = { ...lens, unit: lens.unit?.split(",")[0] }; // "°C, 1991–2020 against 1961–1990" at both ends would fill the key
    const name = `<b>${glyph(l, 15)} <span>${esc(l.name)}</span></b>`;
    if (l.format === "category" && l.categories) return `${name}<div class="split-cats">${l.categories.slice(0, CATS).map((c) => `<span><u style="background:${esc(c.color)}"></u><span>${esc(c.name)}</span></span>`).join("")}${l.categories.length > CATS ? `<span>${pick(`and ${l.categories.length - CATS} more`, `और ${l.categories.length - CATS}`)}</span>` : ""}</div>`;
    return `${name}<i style="background:linear-gradient(90deg, ${l.ramp.map(esc).join(",")})"></i><div class="split-ends"><span>${esc(formatLensValue(l, l.domain[0]))}</span><span>${esc(formatLensValue(l, l.domain[1]))}</span></div>`;
  }
  function open(left = state.lens?.id || START[0], right = START.find((id) => id !== left)) {
    had = had ?? { lens: state.lens?.id ?? null };
    isOpen = true;
    el.hidden = false;
    document.body.classList.add("split-on");
    app.setSplit(right); // first: a lens change with no second lens ends the comparison (sync)
    app.setLens(left);
    sync();
    app.hash.update();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    had = null;
    el.hidden = true;
    document.body.classList.remove("split-on");
    clearOf(0);
    app.setSplit(null);
    app.hash.update();
  }
  /** The line in the middle of the map that a panel of this width on the left leaves free, and the bar with it. */
  const clearOf = (left) => { el.style.setProperty("--split-left", `${left}px`); if (left) { app.setSplit(state.lens2, (left + innerWidth) / 2 / innerWidth); sync(); } };
  // Closed by hand: the keyboard goes back to the map.
  const closeBack = () => { close(); document.getElementById("map")?.focus({ preventScroll: true }); };
  const move = (x) => { app.setSplit(state.lens2, x / innerWidth); sync(); app.hash.update(); };
  line.addEventListener("pointerdown", (e) => { line.setPointerCapture(e.pointerId); e.preventDefault(); line.focus(); });
  line.addEventListener("pointermove", (e) => { if (line.hasPointerCapture(e.pointerId)) move(e.clientX); });
  line.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -0.03, ArrowRight: 0.03 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    move((state.split + step) * innerWidth);
  });
  el.addEventListener("change", (e) => {
    if (e.target.dataset.side === "left") app.setLens(e.target.value);
    if (e.target.dataset.side === "right") app.setSplit(e.target.value);
    sync();
    app.hash.update();
  });
  el.querySelector("[data-swap]").onclick = () => { const [a, b] = [state.lens.id, state.lens2.id]; app.setLens(b); app.setSplit(a); sync(); app.hash.update(); };
  el.querySelector("[data-close]").onclick = closeBack;
  app.on("lens", sync); // turning the lens off ends the comparison
  app.registerCellInfo({
    id: "lens2",
    tooltip: (cell) => (isOpen && state.lens2 && app.w.raw.owner[cell] >= 0
      ? `${glyph(state.lens2, 13)} ${esc(state.lens2.name)}: <b>${esc(formatLensValue(state.lens2, app.lensAt(cell, state.lens2)))}</b>` : ""),
  });
  app.hash.register("lens2", {
    get: () => (isOpen ? state.lens2?.id : null),
    set: (v) => { if (v && app.lensById.has(v) && state.lens) open(state.lens.id, v); else if (!v) close();
      else if (!app.lensById.has(v)) app.ui.toast?.(pick("This link names a second lens that this map does not have", "इस लिंक का दूसरा लेंस इस नक्शे में नहीं है")); },
  });
  app.hash.register("split", { // where the line stands, 0.05 to 0.95; the middle is not written
    quiet: true,
    get: () => (isOpen && Math.abs(state.split - 0.5) >= 0.005 ? state.split.toFixed(2) : null),
    set: (v) => { const at = v == null ? 0.5 : Number(v); if (Number.isFinite(at)) { app.setSplit(state.lens2, at); sync(); } },
  });
  return { open: () => { opened(); open(); line.focus({ preventScroll: true }); app.ui.toast?.(pick("Drag the line to compare", "तुलना के लिए रेखा खींचें")); }, close: closeBack, clearOf, get isOpen() { return isOpen; }, show: open }; // show: from a story, which stays open
}
