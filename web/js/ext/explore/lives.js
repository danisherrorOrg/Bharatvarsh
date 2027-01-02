// What a great life (livesData.js) has beyond a guided story: its dates on the card, a slider through its years, the page each stop comes from, and
// a traveller on the map who goes from stop to stop: on foot over land, by boat to what lies beyond the map. stories.js plays it.
import { esc } from "../../format.js";
import { lang, pick } from "../../i18n/index.js";
import { drawBoat } from "./boat.js";
import { ERAS, LIVES, ageOn, sources, spanText, stopAt, toStory, wayAt, yearText } from "./livesData.js";

const say = (pair) => pair[lang() === "hi" ? 1 : 0];
const WALK = 1900; // ms from one stop to the next: a little longer than the flight of the map (showStep.js)

/** A walker with a staff and a bundle, feet at (0, 0), about 30 px high. left: heads left; t: ms while walking, else null. */
function drawWalker(ctx, { left, t }) {
  const s = t == null ? 0.35 : Math.sin(t / 120), bob = t == null ? 0 : Math.abs(s) * -1.2;
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath(); ctx.ellipse(0, 1, 11, 3.2, 0, 0, Math.PI * 2); ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.fill();
  if (left) ctx.scale(-1, 1);
  ctx.translate(0, bob);
  const body = () => { ctx.beginPath(); ctx.moveTo(-3.5, -21); ctx.quadraticCurveTo(-7.5, -12, -7, -5.5); ctx.lineTo(6.5, -5.5); ctx.quadraticCurveTo(6.5, -14, 3.5, -21); ctx.closePath(); };
  const line = (w, c, ...pts) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
  for (const [w, c] of [[5, "#2a1605"], [2.6, "#8a4b22"]]) { line(w, c, [-1, -6], [-1 + s * 4.5, 0]); line(w, c, [1, -6], [1 - s * 4.5, 0]); }
  for (const [w, c] of [[4, "#2a1605"], [1.8, "#c98b45"]]) line(w, c, [10, -25], [11 - s * 1.5, 0]); // the staff
  body(); ctx.lineWidth = 3; ctx.strokeStyle = "#2a1605"; ctx.stroke(); ctx.fillStyle = "#fff4d8"; ctx.fill();
  line(2, "#e8743b", [-3, -20.5], [5.5, -7]); // a shawl over the shoulder
  for (const [w, c] of [[4.4, "#2a1605"], [2.2, "#8a4b22"]]) line(w, c, [2.5, -17], [10.3, -15]);
  for (const [r, c] of [[5.6, "#2a1605"], [4.2, "#8a4b22"]]) { ctx.beginPath(); ctx.arc(0, -25.5, r, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); }
  ctx.beginPath(); ctx.arc(-7.5, -17, 4.2, 0, Math.PI * 2); ctx.fillStyle = "#d9b25a"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#2a1605"; ctx.stroke(); // the bundle
  ctx.restore();
}

function installTraveller(app) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let steps = null, pos = null, from = null, to = null, began = 0, left = false, far = false, raf = 0; // far: this leg begins or ends beyond the map
  const ease = (f) => (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);
  function tick(now) {
    raf = 0;
    if (!steps || !to) return;
    const f = Math.min(1, (now - began) / WALK), e = ease(f);
    pos = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
    if (f >= 1) to = null; else raf = requestAnimationFrame(tick);
    app.requestDraw();
  }
  const face = (a, b) => { if (Math.abs(b[0] - a[0]) > 1) left = b[0] < a[0]; };
  app.registerOverlay({
    id: "life-traveller", z: 106, space: "screen", // over the numbers of the stops (105)
    draw(ctx, cam) {
      if (!pos) return;
      const [x, y] = cam.toScreen(...pos);
      ctx.translate(x, y + 42); // below the line, so that the name over a stop and the number on it stay clear
      const t = to ? performance.now() : null;
      // By boat on the way to what lies beyond the map, on foot as soon as there is Indian soil below.
      const c = app.w.grid.cellAt(...pos), boat = far && !(c >= 0 && app.w.raw.owner[c] >= 0);
      if (boat) drawBoat(ctx, { left, t, moving: !!to }); else drawWalker(ctx, { left, t });
    },
  });
  return {
    /** To stop k: on the way there when the life is already open, at once when it opens or where motion is not wanted. */
    go(story, k) {
      const goal = story.steps[k].stop, here = steps === story.steps && pos;
      cancelAnimationFrame(raf); raf = 0;
      steps = story.steps; to = null;
      far = !!(story.steps[k].away || (here && story.steps[this.k]?.away));
      this.k = k;
      if (!here || still.matches || Math.hypot(goal[0] - pos[0], goal[1] - pos[1]) < 1) { pos = goal; app.requestDraw(); return; }
      face(pos, goal);
      from = pos; to = goal; began = performance.now();
      raf = requestAnimationFrame(tick);
    },
    /** While the slider is held: between the stops, where the year is. */
    put(story, year) {
      const { k, f } = wayAt(story.steps, year), a = story.steps[k], b = story.steps[k + 1] || a;
      cancelAnimationFrame(raf); raf = 0; to = null; steps = story.steps;
      pos = [a.stop[0] + (b.stop[0] - a.stop[0]) * f, a.stop[1] + (b.stop[1] - a.stop[1]) * f];
      face(a.stop, b.stop);
      far = !!(a.away || (f > 0 && b.away));
      this.k = k;
      app.requestDraw();
      return k;
    },
    clear() { cancelAnimationFrame(raf); raf = 0; steps = pos = to = null; app.requestDraw(); },
    k: 0,
  };
}

