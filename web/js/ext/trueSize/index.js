// "True size": a state laid over another state or over a country, both at one scale, to drag and turn. #size=RJ-DEU
// app.explore.size.open("RJ-DEU"): Explore, the search box and the button in Compare open it. The outlines come from true_size.json.
import { canSend, saveFile } from "../../app/share.js";
import { esc } from "../../format.js";
import { lang, pick } from "../../i18n/index.js";
import { closeButton } from "../explore/touch.js";
import { drawPair, picture, TOP, UNDER } from "./draw.js";
import { alike, areaText, nameOf, noteOf, pairOf, readShapes, sentence } from "./model.js";

const MOVE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function setup(app, { opened }) {
  let el = null, shapes = null, a = null, b = null, at = null, scale = 1, asked = "", restore = null, behind = [], sized = null;
  const $ = (s) => el.querySelector(s), ref = () => (a ? `${a.id}-${b.id}` : asked);
  const notes = () => [a, b].map(noteOf).filter(Boolean);

  function draw() {
    const cv = $("canvas"), w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, devicePixelRatio || 1);
    if (!a || !w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = drawPair(ctx, [0, 0, w, h], a, b, at);
  }
  /** Moves the upper one by px, but never out of sight. */
  function move(dx, dy) {
    const cv = $("canvas"), keep = (v, room) => Math.max(-room, Math.min(room, v));
    at.dx = keep(at.dx + dx / scale, (cv.clientWidth / 2 - 16) / scale);
    at.dy = keep(at.dy + dy / scale, (cv.clientHeight / 2 - 24) / scale);
    draw();
  }
  function options(on) {
    const row = (s) => `<option value="${s.id}"${s === on ? " selected" : ""}>${esc(nameOf(s))}</option>`, all = [...shapes.values()];
    const sorted = (home) => all.filter((s) => s.home === home && s.id !== "IND").sort((x, y) => nameOf(x).localeCompare(nameOf(y), lang())).map(row).join("");
    return `${row(shapes.get("IND"))}<optgroup label="${pick("States and union territories", "राज्य और केंद्र शासित प्रदेश")}">${sorted(true)}</optgroup><optgroup label="${pick("Countries and territories", "देश और क्षेत्र")}">${sorted(false)}</optgroup>`;
  }
  function show(x, y) {
    [a, b] = [x, y];
    at = { dx: 0, dy: 0, turn: 0 };
    for (const [k, s] of [["a", a], ["b", b]]) {
      $(`[data-pick=${k}]`).innerHTML = options(s);
      $(`[data-km=${k}]`).textContent = areaText(s.km2);
    }
    $(".ts-says").textContent = sentence(a, b);
    $(".ts-note").textContent = notes().join(" ");
    const like = alike(shapes, a);
    $(".ts-like").innerHTML = like.length ? `<span>${esc(pick(`Closest in size to ${nameOf(a)}:`, `${nameOf(a)} के सबसे क़रीब क्षेत्रफल वाले:`))}</span>${like.map((s) => `<button type="button" class="chip" data-on="${s.id}" aria-pressed="${s === b}">${esc(nameOf(s))}</button>`).join("")}` : "";
    $("canvas").setAttribute("aria-label", pick(`${nameOf(a)} drawn over ${nameOf(b)}. The arrow keys move it.`, `${nameOf(b)} के ऊपर ${nameOf(a)}। तीर वाली कुंजियां इसे खिसकाती हैं।`));
    $("[type=range]").value = 0;
    draw();
    app.hash.update();
  }
  function choose(side, id) {
    const s = shapes.get(id), other = side === "a" ? b : a;
    if (s === other) return show(b, a); // the two change places
    side === "a" ? show(s, b) : show(a, s);
  }

  async function give(send) {
    const name = `bharatvarsh-size-${ref().toLowerCase()}.png`, text = sentence(a, b), url = location.href;
    try {
      const blob = await new Promise((r) => picture(a, b, at, notes()).toBlob(r, "image/png"));
      if (!blob) throw new Error("toBlob failed");
      if (send) await navigator.share({ files: [new File([blob], name, { type: "image/png" })], title: "Bharatvarsh", text, url });
      else { saveFile(blob, name); app.ui.toast?.(pick("Picture saved", "चित्र सेव हो गया")); }
    } catch (err) {
      if (err.name === "AbortError") return; // the reader closed the phone's share menu
      console.warn("true size", err);
      app.ui.toast?.(pick("This did not work in this browser.", "इस ब्राउज़र में यह नहीं हो सका।"));
    }
  }

  function build() {
    if (!document.getElementById("truesize-css")) {
      const l = document.createElement("link");
      l.id = "truesize-css"; l.rel = "stylesheet"; l.href = new URL("../../../css/truesize.css", import.meta.url).href;
      document.head.append(l);
    }
    el = document.createElement("div");
    el.id = "true-size";
    el.className = "ts";
    el.dataset.en = ""; // every text here is in both languages already
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", pick("True size", "असली आकार"));
    const side = (k, color, label) => `<label style="--c:${color}"><span>${label}</span><select data-pick="${k}"></select><small data-km="${k}"></small></label>`;
    el.innerHTML = `<div class="panel ts-box">
      <header><h2 tabindex="-1">${pick("True size", "असली आकार")}</h2>${closeButton(["Close", "बंद करें"], "")}</header>
      <div class="ts-pick">${side("a", TOP, pick("Lay", "यह"))}<button type="button" class="icon-btn" data-swap aria-label="${pick("Swap the two", "दोनों की अदला-बदली")}" title="${pick("Swap the two", "दोनों की अदला-बदली")}">⇄</button>${side("b", UNDER, pick("over", "इसके ऊपर"))}</div>
      <p class="ts-says" role="status">${pick("Loading the outlines…", "सीमाएं लोड हो रही हैं…")}</p>
      <div class="ts-view"><canvas tabindex="0" role="application"></canvas></div>
      <div class="ts-turn"><span>${pick("Drag it to move it.", "खिसकाने के लिए खींचें।")}</span><label>${pick("Turn", "घुमाएं")} <input type="range" min="-180" max="180" step="5" value="0"></label><button type="button" class="btn" data-back>${pick("Put back", "वापस रखें")}</button></div>
      <p class="ts-note"></p>
      <div class="ts-like"></div>
      <footer>${canSend() ? `<button type="button" class="btn" data-do="send">${pick("Send the picture", "चित्र भेजें")}</button>` : ""}<button type="button" class="btn" data-do="save">${pick("Save the picture", "चित्र सेव करें")}</button></footer></div>`;
    document.body.append(el);
    behind = [...document.body.children].filter((c) => c !== el && c.id !== "toast" && c.id !== "announce" && !c.inert);
    for (const c of behind) c.inert = true;
    el.addEventListener("click", (e) => {
      const t = e.target.closest("button"), d = t?.dataset;
      if (e.target === el || (d && "close" in d)) return close();
      if (!d || !a) return;
      if ("swap" in d) show(b, a);
      else if (d.on) { show(a, shapes.get(d.on)); el.querySelector(`[data-on="${d.on}"]`)?.focus(); }
      else if ("back" in d) { at = { dx: 0, dy: 0, turn: 0 }; $("[type=range]").value = 0; draw(); }
      else if (d.do) give(d.do === "send");
    });
    el.addEventListener("change", (e) => { if (e.target.dataset.pick && a) choose(e.target.dataset.pick, e.target.value); });
    $("[type=range]").addEventListener("input", (e) => { if (a) { at.turn = +e.target.value; draw(); } });
    el.addEventListener("keydown", (e) => {
      e.stopPropagation(); // the map's keys rest
      if (e.key === "Escape") return close();
      if (MOVE[e.key] && e.target.matches("canvas") && a) { e.preventDefault(); const k = e.shiftKey ? 40 : 10; move(MOVE[e.key][0] * k, MOVE[e.key][1] * k); }
    });
    const cv = $("canvas");
    let from = null;
    cv.addEventListener("pointerdown", (e) => { if (!a || from || e.button) return; from = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => { if (from?.id !== e.pointerId) return; move(e.clientX - from.x, e.clientY - from.y); from.x = e.clientX; from.y = e.clientY; });
    for (const type of ["pointerup", "pointercancel"]) cv.addEventListener(type, (e) => { if (from?.id === e.pointerId) from = null; });
    sized = new ResizeObserver(draw);
    sized.observe(cv);
  }

  /** want: "RJ-DEU", one place, or nothing: the state that is open. */
  async function open(want) {
    const state = app.w.raw.states[app.state.selectedState ?? -1]?.abbr;
    asked = typeof want === "string" && want ? want : a ? ref() : state || "";
    if (!want && state && a?.id !== state) asked = state;
    if (!el) {
      opened();
      restore = document.activeElement;
      build();
      $("h2").focus({ preventScroll: true });
    }
    const file = shapes || await app.loadData("true_size");
    if (!el) return;
    if (!file) return void ($(".ts-says").textContent = pick("The outlines could not be loaded. Try again.", "सीमाएं लोड नहीं हो सकीं। फिर कोशिश करें।"));
    shapes ??= readShapes(file);
    show(...pairOf(shapes, asked));
  }
  function close() {
    if (!el) return;
    sized.disconnect();
    el.remove();
    el = null;
    for (const c of behind) c.inert = false;
    behind = [];
    if (restore && document.contains(restore)) restore.focus({ preventScroll: true });
    app.hash.update();
  }
  app.hash.register("size", {
    get: () => (el ? ref() || null : null),
    set: (v) => { if (!v) close(); else if (app.extensions) open(v); else app.on("extensions", () => { open(v); }); },
  });
  return { open, close, get isOpen() { return Boolean(el); } };
}
