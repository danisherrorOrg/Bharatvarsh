// "Make a picture": the map in three shapes (wide, square, tall) or a poster of one district, shown before it is saved or sent.
// app.explore.picture.open("tall" | "poster" | …): Share, the compass menu and a district's card open it.
import { districtFact } from "../../app/didYouKnow.js";
import { canSend, composeImage, saveFile, siteLabel, SITE_URL } from "../../app/share.js";
import { esc } from "../../format.js";
import { pick, placeName } from "../../i18n/index.js";
import { peersOf } from "../../ui/facts.js";
import { icon } from "../../ui/icon.js";
import { drawPoster } from "./poster.js";
import { riversIn } from "../../ui/placesHere.js";
import { bestRanks, districtUrl, farmLines, posterFact, shapesOf } from "./posterModel.js";
import { composeShape, SHAPES } from "./shapes.js";

const NAMES = { wide: pick("Wide", "चौड़ी"), square: pick("Square", "चौकोर"), tall: pick("Tall", "लंबी"), poster: pick("My district", "मेरा ज़िला") };
const sizeOf = (s) => (SHAPES[s] || SHAPES.tall).join("×");
const plain = (name) => name.replace(/ \(no district data\)$/, "");
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function setup(app) {
  const { counties, states } = app.w.raw;
  let el = null, shape = "tall", state = "", district = null, canvas = null, turn = 0, restore = null, behind = [];

  /** The district whose card is open, or that of the open city. */
  function current() {
    const s = app.state, c = s.selectedCity, own = c ? counties.findIndex((d) => d.code === c.district) : -1, k = c ? (own >= 0 ? own : app.w.raw.county[c.cell]) : s.selectedDistrict;
    return counties[k ?? -1] ? k : null;
  }

  async function poster(k) {
    const [outlines, file, facts] = await Promise.all(["outlines", "counties", "place_facts"].map((f) => app.loadData(f)));
    if (!outlines || !file) throw new Error("the district's files did not load");
    const all = peersOf(file, null), d = all[k], c = counties[k], st = states.find((s) => s.code === c.state).name;
    const city = (app.data.cities || []).find((x) => x.id === d.city) || null;
    const fact = posterFact(d, { entries: await app.allPlaces(), facts: facts?.facts, city, state: st, name: c.name }) || districtFact(file, k);
    const waters = d.food / d.employed >= 0.5 ? await app.loadData("waters").catch(() => null) : null;
    const cells = app.w.raw.county.flatMap((j, i) => (j === k ? [i] : [])), rivers = riversIn(waters, app.w.grid, cells).map((r) => r.name);
    return drawPoster({ name: plain(c.name), state: st, shapes: shapesOf(app.w, outlines, k), farm: farmLines(d, rivers), ranks: bestRanks(d, all, file.fields), fact, counted: d.method != null,
      url: districtUrl(SITE_URL || siteLabel(), c) });
  }

  const say = (text) => { el.querySelector(".pc-say").textContent = text; };
  const ready = (on) => el.querySelectorAll("[data-do]").forEach((b) => { b.disabled = !on; });
  async function draw() {
    const mine = ++turn, view = el.querySelector(".pc-view");
    canvas = null;
    view.replaceChildren();
    ready(false);
    el.querySelectorAll("[data-shape]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.shape === shape)));
    el.querySelector(".pc-where").hidden = shape !== "poster";
    if (shape === "poster" && district == null) return say(pick("Choose a state and a district.", "राज्य और ज़िला चुनें।"));
    say(pick("Drawing…", "चित्र बन रहा है…"));
    await new Promise((r) => setTimeout(r, 30)); // let the words paint
    let got = null;
    try {
      if (mine === turn && el) got = shape === "poster" ? await poster(district) : app.explore?.grow.picture(shape) || (shape === "wide" ? composeImage(app.shareInfo()) : composeShape(app.shareInfo(), shape));
    } catch (err) { console.warn("picture", err); }
    if (mine !== turn || !el) return;
    if (!got) return say(pick("The picture could not be made. Try again.", "चित्र नहीं बन सका। फिर कोशिश करें।"));
    canvas = got;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", shape === "poster" ? pick(`Poster of ${plain(counties[district].name)} district`, `${placeName(plain(counties[district].name))} ज़िले का पोस्टर`) : pick("Preview of the picture", "चित्र की झलक"));
    view.append(canvas);
    say("");
    ready(true);
    const name = shape === "poster" && placeName(plain(counties[district].name)), link = shape === "poster" ? districtUrl(SITE_URL || siteLabel(), counties[district]) : location.href;
    el.querySelector(".pc-wa").href = `https://wa.me/?text=${encodeURIComponent(`${name ? pick(`${name} district on Bharatvarsh`, `भारतवर्ष पर ${name} ज़िला`) : "Bharatvarsh"}: ${link}`)}`;
  }

  async function give(send) {
    const mine = canvas, name = shape === "poster" ? `bharatvarsh-${slug(plain(counties[district].name))}-poster.png` : app.share.fileName().replace(/\.png$/, shape === "wide" ? ".png" : `-${shape}.png`);
    const url = shape === "poster" ? districtUrl(SITE_URL || siteLabel(), counties[district]) : location.href;
    const text = shape === "poster" ? placeName(plain(counties[district].name)) : app.share.shareText();
    try {
      const blob = await new Promise((r) => mine.toBlob(r, "image/png"));
      if (!blob) throw new Error("toBlob failed");
      if (send) await navigator.share({ files: [new File([blob], name, { type: "image/png" })], title: "Bharatvarsh", text, url });
      else { saveFile(blob, name); if (el) say(pick(`Saved ${name}`, `${name} सेव हो गया`)); }
    } catch (err) {
      if (err.name === "AbortError" || !el) return; // the reader closed the phone's share menu
      console.warn("picture", err);
      say(pick("This did not work in this browser.", "इस ब्राउज़र में यह नहीं हो सका।"));
    }
  }

  const sorted = (list) => list.sort((a, b) => a[1].localeCompare(b[1]));
  const options = (first, list, on) => `<option value="">${first}</option>${list.map(([v, n]) => `<option value="${v}"${v === on ? " selected" : ""}>${esc(n)}</option>`).join("")}`;
  function fillWhere() {
    el.querySelector("[data-state]").innerHTML = options(pick("State…", "राज्य…"), sorted(states.map((s) => [s.code, placeName(s.name)])), state);
    const of = el.querySelector("[data-district]");
    of.innerHTML = options(pick("District…", "ज़िला…"), sorted(counties.flatMap((c, k) => (c.state === state ? [[k, placeName(plain(c.name))]] : []))), district);
    of.disabled = !state;
  }

  function open(want = "tall") {
    close();
    shape = NAMES[want] ? want : "tall";
    district = current() ?? district; // else the one of the last time
    state = district != null ? counties[district].state : states[app.state.selectedState ?? -1]?.code || state;
    if (!document.getElementById("picture-css")) {
      const l = document.createElement("link");
      l.id = "picture-css"; l.rel = "stylesheet"; l.href = new URL("../../../css/picture.css", import.meta.url).href;
      document.head.append(l);
    }
    restore = document.activeElement;
    el = document.createElement("div");
    el.id = "picture";
    el.className = "pc";
    el.dataset.en = ""; // every text here is in both languages already
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", pick("Make a picture", "चित्र बनाएं"));
    el.innerHTML = `<div class="panel pc-box">
      <header><h2 tabindex="-1">${pick("Make a picture", "चित्र बनाएं")}</h2><button type="button" class="icon-btn" data-close aria-label="${pick("Close", "बंद करें")}">${icon("close", "✕", { size: 13 })}</button></header>
      <div class="pc-shapes" role="group" aria-label="${pick("Shape", "आकार")}">${Object.entries(NAMES).map(([id, n]) => `<button type="button" data-shape="${id}"><i class="pc-${id}" aria-hidden="true"></i><b>${n}</b><small>${id === "poster" ? pick("poster", "पोस्टर") : sizeOf(id)}</small></button>`).join("")}</div>
      <div class="pc-where" hidden><select data-state aria-label="${pick("State", "राज्य")}"></select><select data-district aria-label="${pick("District", "ज़िला")}"></select></div>
      <div class="pc-view"></div>
      <p class="pc-say" role="status"></p>
      <footer>${canSend() ? `<button type="button" class="btn" data-do="send">${pick("Send", "भेजें")}</button>` : ""}<button type="button" class="btn" data-do="save">${pick("Save the picture", "चित्र सेव करें")}</button><a class="btn pc-wa" target="_blank" rel="noopener">${pick("Link on WhatsApp", "WhatsApp पर लिंक")}</a></footer></div>`;
    document.body.append(el);
    behind = [...document.body.children].filter((c) => c !== el && c.id !== "toast" && c.id !== "announce" && !c.inert);
    for (const c of behind) c.inert = true;
    fillWhere();
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (e.target === el || b?.matches("[data-close]")) return close();
      if (b?.dataset.shape) { shape = b.dataset.shape; draw(); } else if (b?.dataset.do && canvas) give(b.dataset.do === "send");
    });
    el.querySelector("[data-state]").onchange = (e) => { state = e.target.value; district = null; fillWhere(); draw(); };
    el.querySelector("[data-district]").onchange = (e) => { district = e.target.value === "" ? null : +e.target.value; draw(); };
    el.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") close(); }); // the map's keys rest
    el.querySelector("h2").focus({ preventScroll: true });
    draw();
  }

  function close() {
    if (!el) return;
    turn++;
    el.remove();
    el = canvas = null;
    for (const c of behind) c.inert = false;
    behind = [];
    if (restore && document.contains(restore)) restore.focus({ preventScroll: true });
  }
  const part = { open, close, get isOpen() { return Boolean(el); } };
  app.on("extensions", () => app.explore.addLoose(part)); // Back closes it
  return part;
}