export function createLives(app) {
  if (!document.getElementById("lives-css")) document.head.append(Object.assign(document.createElement("link"), { id: "lives-css", rel: "stylesheet", href: new URL("../../../css/lives.css", import.meta.url).href }));
  const stories = LIVES.map((l) => toStory(l, app.w.raw.projection)), walker = installTraveller(app);
  /** "1893 · 23 or 24 years old"; no age where the year of birth is an estimate. */
  const yearLine = (life, year) => {
    const first = life.stops[0], here = life.stops.filter((x) => x.year === year), t = say(yearText(year));
    if (first.unsure || life.ageless || year <= life.from + 1) return t;
    const ages = new Set(here.map((x) => ageOn(first.when?.[0], x.when?.[0]))), age = ages.size === 1 ? [...ages][0] : null; // the day of the stop is known: the exact age
    return `${t}${age != null ? pick(` · ${age} years old`, ` · उम्र ${age} साल`) : pick(` · ${year - life.from - 1} or ${year - life.from} years old`, ` · उम्र ${year - life.from - 1} या ${year - life.from} साल`)}`;
  };
  const api = {
    stories, walker,
    eras: ERAS.map((e) => ({ t: e.t, stories: e.lives.map((l) => stories[LIVES.indexOf(l)]) })),
    find: (id) => stories.find((s) => s.id === id) || null,
    span: (story) => say(spanText(story.life)),
    /** What stands over the text of a step. */
    when: (s) => `<p class="lf-when"><b>${esc(say(s.when))}</b></p>`,
    /** What stands under it: what the map cannot show, and the source. */
    foot: (s) => `${s.away ? `<p class="lf-src">${pick("Beyond this map: the mark at its edge shows that the way leads there.", "इस नक्शे के बाहर: किनारे का निशान बताता है कि रास्ता वहां जाता है।")}</p>` : s.near ? `<p class="lf-src">${pick("The mark on the map may be some kilometres off.", "नक्शे का निशान कुछ किलोमीटर इधर-उधर हो सकता है।")}</p>` : ""}${api.links(s.src)}`,
    links: (src) => `<p class="lf-src">${pick("Source:", "स्रोत:")} ${sources(src).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>`).join("; ")}</p>`,
    slider(story, k) {
      const { life, steps } = story, span = life.to - life.from, at = (y) => (((y - life.from) / span) * 100).toFixed(2), y = steps[k].year;
      return `<div class="sl-way lf-way"><input type="range" data-year min="${life.from}" max="${life.to}" step="1" value="${y}" style="--at:${at(y)}%" aria-label="${pick("Year", "साल")}" aria-valuetext="${esc(yearLine(life, y))}"><span class="sl-marks" aria-hidden="true">${steps.map((s, i) => `<i class="${i <= k ? "past" : ""}" style="left:${at(s.year)}%"></i>`).join("")}</span></div>
        <div class="sl-km lf-year muted">${esc(yearLine(life, y))}</div>`;
    },
    /** The slider is moved: the traveller and the line follow; the card waits until it is let go (stopFor). */
    slide(story, input) {
      const { life } = story, y = +input.value, k = walker.put(story, y), text = yearLine(life, y);
      input.style.setProperty("--at", `${((y - life.from) / (life.to - life.from)) * 100}%`);
      input.setAttribute("aria-valuetext", text);
      const box = input.closest(".guide");
      box.querySelector(".lf-year").textContent = `${text} · ${say(story.steps[k].t)}`;
      box.querySelectorAll(".lf-way i").forEach((m, i) => m.classList.toggle("past", i <= k));
    },
    stopFor: (story, year, k) => stopAt(story.steps, year, k),
  };
  return api;
}
