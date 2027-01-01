// "Sail down a river": the river glows, a boat goes down it, and at every city on its banks the boat stops, the city lights up and the card tells
// about it. It starts from a river's own card ("Sail this river") or from the list in Explore. The course and the stops: ext/waters/course.js.
// The boat waits when the map is touched, so that one can look around; "Play" goes on. With reduced motion it does not set out by itself, and
// Next and Back put it at the next city without the way between. Address: #sail=Ganga.
// It also carries the journeys of ../raindrop (take(tale)): {course, stops, kind, start() and end() → html, stop(s) → html for a stop of its own
// (s.html) or null, name(s), wet: km at which the drop meets a river and the boat takes over, draw(ctx, t) the drop, button: [text, run()]
// at the end}. Its address is the raindrop's own.
import { esc, int, popShort } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { drawn, lang, pick, placeName, placeOf } from "../../i18n/index.js";
import { chooseStops, courseOf, pointAt, stretch } from "../waters/course.js";
import { drawGlow } from "../waters/glow.js";
import { drawBoat, drawCityGlow, drawPlate, drawStop } from "./boat.js";
import { closeButton, onWipe } from "./touch.js";
import { keepMap } from "./showStep.js";

/** The rivers of the list, the best known first; every other river sails from its own card. */
export const RIVERS = ["Ganga", "Yamuna", "Brahmaputra", "Narmada", "Godavari", "Krishna", "Kaveri", "Mahanadi", "Tapi", "Chambal", "Gomti", "Jhelum", "Indus", "Damodar"];
/** km per second on the water: a long river does not take for ever, a short one is not over at once. */
export const speedOf = (length) => length / Math.max(16, Math.min(80, length / 28));
/** How long the boat lies at a city, ms: time to read its card. */
export const stayFor = (text) => Math.min(9000, 3200 + text.length * 38);
// The Ganga's own line goes on into Bangladesh; the boat keeps to India. https://en.wikipedia.org/wiki/Hooghly_River
const BY_ARM = { Ganga: ["Near Farakka the boat leaves the main river, which goes on into Bangladesh, and takes its arm through Kolkata: the Bhagirathi, later called the Hooghly.",
  "फ़रक्का के पास नाव मुख्य नदी को छोड़ती है, जो बांग्लादेश चली जाती है, और कोलकाता वाली धारा पकड़ती है: भागीरथी, जो आगे हुगली कहलाती है।"] };

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel guide sail";
  el.hidden = true;
  el.dataset.en = ""; // in both languages already
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("A boat down the river", "नदी में नाव की यात्रा"));
  document.body.appendChild(el);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const shut = closeButton(["Leave the boat", "नाव से उतरें"]);
  const btn = (attrs, text, cls = "btn") => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
  let isOpen = false, before = null, token = 0, wanted = null; // wanted: the river of the address while its files load
  let trip = null; // {river (or tale), course, stops, km, at: the stop it lies at or left last (-1), docked, wait (ms left there), to: km it hurries to or null, playing, fast, left, ended}
  let raf = 0, last = 0, free = null, facts = {};

  // --- which rivers ------------------------------------------------------------------------------------------------
  const inIndia = (x, y) => { const c = app.w.grid.cellAt(x, y); return c >= 0 && app.w.raw.owner[c] >= 0; };
  const courses = new Map();
  const key = (r) => (r.full ? `river:${r.name}` : r.id);
  function courseFor(r) {
    if (!r?.name) return null;
    if (!courses.has(key(r))) courses.set(key(r), courseOf(r, inIndia));
    return courses.get(key(r));
  }
  /** The button on a river's card, or null for a river too short, or outside India. */
  const action = (r) => (courseFor(r) ? { label: pick("Sail this river", "इस नदी में नाव चलाएं"), icon: "boat", main: true, run: () => open(key(r)) } : null);

  // --- the panel ---------------------------------------------------------------------------------------------------
  function fill(html, focus) {
    el.innerHTML = shut + html;
    el.scrollTop = 0;
    if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
    app.hash.update();
  }
  async function list() {
    const me = ++token;
    halt();
    trip = null; wanted = null;
    el.classList.add("tall");
    fill(`<h2>${pick("Sail down a river", "नाव से नदी की यात्रा")}</h2><p class="muted">${pick("Loading the rivers…", "नदियां लोड हो रही हैं…")}</p>`);
    await app.ensure("waters");
    if (me !== token || !isOpen) return;
    const rows = RIVERS.map((n) => app.waters?.riverById(`river:${n}`)).filter((r) => courseFor(r));
    fill(`<h2>${pick("Sail down a river", "नाव से नदी की यात्रा")}</h2><p>${pick("Pick one here, or press any river on the map and then “Sail this river”.", "यहां से एक चुनें, या नक्शे पर किसी नदी को दबाकर “इस नदी में नाव चलाएं” दबाएं।")}</p>
      ${rows.map((r) => `<button type="button" class="wl-step" data-river="${esc(key(r))}"><span class="wl-ic">${icon("boat", "⛵", { size: 18 })}</span><span class="gd-row"><b>${esc(placeName(r.name))}</b><small>${esc(r.facts ? `${say(r.facts.source)} → ${say(r.facts.ends)}` : `${int(courseFor(r).length)} ${pick("km", "किमी")}`)}</small></span></button>`).join("")}`, "[data-river]");
    app.requestDraw();
  }
  const say = (pair) => pair[lang() === "hi" ? 1 : 0];
  const nameOf = (s) => s.label || (s.town ? placeOf(s.city.id, s.city.name) : placeName(s.city.name));
  const factOf = (s) => { const f = facts[`${s.town ? "towns" : "cities"}:${s.city.id}`]; return f ? pick(f.en, f.hi)[0] : ""; };

  function head() {
    const { river, course, stops, tale } = trip;
    const marks = stops.map((s, i) => `<i data-mark="${i}" style="left:${((s.at / course.length) * 100).toFixed(2)}%"></i>`).join("");
    return `<div class="gd-kind">${tale ? esc(tale.kind) : pick(`Down the ${esc(river.name)}`, `${esc(placeName(river.name))} की धारा के साथ`)}</div><div class="sl-body" aria-live="polite"></div>
      <div class="sl-way"><input type="range" min="0" max="${Math.floor(course.length)}" step="1" value="0" aria-label="${pick("Where the boat is, km from the start", "नाव कहां है, शुरू से किमी")}"><span class="sl-marks" aria-hidden="true">${marks}</span></div>
      <div class="sl-km muted"></div>
      <div class="sc-row gd-nav">${btn('data-go="-1"', pick("Back", "पीछे"))}${btn("data-play", "", "btn st-main")}${btn('data-go="1"', pick("Next stop", "अगला पड़ाव"))}${btn("data-fast", "2×")}</div>`;
  }
  function body(html) { const b = el.querySelector(".sl-body"); if (b) b.innerHTML = html; el.scrollTop = 0; free = null; }
  function bodyStart() {
    if (trip.tale) return body(trip.tale.start());
    const { river, course, stops } = trip, n = stops.length, f = river.facts;
    const way = pick(`About ${int(course.length)} km on this map${n ? `, with ${n} ${n === 1 ? "stop" : "stops"} on the way` : ""}.`, `इस नक्शे पर लगभग ${int(course.length)} किमी${n ? `, रास्ते में ${n} पड़ाव` : ""}।`);
    const none = n ? "" : ` ${pick("It passes no city or bigger town.", "रास्ते में कोई शहर या बड़ा क़स्बा नहीं है।")}`;
    body(`<h2>${esc(placeName(river.name))}</h2><p>${way}${none}</p>${f ? `<p><span class="muted">${pick("Starts:", "उद्गम:")}</span> ${esc(say(f.source))}<br><span class="muted">${pick("Ends:", "अंत:")}</span> ${esc(say(f.ends))}</p>` : ""}${BY_ARM[river.name] && river.arm ? `<p class="muted">${say(BY_ARM[river.name])}</p>` : ""}`);
  }
  function bodyStop(i) {
    const s = trip.stops[i], own = trip.tale?.stop(s);
    if (own) { body(own); return el.querySelector(".sl-body").textContent; }
    const c = s.city, fact = factOf(s), abbr = s.town ? c.state : c.states?.[0], state = app.w.raw.states.find((x) => x.abbr === abbr)?.name;
    const far = s.off >= 3 ? pick(`about ${int(s.off)} km from the water`, `नदी से लगभग ${int(s.off)} किमी`) : "";
    const people = c.population ? pick(`${popShort(c.population)} people`, `${popShort(c.population)} लोग`) : "";
    const line = [state && placeName(state), people, far].filter(Boolean).map(esc).join(" · ");
    body(`<h2>${esc(nameOf(s))}</h2><p class="sl-line">${line}</p>${fact ? `<p>${esc(fact)}</p>` : ""}${s.also.length ? `<p class="muted">${pick("Close by:", "पास में:")} ${s.also.map((x) => esc(placeName(x.name))).join(", ")}</p>` : ""}
      ${s.town ? "" : `<div class="sc-row gd-extra">${btn("data-map", `${icon("map", "▦", { size: 14 })}${pick("See its drawn map", "चित्रों वाला नक्शा")}`)}</div>`}`);
    return `${line} ${fact}`;
  }
  function bodyEnd() {
    if (trip.tale) return body(`${trip.tale.end()}<div class="sc-row gd-extra">${btn("data-own", trip.tale.button[0])}</div>`);
    const { river, stops, course } = trip, f = river.facts;
    body(`<h2 tabindex="-1">${pick("The journey ends here", "यात्रा यहां समाप्त")}</h2><p>${pick(`${int(course.length)} km down the ${esc(river.name)}, ${stops.length} ${stops.length === 1 ? "stop" : "stops"}.`, `${esc(placeName(river.name))} के साथ ${int(course.length)} किमी, ${stops.length} पड़ाव।`)}
      ${f ? `${pick("The river ends:", "नदी का अंत:")} ${esc(say(f.ends))}${pick(".", "।")}` : ""}</p><div class="sc-row gd-extra">${btn("data-list", pick("Another river", "दूसरी नदी"))}</div>`);
  }
  /** What the buttons, the slider and the line of km say now. */
  let told = "";
  function tell() {
    if (!trip) return;
    const { km, course, stops, playing, fast, at, docked, ended } = trip, now = `${Math.round(km)}|${playing}|${fast}|${at}|${docked}|${ended}`;
    if (now === told) return;
    told = now;
    const p = el.querySelector(".gd-nav [data-play]"), next = stops[docked ? at + 1 : stops.findIndex((s) => s.at > km + 0.01)], range = el.querySelector("input");
    if (!p) return;
    p.innerHTML = ended ? pick("Again", "फिर से") : playing ? `${icon("pause", "❚❚", { size: 12 })}${pick("Pause", "रोकें")}` : `${icon("play", "▶", { size: 12 })}${pick("Play", "चलाएं")}`;
    const f = el.querySelector("[data-fast]"); f.setAttribute("aria-pressed", String(fast)); f.setAttribute("aria-label", pick("Twice as fast", "दोगुनी गति"));
    el.querySelector('[data-go="1"]').disabled = ended;
    if (document.activeElement !== range || playing) range.value = Math.round(km);
    range.setAttribute("aria-valuetext", pick(`${int(km)} of ${int(course.length)} km`, `${int(course.length)} में से ${int(km)} किमी`));
    range.style.setProperty("--at", `${(km / course.length) * 100}%`);
    el.querySelectorAll("[data-mark]").forEach((m, i) => m.classList.toggle("past", stops[i].at <= km + 0.01));
    el.querySelector(".sl-km").textContent = `${int(km)} / ${int(course.length)} ${pick("km", "किमी")}${next && !ended ? ` · ${pick(`next: ${nameOf(next)}, in ${int(next.at - km)} km`, `आगे: ${nameOf(next)}, ${int(next.at - km)} किमी`)}` : ""}`;
  }

  // --- the way of the boat ------------------------------------------------------------------------------------------
  /** Where on the screen the boat belongs: the middle of what the panel leaves free. */
  function middle() {
    if (free) return free;
    const a = app.visibleArea(), r = el.getBoundingClientRect();
    const x0 = app.isMobile() ? a.x0 : Math.max(a.x0, r.right), y1 = app.isMobile() ? Math.min(a.y1, r.top) : a.y1;
    return (free = [(x0 + a.x1) / 2, (a.y0 + y1) / 2 + 12, a.x1 - x0]);
  }
  const centre = (x, y, s) => { const [mx, my] = middle(); return [x - (mx - app.cam.w / 2) / s, y - (my - app.cam.h / 2) / s]; };
  function follow(dt) {
    const { cam } = app;
    if (cam.flight) return;
    const [bx, by] = pointAt(trip.course, trip.km), [x, y] = centre(bx, by, cam.scale), k = 1 - Math.exp(-dt * 4);
    cam.centerOn(cam.x + (x - cam.x) * k, cam.y + (y - cam.y) * k);
  }
  function flyToBoat(scale = app.cam.scale, ms = 900) {
    const [bx, by] = pointAt(trip.course, trip.km);
    const s = app.cam.clampScale(scale), [mx, my] = middle(), a = app.visibleArea();
    // flyTo() aims at the middle of the free map; the panel takes a part of that.
    app.flyTo(bx - (mx - (a.x0 + a.x1) / 2) / s, by - (my - (a.y0 + a.y1) / 2) / s, s, ms);
    if (still.matches) { app.cam.stop(); app.cam.scale = s; app.cam.centerOn(...centre(bx, by, s)); } // there at once
  }
  function dock(i) {
    trip.at = i; trip.docked = true; trip.to = null;
    trip.km = trip.stops[i].at;
    trip.wait = stayFor(bodyStop(i));
  }
  function end() {
    halt();
    trip.km = trip.course.length; trip.docked = false; trip.to = null; trip.ended = true; trip.at = trip.stops.length;
    bodyEnd();
    tell();
    app.requestDraw();
  }
  function tick(now) {
    raf = 0;
    if (!trip || !isOpen) return;
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    if (!app.cam.flight || trip.to != null) {
      const wet = trip.tale?.wet ?? 0, dropping = trip.km < wet;
      const v = (dropping ? Math.min(speedOf(trip.course.length), wet / 5) : speedOf(trip.course.length)) * (trip.fast ? 2 : 1); // a drop's first few km are to be seen
      if (trip.to != null) { // Next or Back: there in about a second and a half, however far
        const gone = Math.max(Math.abs(trip.to - trip.km) * (1 - Math.exp(-dt * 3.2)), v * dt), back = trip.to < trip.km;
        trip.km = Math.abs(trip.to - trip.km) <= gone ? trip.to : trip.km + (back ? -gone : gone);
        if (trip.km === trip.to) { const i = trip.toStop; trip.to = null; if (i >= trip.stops.length) end(); else if (i < 0) { trip.at = -1; trip.wait = 2500; bodyStart(); } else dock(i); }
      } else if (trip.wait > 0) {
        if (trip.playing) trip.wait -= dt * 1000 * (trip.fast ? 2 : 1);
      } else if (trip.playing) {
        trip.docked = false;
        const next = trip.stops.findIndex((s, i) => i > trip.at), s = trip.stops[next];
        // It slows down before a city and sets off gently after one.
        const near = Math.min(s ? s.at - trip.km : trip.course.length - trip.km, trip.km - (trip.stops[trip.at]?.at ?? 0) + v * 0.1), room = v * 0.9;
        trip.km += v * dt * Math.max(0.22, Math.min(1, near / room));
        if (s && trip.km >= s.at) dock(next);
        else if (trip.km >= trip.course.length) end();
      }
    }
    if (trip.near && trip.km >= (trip.tale?.wet ?? 0)) { trip.near = false; flyToBoat(wideScale(), 1400); } // the boat takes over: farther out
    follow(dt);
    tell();
    app.requestDraw();
    if (trip.playing || trip.to != null) raf = requestAnimationFrame(tick);
  }
  const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
  function halt() { if (raf) cancelAnimationFrame(raf); raf = 0; if (trip) { trip.playing = false; trip.to = null; } }
  function pause() { if (!trip || !(trip.playing || trip.to != null)) return; halt(); tell(); app.requestDraw(); }
  function play() {
    if (trip.ended) { trip.ended = false; trip.km = 0; trip.at = -1; trip.wait = 1500; bodyStart(); }
    trip.playing = true;
    flyToBoat();
    tell();
    run();
  }
  /** To the stop before or after the boat; beyond the last one is the end, before the first the start. */
  function go(d) {
    const { stops, km, course } = trip, goal = trip.to != null ? trip.to : km, at = trip.docked && trip.to == null;
    let i = d > 0 ? stops.findIndex((s) => s.at > goal + 0.01) : stops.findLastIndex((s) => s.at < goal - 0.01);
    if (at) i = trip.at + d;
    if (d > 0 && i < 0) i = stops.length;
    const to = i >= stops.length ? course.length : i < 0 ? 0 : stops[i].at;
    if (trip.ended && d < 0) trip.ended = false;
    trip.toStop = i; trip.to = to; trip.docked = false; trip.wait = 0;
    if (still.matches) {
      trip.km = to; trip.to = null;
      if (i >= stops.length) end(); else if (i < 0) { trip.at = -1; bodyStart(); } else dock(i);
      flyToBoat();
      tell();
      return;
    }
    app.cam.stop();
    run();
  }
  /** The slider: the boat is put down anywhere on the river. */
  function put(km) {
    halt();
    const { stops } = trip;
    trip.ended = false; trip.docked = false; trip.km = km; trip.wait = 0;
    const was = trip.at;
    trip.at = stops.findLastIndex((s) => s.at <= km + 0.5);
    if (trip.at !== was) trip.at < 0 ? bodyStart() : bodyStop(trip.at);
    app.cam.stop();
    app.cam.centerOn(...centre(...pointAt(trip.course, km).slice(0, 2), app.cam.scale));
    tell();
    app.requestDraw();
  }

  // --- on the map ----------------------------------------------------------------------------------------------------
  let paths = null;
  app.registerOverlay({
    id: "sail-river", z: 42, space: "world",
    draw(ctx, cam) {
      if (!trip) return;
      const t = trip.playing ? performance.now() : null;
      if (paths?.of !== trip.course) paths = { of: trip.course, whole: [trip.course.pts] };
      drawGlow(ctx, cam.scale, paths.whole, { t });
      const done = stretch(trip.course, 0, trip.km).flat();
      if (done.length) drawGlow(ctx, cam.scale, [done], { gold: true });
    },
  });
  app.registerOverlay({
    id: "sail-stops", z: 59, space: "screen", // under the plates of the cities (100): the light shows round the plate
    draw(ctx, cam) {
      if (!trip) return;
      const t = trip.playing ? performance.now() : null, v = speedOf(trip.course.length);
      trip.stops.forEach((s, i) => {
        const [x, y] = cam.toScreen(s.city.x, s.city.y);
        if (x < -60 || y < -60 || x > cam.w + 60 || y > cam.h + 60) return;
        drawCityGlow(ctx, x, y, 1 - Math.abs(trip.km - s.at) / (v * 1.6), t);
        drawStop(ctx, x, y, { past: s.at < trip.km, here: trip.docked && trip.at === i });
      });
    },
  });
  app.registerOverlay({
    id: "sail-boat", z: 110, space: "screen",
    draw(ctx, cam) {
      if (!trip) return;
      const [x, y, dx] = pointAt(trip.course, trip.km), [sx, sy] = cam.toScreen(x, y);
      if (Math.abs(dx) > 0.35) trip.left = dx < 0; // on a stretch to the south or north it keeps its side
      ctx.translate(sx, sy);
      if (trip.km < (trip.tale?.wet ?? 0) || trip.tale?.dry) trip.tale.draw(ctx, trip.playing ? performance.now() : null);
      else drawBoat(ctx, { left: trip.left, t: trip.playing ? performance.now() : null, moving: trip.playing && !trip.docked });
      if (trip.docked) drawPlate(ctx, drawn(nameOf(trip.stops[trip.at])), 0, -64);
    },
  });

  // --- what is pressed -------------------------------------------------------------------------------------------------
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("close" in d) close();
    else if (d.river) open(d.river);
    else if ("list" in d) list();
    else if (!trip) return;
    else if (d.go) go(+d.go);
    else if ("play" in d) trip.playing ? pause() : play();
    else if ("fast" in d) { trip.fast = !trip.fast; tell(); }
    else if ("own" in d) trip.tale.button[1]();
    else if ("map" in d) { pause(); app.cityMap?.open(String(trip.stops[trip.at].city.id)); }
  });
  el.addEventListener("input", (e) => { if (trip && e.target.type === "range") put(+e.target.value); });
  el.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d && trip && e.target.type !== "range") { e.preventDefault(); go(d); }
  });
  onWipe(el, (d) => { if (trip && !touching) go(d); });
  let touching = false; // the slider: a finger on it does not turn the page
  el.addEventListener("touchstart", (e) => { touching = e.target.type === "range"; }, { passive: true, capture: true });
  const map = document.getElementById("map");
  for (const type of ["pointerdown", "wheel"]) map.addEventListener(type, pause, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  window.addEventListener("resize", () => { free = null; });

  // --- opening and closing ------------------------------------------------------------------------------------------------
  function clearMap() {
    opened();
    if (!isOpen) {
      before = keepMap(app);
      isOpen = true;
      el.hidden = false;
      document.body.classList.add("guide-on");
    }
    app.clearSelection();
    app.siteCard.close();
    app.setLens(null, { remember: false });
    app.ui.setMapLayers(["waters"]);
    app.setShowResources(false);
  }
  // So near that the bends of the river and the names of the cities show, but with some of the way ahead in view.
  const wideScale = () => Math.min(middle()[2] / Math.max(110, Math.min(app.isMobile() ? 300 : 560, trip.course.length * 0.6)), 5);
  function setOff(more, scale) {
    trip = { km: 0, at: -1, docked: false, wait: 3000, to: null, playing: !still.matches, fast: false, left: false, ended: false, ...more };
    wanted = null; told = "";
    el.classList.remove("tall");
    fill(head(), "[data-play]");
    bodyStart();
    tell();
    flyToBoat(scale ?? wideScale(), 1600);
    run();
  }
  /** A journey that is not one river from end to end (see the head of this file). The files of the facts must be there. */
  function take(tale, written) {
    clearMap();
    token++;
    halt();
    facts = written?.facts || {};
    setOff({ tale, course: tale.course, stops: tale.stops, near: tale.wet > 0 && !still.matches }, still.matches ? undefined : tale.wet > 0 ? Math.min(middle()[2] / Math.max(24, Math.min(140, tale.wet * 3)), 14) : undefined);
  }
  /** id: "river:Ganga"; without one, the list of rivers. */
  async function open(id = null) {
    clearMap();
    if (!id) return list();
    const me = ++token;
    halt();
    trip = null; wanted = id.replace(/^river:/, "");
    el.classList.remove("tall");
    fill(`<h2>${esc(placeName(wanted.replace(/:\d+$/, "")))}</h2><p class="muted">${pick("The boat is being made ready…", "नाव तैयार हो रही है…")}</p>`);
    const quiet = (p) => Promise.resolve(p).catch(() => null);
    const [, towns, written] = await Promise.all([app.ensure("waters"), quiet(app.loadData("towns")), quiet(app.loadData("place_facts"))]);
    if (me !== token || !isOpen) return;
    const river = app.waters?.riverById(id), course = courseFor(river);
    if (!course) { app.ui.toast(pick("There is no boat on this river. Pick another one.", "इस नदी में नाव नहीं चलती। दूसरी चुनें।")); return list(); }
    facts = written?.facts || {};
    const col = towns?.columns || [], rows = (towns?.towns || []).map((r) => Object.fromEntries(col.map((c, k) => [c, r[k]])));
    setOff({ river, course, stops: chooseStops(course, app.data.cities, rows) });
  }
  function close() {
    if (!isOpen) return;
    halt();
    isOpen = false; trip = null; wanted = null; paths = null;
    token++;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    document.body.classList.remove("guide-on");
    before();
    app.requestDraw();
  }
  const address = () => (!isOpen || trip?.tale ? null : wanted || (trip ? key(trip.river).replace(/^river:/, "") : null));
  app.hash.register("sail", {
    get: address,
    set(v) {
      if (!v) { if (address()) close(); return; }
      if (v === address()) return;
      app.extensions ? open(`river:${v}`) : app.on("extensions", () => { open(`river:${v}`); });
    },
  });
  return { open, take, close, action, get isOpen() { return isOpen; }, get inStory() { return isOpen && (!!trip?.tale || !!address()); }, get trip() { return trip; } };
}
