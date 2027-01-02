// Two measures in one map: two lenses, each in thirds, in nine colours. The legend is a square of the nine with the number of districts in
// each; press one to see only its districts and their names. Address: #two=literacy,sex_ratio. The sums and the words are in twoModel.js.
import { esc } from "../../format.js";
import { icon, glyph } from "../../ui/icon.js";
import { formatLensValue } from "../../ui/lenses.js";
import { patternsOn, setPatterns, swatch } from "../../ui/patterns.js";
import { luminance, parseHex } from "../../color.js";
import { drawn, pick, placeName } from "../../i18n/index.js";
import { relation, relationLine } from "../advisors/core/relation.js";
import { yearOf } from "../advisors/core/provenance.js";
import { bandOf, canCut, classText, CORNERS, districtsText, districtValues, NINE, nine, pairLens, statesNote } from "./twoModel.js";

const START = ["literacy", "sex_ratio", "mpi_poor"]; // the pair a first visit opens on, and what stands in for one that is taken
const INK = NINE.map((c) => (luminance(parseHex(c)) > 0.2 ? "#14110b" : "#fff"));

export function setup(app, { opened }) {
  const { state, w } = app;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/two.css", import.meta.url).href;
  document.head.appendChild(css);

  const lenses = [...app.lensById.values()].filter(canCut);
  const usable = (id) => lenses.find((l) => l.id === id) || null;
  const options = (app.data.lenses.groups || []).map((g) => {
    const list = lenses.filter((l) => l.group === g.id);
    return list.length ? `<optgroup label="${esc(drawn(g.name))}">${list.map((l) => `<option value="${esc(l.id)}">${esc(drawn(l.name))}</option>`).join("")}</optgroup>` : "";
  }).join("");

  let want = null; // [a, b]: the ids that are on, or on their way while the districts load
  let lens = null; // the two as one lens, while it is on
  let chosen = null; // the class that is shown alone
  let had = null; // the lens of before, which closing brings back
  let box = null; // the legend's element
  let more = false; // on a phone: how the thirds are cut, too

  let rows = null, hexes = null;
  const figures = new Map(); // lens id → its value in each district
  function valuesOf(l) {
    if (!rows) {
      const file = app.data.counties;
      rows = file.rows.map((r) => Object.fromEntries(file.columns.map((c, j) => [c, r[j]])));
      hexes = rows.map(() => []);
      w.raw.county.forEach((d, i) => { if (d >= 0) hexes[d].push(i); });
      rows.forEach((r, k) => { if (!hexes[k].length && Number.isInteger(r.cell)) hexes[k].push(r.cell); }); // smaller than a hex: the one it lies in
    }
    if (!figures.has(l.id)) figures.set(l.id, districtValues(l, rows, (k) => hexes[k]));
    return figures.get(l.id);
  }

  async function show(a, b) {
    const first = !want;
    want = [a, b];
    if (!app.data.counties) await app.loadData("counties");
    if (want?.[0] !== a || want[1] !== b) return; // closed, or another pair, while it loaded
    if (!app.data.counties) { want = null; return void app.ui.toast?.(pick("The districts' figures did not load", "ज़िलों के आंकड़े नहीं आ पाए")); }
    if (app.explore?.split.isOpen) app.explore.split.close();
    if (first) had = state.lens?.pair ? null : state.lens;
    chosen = null;
    const [x, y] = [usable(a), usable(b)];
    lens = Object.assign(pairLens(x, y, nine(valuesOf(x), valuesOf(y)), w.raw.county), { legend });
    app.setLens(lens, { remember: false });
    app.hash.update();
  }
  function close() {
    if (!want) return;
    const was = lens, back = had;
    want = lens = chosen = had = null;
    if (was && state.lens === was) app.setLens(back, { remember: false });
    app.hash.update();
  }
  // Another lens was chosen, or none: the two are over.
  app.on("lens", (l) => { if (lens && l !== lens) { want = lens = chosen = had = null; app.hash.update(); } });

  // ---- the legend (ui/lenses.js gives it the legend's place) ----
  const limits = (l, t, arrow) => {
    const plain = { ...l, unit: null }, [low, , high] = t.groups, v = (x) => esc(formatLensValue(plain, x));
    return `<div class="two-cut"><b aria-hidden="true">${arrow}</b> <span>${esc(drawn(l.name))}: ${[low && pick(`low to ${v(low.max)}`, `कम: ${v(low.max)} तक`), high && pick(`high from ${v(high.min)}`, `ज़्यादा: ${v(high.min)} से`)].filter(Boolean).join(", ")}${l.unit ? ` <small>${esc(drawn(l.unit))}</small>` : ""}</span></div>`;
  };
  function legend(el) {
    box = el;
    const [a, b] = lens.pair, c = lens.classes;
    const cell = (k) => `<button type="button" class="two-cell" data-k="${k}" style="background-color:${NINE[k]};${swatch(k)}" title="${esc(lens.categories[k].name)}"
        aria-label="${esc(`${lens.categories[k].name}: ${districtsText(c.counts[k])}`)}"><span style="color:${INK[k]};background:${NINE[k]}">${c.counts[k]}</span></button>`;
    const select = (side, label, now) => `<label><b aria-hidden="true">${side === "a" ? "→" : "↑"}</b><select data-side="${side}" aria-label="${label}">${options.replace(`value="${esc(now)}"`, `value="${esc(now)}" selected`)}</select></label>`;
    el.innerHTML = `<div class="two">
      <div class="lg-head"><span class="lg-ic">${icon("nine", "▦", { size: 18 })}</span><span class="title">${pick("Two measures in one map", "एक नक्शे में दो आंकड़े")}</span>
        <button type="button" class="icon-btn two-info" data-info aria-expanded="${more}" aria-label="${pick("How the thirds are cut", "तिहाइयां कैसे बनीं")}">${more ? "−" : "+"}</button>
        <button type="button" class="icon-btn" data-close aria-label="${pick("Back to one measure", "एक ही आंकड़े पर लौटें")}">${icon("close", "✕", { size: 11 })}</button></div>
      <div class="two-pick">${select("a", pick("First measure", "पहला आंकड़ा"), a.id)}
        <button type="button" class="icon-btn" data-swap title="${pick("Swap the two", "दोनों की अदला-बदली")}" aria-label="${pick("Swap the two", "दोनों की अदला-बदली")}">⇄</button>${select("b", pick("Second measure", "दूसरा आंकड़ा"), b.id)}</div>
      ${statesNote(a, b) ? `<p class="two-states">${esc(statesNote(a, b))}</p>` : ""}
      <p class="two-rel" data-en>${esc([relationLine(relation(valuesOf(a).map((v, k) => [v, valuesOf(b)[k]]))), [a, b].map((l) => [l, yearOf({ key: l.id, source: l.source })]).filter(([, y]) => y).map(([l, y]) => `${drawn(l.name)}: ${y}`).join(", ")].filter(Boolean).join(" · "))}</p>
      <div class="two-main"><div class="two-sq">
          <span class="two-y" aria-hidden="true">${esc(drawn(b.name))} →</span>
          <div class="two-grid" role="group" aria-label="${pick("Nine colours with their number of districts: press one to see only it", "नौ रंग और उनके ज़िलों की संख्या: केवल उसे देखने के लिए एक दबाएं")}">${[6, 7, 8, 3, 4, 5, 0, 1, 2].map(cell).join("")}</div>
          <span class="two-x" aria-hidden="true">${esc(drawn(a.name))} →</span></div>
        <div class="two-say" role="group" aria-label="${pick("The corners of the square", "वर्ग के कोने")}">${CORNERS.map((k) => `<button type="button" data-k="${k}"><i style="background-color:${NINE[k]};${swatch(k)}"></i><span>${esc(classText(a, b, k))}: <b>${districtsText(c.counts[k])}</b></span></button>`).join("")}</div></div>
      <div class="two-foot"><div class="two-only" aria-live="polite"></div>
        <button type="button" class="btn two-pat" data-pat aria-pressed="${patternsOn()}" title="${pick("Draw a pattern on each colour, to tell them apart without colour", "हर रंग पर एक पैटर्न बनाएं, ताकि रंग के बिना भी पहचान हो")}">${patternsOn() ? pick("Patterns: on", "पैटर्न: चालू") : pick("Patterns: off", "पैटर्न: बंद")}</button></div>
      <div class="two-more${more ? " on" : ""}">${limits(a, c.a, "→")}${limits(b, c.b, "↑")}
        <p>${pick("Each measure is cut into a low, a middle and a high third of the districts. Two things in one place need not have to do with each other.", "हर आंकड़ा ज़िलों की तीन तिहाइयों में बांटा गया है: कम, बीच का और ज़्यादा। एक ही जगह पर मिलने वाली दो बातों का आपस में संबंध होना ज़रूरी नहीं।")}${c.none ? ` ${pick(`Grey: no figure (${districtsText(c.none)}).`, `धूसर: आंकड़ा नहीं (${districtsText(c.none)})।`)}` : ""}</p></div></div>`;
    const root = el.firstElementChild;
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if ("close" in b.dataset) { close(); document.getElementById("map")?.focus({ preventScroll: true }); }
      else if ("swap" in b.dataset) again(want[1], want[0], "[data-swap]");
      else if ("info" in b.dataset) { more = !more; legend(el); el.querySelector("[data-info]").focus(); }
      else if ("pat" in b.dataset) { setPatterns(!patternsOn()); legend(el); el.querySelector("[data-pat]").focus(); app.requestDraw(); }
      else if (b.dataset.d) app.selectState(w.raw.counties[+b.dataset.d].state, { district: +b.dataset.d });
      else if (b.dataset.k) choose(+b.dataset.k === chosen ? null : +b.dataset.k);
    });
    root.addEventListener("change", (e) => {
      const side = e.target.dataset.side, [p, q] = want, v = e.target.value;
      if (side === "a") again(v, v === q ? p : q, '[data-side="a"]');
      if (side === "b") again(v === p ? q : p, v, '[data-side="b"]');
    });
    mark();
  }
  /** Another pair from the legend, which is drawn anew: the keyboard stays where it was. */
  const again = (a, b, at) => show(a, b).then(() => box?.querySelector(`.two ${at}`)?.focus({ preventScroll: true }));
  function choose(k) {
    chosen = k;
    app.setBand(k == null ? null : bandOf(k));
    mark();
  }
  function mark() {
    const root = box.querySelector(".two"), only = root.querySelector(".two-only");
    root.classList.toggle("one", chosen != null);
    for (const b of root.querySelectorAll("[data-k]")) b.setAttribute("aria-pressed", String(+b.dataset.k === chosen));
    if (chosen == null) { only.textContent = pick("Press a colour to see only its districts.", "केवल उसके ज़िले देखने के लिए एक रंग दबाएं।"); return; }
    const list = lens.classes.of.flatMap((k, d) => (k === chosen ? [[placeName(w.raw.counties[d].name), d, rows[d].state]] : [])).sort((p, q) => p[0].localeCompare(q[0]));
    only.innerHTML = `<b>${esc(lens.categories[chosen].name)}: ${districtsText(list.length)}</b>${list.length ? `<div class="two-names">${list.map(([name, d, st]) => `<button type="button" data-d="${d}">${esc(name)} <small>${esc(st)}</small></button>`).join("")}</div>` : ""}`;
  }

  // Under the pointer: the class is the lens's own line, and these are the two figures behind it.
  app.registerCellInfo({
    id: "two",
    tooltip: (cell) => {
      const d = lens ? w.raw.county[cell] : -1;
      return d >= 0 && w.raw.owner[cell] >= 0 ? lens.pair.map((l) => `${glyph(l, 13)} ${esc(drawn(l.name))}: <b>${esc(formatLensValue(l, valuesOf(l)[d]))}</b>${l.states ? ` <small>${pick("the whole state's", "पूरे राज्य का")}</small>` : ""}`).join("<br>") : "";
    },
  });
  app.hash.register("two", {
    get: () => want?.join(",") ?? null,
    set: (v) => {
      if (!v) return close();
      const [a, b] = String(v).split(",");
      if (usable(a) && usable(b) && a !== b) { if (!lens || want?.join() !== `${a},${b}`) return void show(a, b); } // show() is async: nothing to wait for here
      else { close(); app.ui.toast?.(pick("This link names two measures that this map cannot put together", "इस लिंक के दो आंकड़े यह नक्शा साथ नहीं दिखा सकता")); }
    },
  });
  return {
    async open(a = state.lens?.id, b) {
      opened();
      if (want) return;
      const one = usable(a) ? a : START[0];
      await show(one, usable(b) && b !== one ? b : START.find((id) => id !== one && usable(id)));
      box?.querySelector('.two [data-side="a"]')?.focus({ preventScroll: true });
    },
    close, get isOpen() { return Boolean(want); },
  };
}
