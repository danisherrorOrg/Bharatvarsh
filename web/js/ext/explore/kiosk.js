// "Leave it running": for the screen of a classroom or an exhibition (issue 43). The map goes by itself from a lens to a district that
// stands out to a city with a fact, each with a large caption. Who touches the map has it to themselves; it goes on a minute after the
// last touch. The screen is kept awake where the browser can.   #running=1
// #running=class9: only the lenses that go with the school books of a class (../study/classes.js).
import { standouts } from "../../app/standout.js";
import { esc } from "../../format.js";
import { drawn, lang, pick, placeName } from "../../i18n/index.js";
import { endsOf, indiaOf, lensRows, nameOfLens } from "../../app/lensTable.js";
import { formatLensValue } from "../../ui/lenses.js";
import { peersOf } from "../../ui/facts.js";
import { classOf, lensesOf } from "../study/classes.js";

const LENSES = ["rainfall", "literacy", "density", "forest", "sex_ratio", "hottest", "urban", "crop_rice", "household_size", "near_station", "irrigated", "life_expectancy"];
export const STAY = 14000, IDLE = 60000; // how long a scene stays, and how long the map waits for a visitor who stopped

export function setup(app, { opened }) {
  const { raw } = app.w;
  const el = document.createElement("section");
  el.className = "panel ki-panel";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("The map runs by itself", "नक्शा अपने-आप चल रहा है"));
  const btn = (id, en, hi) => `<button type="button" class="btn" data-do="${id}">${pick(en, hi)}</button>`;
  el.innerHTML = `<div class="ki-say" data-en lang="${lang()}"></div><div class="ki-bar"><div class="ki-time" aria-hidden="true"><i></i></div><span class="ki-note" role="status"></span>
    ${btn("pause", "Pause", "रोकें")}${btn("next", "Next", "अगला")}${document.fullscreenEnabled ? btn("full", "Full screen", "पूरी स्क्रीन") : ""}${btn("stop", "Stop", "बंद करें")}</div>`;
  document.body.append(el);
  const say = el.querySelector(".ki-say"), note = el.querySelector(".ki-note"), bar = el.querySelector(".ki-time i"), pauseBtn = el.querySelector("[data-do=pause]");
  let isOpen = false, paused = false, timer = null, turn = 0, n = 0, lit = null, awake = null, before = null, districts = null, grade = null;
  const seen = new Set(), told = new Set();

  const light = (h) => { if (app.state.highlight === lit || h) app.setHighlight(h); lit = h; };
  const caption = (over, title, lines) => { say.innerHTML = `<div><small>${esc(over)}</small><b>${esc(title)}</b></div><div>${lines.filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join("")}</div>`; };
  const words = (lens) => (v) => `${formatLensValue(["int", "float"].includes(lens.format) ? { ...lens, unit: null } : lens, v)}`;

  // The whole country, and any box of the map (km) above the caption: by the height the caption has once it is written.
  let land = null;
  function india() {
    if (land) return land;
    const on = raw.owner.flatMap((o, i) => (o >= 0 ? [i] : [])), g = app.w.grid, ends = (of) => on.reduce(([a, b], i) => [Math.min(a, of(i)), Math.max(b, of(i))], [Infinity, -Infinity]);
    const [x0, x1] = ends((i) => g.cx(i)), [y0, y1] = ends((i) => g.cy(i));
    return (land = [x0, y0, x1, y1]);
  }
  const look = ([x0, y0, x1, y1], opts) => requestAnimationFrame(() => { if (isOpen && !paused) app.fitBounds(x0, y0, x1, y1, { padTop: 16, padLeft: 12, padRight: 12, padBottom: innerHeight - el.getBoundingClientRect().top + 8, ms: 1500, ...opts }); });

  function lensScene(i) {
    const list = (grade ? lensesOf(grade) : LENSES).map((id) => app.lensById.get(id)).filter((l) => l && l.format !== "category"), lens = list[i % list.length];
    light(null);
    app.setLens(lens, { remember: false });
    look(india(), { maxScale: 4 });
    const rows = lensRows(lens, { districts, fields: app.data.counties.fields, cells: (k) => app.districtCells(k), states: raw.states });
    const people = Object.fromEntries((app.data.states || []).map((s) => [s.abbr, s.population_2026 ?? s.population]));
    const own = indiaOf(lens, rows, { nation: app.data.nation.nation, districts, people, owner: raw.owner }), v = words(lens), ends = endsOf(lens, rows, v, 1);
    const one = (e) => (e.more ? null : `${placeName(e.rows[0].name)}, ${v(e.rows[0].value)}`);
    caption(`${grade ? `${pick(`Class ${grade.n}`, `कक्षा ${grade.n}`)} · ` : ""}${pick("The map coloured by", "नक्शे का रंग")}`, nameOfLens(lens), [lens.unit && drawn(lens.unit), own && `${pick("India", "भारत")}: ${own.own ? "" : "≈ "}${v(own.value)}`,
      ends && one(ends.high) && `${pick("Highest", "सबसे ऊपर")}: ${one(ends.high)}`, ends && one(ends.low) && `${pick("Lowest", "सबसे नीचे")}: ${one(ends.low)}`]);
  }
  function districtScene() {
    const m = standouts(app), k = m.surprise(seen), best = m.best(k), d = raw.counties[k], cells = app.districtCells(k);
    seen.add(k);
    app.setLens(null);
    light({ cells, color: "#ffe9a8", label: placeName(d.name), dimOthers: true });
    const xs = cells.map((c) => app.w.grid.cx(c)), ys = cells.map((c) => app.w.grid.cy(c)), pad = 110;
    look([Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad], { maxScale: 5 });
    caption(pick("A district that stands out", "एक ख़ास ज़िला"), `${placeName(d.name)}, ${placeName(raw.states.find((s) => s.code === d.state).name)}`, [best && `${best.text}${best.year ? ` (${best.year})` : ""}`]);
  }
  function cityScene() {
    const facts = app.data.place_facts?.facts || {}, left = app.data.cities.filter((c) => facts[`cities:${c.id}`] && !told.has(c.id));
    if (!left.length) return told.clear(), districtScene();
    const c = left[Math.floor(Math.random() * left.length)], f = facts[`cities:${c.id}`], list = pick(f.en, f.hi);
    told.add(c.id);
    app.setLens(null);
    light(c.cell == null ? null : { cells: [c.cell], color: "#ffe9a8", label: placeName(c.name) });
    look([c.x - 130, c.y - 130, c.x + 130, c.y + 130], { maxScale: 4 });
    caption(pick("Did you know?", "क्या आप जानते हैं?"), placeName(c.name), list.slice(0, 2));
  }

  function run() {
    clearTimeout(timer);
    bar.style.animation = "none";
    if (!isOpen || paused) return;
    void bar.offsetWidth; // start the bar anew
    bar.style.animation = `ki-run ${STAY}ms linear`;
    timer = setTimeout(next, STAY);
  }
  function next() {
    if (!isOpen) return;
    app.clearSelection();
    const k = n++;
    try { grade ? lensScene(k) : [() => lensScene(Math.floor(k / 3)), districtScene, cityScene][k % 3](); } catch (err) { console.warn("kiosk", err); }
    run();
  }
  /** Stop for a visitor (idle: it goes on by itself) or for good, until Go on is pressed. */
  function pause(idle) {
    paused = true;
    run();
    document.body.classList.add("ki-paused");
    pauseBtn.textContent = pick("Go on", "आगे चलाएं");
    note.textContent = idle ? pick("Look around. It goes on by itself a minute after the last touch.", "आराम से देखें। आख़िरी बार छूने के एक मिनट बाद यह अपने-आप चल पड़ेगा।") : pick("Paused", "रुका हुआ");
    if (idle) timer = setTimeout(resume, IDLE);
  }
  function resume() {
    paused = false;
    document.body.classList.remove("ki-paused");
    pauseBtn.textContent = pick("Pause", "रोकें");
    note.textContent = "";
    next();
  }
  let forGood = false;
  const touched = (e) => { if (isOpen && !el.contains(e.target) && !(paused && forGood)) pause(true); };
  const keyed = (e) => { if (isOpen && !el.contains(e.target) && e.key !== "Escape" && !(paused && forGood)) pause(true); };
  for (const type of ["pointerdown", "wheel"]) document.addEventListener(type, touched, { capture: true, passive: true });
  document.addEventListener("keydown", keyed, true);

  async function stayAwake() {
    try { awake = isOpen && document.visibilityState === "visible" ? await navigator.wakeLock?.request("screen") : null; } catch { awake = null; /* not allowed, or the battery is low */ }
  }
  document.addEventListener("visibilitychange", () => { if (isOpen && document.visibilityState === "visible") stayAwake(); });

  el.addEventListener("click", (e) => {
    const what = e.target.closest("[data-do]")?.dataset.do;
    if (what === "stop") close();
    else if (what === "next") { forGood = false; resume(); }
    else if (what === "pause") { forGood = !paused; paused ? resume() : pause(false); }
    else if (what === "full") (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  });

  /** open() runs through everything, open("class9") through the lenses of a class. */
  async function open(want) {
    const of = /^class/.test(want) ? classOf(want) : null;
    if (isOpen && of === grade) return;
    if (isOpen) close();
    grade = of;
    opened();
    const mine = ++turn;
    isOpen = true;
    before = { lens: app.state.lens };
    paused = forGood = false;
    n = 0;
    pauseBtn.textContent = pick("Pause", "रोकें");
    note.textContent = "";
    el.hidden = false;
    document.body.classList.remove("ki-paused");
    document.body.classList.add("ki-on");
    caption("", pick("The map is getting ready…", "नक्शा तैयार हो रहा है…"), []);
    app.hash.update();
    pauseBtn.focus({ preventScroll: true });
    await Promise.all([app.loadCounties(), app.loadData("place_facts")]);
    if (mine !== turn || !isOpen) return;
    if (!app.data.counties) return close(); // the page has said that the file did not load
    districts ??= peersOf(app.data.counties, null);
    stayAwake();
    next();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    turn++;
    clearTimeout(timer);
    const had = el.contains(document.activeElement);
    el.hidden = true;
    document.body.classList.remove("ki-on", "ki-paused");
    light(null);
    app.setLens(before.lens, { remember: false });
    awake?.release?.().catch(() => {});
    awake = null;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (had) document.getElementById("btn-explore")?.focus();
    app.hash.update();
  }
  app.hash.register("running", { get: () => (isOpen ? (grade ? `class${grade.n}` : "1") : null), set: (v) => { v ? open(v) : close(); } });
  return { open, close, next, get isOpen() { return isOpen; } };
}
