// "Trains through a day": every train of the timetable of 2016 moves over the map by the clock, at three speeds. It is the timetable, not where the
// trains are; the panel says so. A press on a train, on the map or in the list, shows it alone with its way and its stations.
// With reduced motion nothing plays by itself. The sums are in model.js. Address: #trains=08:30 (a time), #trains=12301 (one train).
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { textScale } from "../../ui/bigText.js";
import { lang, pick, placeOf } from "../../i18n/index.js";
import { LABEL_FONT } from "../../world.js";
import { closeButton, frameBox, frameIndia } from "../explore/touch.js";
import { keepMap } from "../explore/showStep.js";
import { clockText, countByTime, DAY, findTrains, haltsOf, KINDS, KNOWN, lengthText, nowInIndia, onTheWay, placeAt, readClock, readTrains } from "./model.js";

const SPEEDS = [1, 2, 5];
const MIN_PER_SECOND = 12; // at 1×: the whole day takes two minutes
const ALONE_S = 24; // one train by itself takes so many seconds at 1×, however long its way
const STEP = 20; // minutes of a bar over the slider
const TAIL = 9; // minutes of its way that a train draws behind it
const INK = "rgba(8,12,20,.85)";

export function setup(app, { css, opened, menu }) {
  const el = document.createElement("section");
  el.className = "panel guide trn";
  el.hidden = true;
  el.dataset.en = ""; // in both languages already
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("Trains through a day", "दिन भर की ट्रेनें"));
  document.body.appendChild(el);
  const still = matchMedia("(prefers-reduced-motion: reduce)"), L = lang() === "hi" ? 1 : 0;
  const btn = (attrs, text, cls = "btn") => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
  const dot = (k) => `<i class="mv-dot" style="background:${KINDS[k].color}"></i>`;

  let data = null, bars = null, peak = 1, network = null;
  let isOpen = false, before = null, token = 0, wanted = null; // wanted: what the address asks for while the file loads
  let minute = 0, alone = null, t = 0, way = null; // the time of the day; the train shown by itself and the minutes since it left
  let playing = false, speed = 1, raf = 0, last = 0, text = "";
  const on = KINDS.map(() => true); // the kinds that are shown
  let counts = KINDS.map(() => 0);

  const stationName = (s) => placeOf(s.id, s.name).replace(/ रेलवे स्टेशन$/, "");
  const nameOf = (tr) => { const k = KNOWN.find(([no]) => no === tr.no); return k ? k[1 + L].split(",")[0] : tr.name; };
  const fromTo = (tr) => `${esc(stationName(data.stations[tr.at[0]]))} → ${esc(stationName(data.stations[tr.at.at(-1)]))}`;
  const arrived = () => alone && t >= alone.length;

  // --- the panel -----------------------------------------------------------------------------------------------------
  const head = () => `${closeButton(["Close the trains", "ट्रेनें बंद करें"])}${btn("data-menu", `‹ ${pick("Things that move", "चलती-फिरती चीज़ें")}`, "mv-back")}`;
  const controls = () => `<div class="sc-row gd-nav">${alone ? btn("data-all", pick("All trains", "सभी ट्रेनें")) : ""}${btn("data-play", "", "btn st-main")}<span class="mv-speeds" role="group" aria-label="${pick("Speed", "गति")}">${SPEEDS.map((s) => btn(`data-speed="${s}" aria-pressed="${s === speed}"`, `${s}×`)).join("")}</span></div>`;
  function fill() {
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset : null;
    el.innerHTML = head() + (alone ? cardOf(alone) : allOf())
      + `<label class="mv-known">${pick("Well known:", "जानी-मानी:")} <select data-known><option value="">${pick("choose one", "एक चुनें")}</option>${KNOWN.map((k) => `<option value="${k[0]}" ${k[0] === alone?.no ? "selected" : ""}>${esc(k[1 + L])}</option>`).join("")}</select></label>
      <p class="muted mv-src">${pick(`Trains are left out if the list has them only for a season. Mumbai's suburban trains are not in it, and most of Kolkata's. It does not say on which days a train runs, so each runs every day here. Source: <a href="https://github.com/datameet/railways" target="_blank" rel="noopener">DataMeet</a>, August 2016.`,
        `जो ट्रेनें सूची में सिर्फ़ एक मौसम के लिए हैं, वे यहां नहीं हैं। मुंबई की लोकल ट्रेनें सूची में नहीं हैं, और कोलकाता की ज़्यादातर भी नहीं। सूची यह नहीं बताती कि ट्रेन किन दिनों चलती है, इसलिए यहां हर ट्रेन रोज़ चलती है। स्रोत: <a href="https://github.com/datameet/railways" target="_blank" rel="noopener">DataMeet</a>, अगस्त 2016।`)}</p>`;
    tell(true);
    if (focus) { // the button that was pressed is a new element now
      const key = Object.keys(focus)[0];
      (key && el.querySelector(`[data-${key}="${CSS.escape(focus[key])}"]`) || el.querySelector("[data-play]"))?.focus({ preventScroll: true });
    }
    app.hash.update();
    app.requestDraw();
  }
  const allOf = () => `<h2><span class="mv-clock"></span> <small class="mv-sum"></small></h2>
      <p class="mv-note">${pick("By the timetable of 2016, not where the trains are now.", "2016 की समय-सारणी से, ट्रेनें अभी कहां हैं यह नहीं।")}</p>
      <div class="mv-day"><div class="mv-bars" aria-hidden="true">${bars.map((n) => `<b>${n.map((c, k) => `<i style="background:${KINDS[k].color};height:${on[k] ? (100 * c) / peak : 0}%"></i>`).join("")}</b>`).join("")}</div>
        <input type="range" min="0" max="${DAY - 5}" step="5" aria-label="${pick("Time of the day", "दिन का समय")}"></div>
      ${controls()}
      <div class="mv-kinds" role="group" aria-label="${pick("Kinds of trains", "ट्रेनों के प्रकार")}">${KINDS.map((k, i) => `<button type="button" data-kind="${i}" aria-pressed="${on[i]}">${dot(i)}<span>${k.name[L]}</span><small></small></button>`).join("")}</div>
      <input type="search" class="mv-find" data-find placeholder="${pick("A train, its number, or a city", "ट्रेन, उसका नंबर या शहर")}" aria-label="${pick("Find a train", "ट्रेन खोजें")}" value="${esc(text)}">
      <div class="mv-list">${found()}</div>`;
  function found() {
    if (!text.trim()) return "";
    const list = findTrains(data, text, stationName);
    return list.map((tr) => `<button type="button" data-train="${tr.no}">${dot(tr.kind)}<span><b>${esc(nameOf(tr))}</b><small>${tr.no} · ${clockText(tr.start)} · ${fromTo(tr)}</small></span></button>`).join("")
      || `<p class="muted">${pick("No train found.", "कोई ट्रेन नहीं मिली।")}</p>`;
  }
  function cardOf(tr) {
    const days = (m) => Math.floor((tr.start + m) / DAY), day = (m) => (days(m) ? ` <small>${pick(`day ${days(m) + 1}`, `दिन ${days(m) + 1}`)}</small>` : "");
    return `<h2>${esc(nameOf(tr))} <small>${tr.no}</small></h2><p class="mv-line">${fromTo(tr)}<br>${clockText(tr.start)} – ${clockText(tr.start + tr.length)}${day(tr.length)} · ${lengthText(tr.length, L)}${tr.km ? ` · ${int(tr.km)} ${pick("km", "किमी")} · ${pick(`${int(tr.km / tr.length * 60)} km/h on average`, `औसत ${int(tr.km / tr.length * 60)} किमी/घंटा`)}` : ""}<br>${dot(tr.kind)} ${KINDS[tr.kind].name[L]} · ${pick("timetable of 2016", "2016 की समय-सारणी")}</p>
      <div class="mv-day"><input type="range" min="0" max="${tr.length}" step="1" aria-label="${pick("The train's way", "ट्रेन का सफ़र")}"></div>
      <p class="mv-now"><b class="mv-clock"></b> <span class="mv-where"></span></p>${controls()}
      <div class="mv-halts">${haltsOf(tr, data.stations).map((h) => `<button type="button" data-halt="${h.i}"><span>${clockText(tr.start + (h.i ? h.arr : 0))}${day(h.arr)}</span><b>${esc(stationName(h.station))}</b></button>`).join("")}</div>`;
  }
  /** What changes from frame to frame. */
  let told = {};
  function tell(anew = false) {
    if (anew) told = {};
    const put = (key, value, use) => { if (told[key] !== value) { told[key] = value; use(value); } }, set = (sel) => (v) => { const x = el.querySelector(sel); if (x) x.textContent = v; };
    put("state", playing ? "pause" : arrived() ? "again" : "play", (s) => {
      const p = el.querySelector("[data-play]");
      if (p) p.innerHTML = s === "pause" ? `${icon("pause", "❚❚", { size: 12 })}${pick("Pause", "रोकें")}` : `${icon("play", "▶", { size: 12 })}${s === "again" ? pick("Again", "फिर से") : pick("Play", "चलाएं")}`;
    });
    const range = el.querySelector(".mv-day input"), at = alone ? alone.start + t : minute;
    put("clock", clockText(at), (v) => { set(".mv-clock")(v); range?.setAttribute("aria-valuetext", v); });
    put("range", Math.floor(alone ? t : minute), (v) => { if (range) range.value = v; });
    if (alone) {
      const p = placeAt(alone, data.stations, t), halts = haltsOf(alone, data.stations), k = halts.findLastIndex((h) => h.i <= p.i);
      const stands = p.halt && halts[k].i === p.i, name = (h) => stationName(h.station);
      put("where", arrived() ? pick(`arrived at ${name(halts.at(-1))}`, `${name(halts.at(-1))} पहुंच गई`) : stands ? pick(`at ${name(halts[k])}`, `${name(halts[k])} पर`) : pick(`next stop: ${name(halts[k + 1])}`, `अगला स्टेशन: ${name(halts[k + 1])}`), set(".mv-where"));
      put("halt", k, () => {
        const box = el.querySelector(".mv-halts"), row = box?.children[k];
        box?.querySelector("[aria-current]")?.removeAttribute("aria-current");
        row?.setAttribute("aria-current", "true");
        if (row) box.scrollTop = row.offsetTop - box.offsetTop - box.clientHeight / 2 + 14;
      });
    } else {
      const now = bars[Math.floor(minute / STEP)];
      put("bar", Math.floor(minute / STEP), (i) => { el.querySelector(".mv-bars .on")?.classList.remove("on"); el.querySelector(".mv-bars")?.children[i]?.classList.add("on"); });
      counts = now;
      const sum = now.reduce((n, c, k) => n + (on[k] ? c : 0), 0);
      put("sum", pick(`${int(sum)} trains on the way`, `${int(sum)} ट्रेनें रास्ते में`), set(".mv-sum"));
      put("kinds", now.join(), () => el.querySelectorAll("[data-kind] small").forEach((s, k) => { s.textContent = int(now[k]); }));
    }
  }

  // --- the clock -----------------------------------------------------------------------------------------------------
  function tick(ms) {
    raf = 0;
    if (!isOpen || !playing) return;
    const dt = Math.min(0.1, last ? (ms - last) / 1000 : 1 / 60) * speed;
    last = ms;
    if (alone) {
      t = Math.min(alone.length, t + (dt * alone.length) / ALONE_S);
      if (arrived()) { playing = false; app.hash.update(); }
    } else minute = (minute + dt * MIN_PER_SECOND) % DAY;
    tell();
    app.requestDraw();
    if (playing) raf = requestAnimationFrame(tick);
  }
  function play() {
    if (arrived()) t = 0;
    playing = true;
    last = 0;
    raf ||= requestAnimationFrame(tick);
    tell();
  }
  function pause() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (!playing) return;
    playing = false;
    if (data) tell();
    app.hash.update(); // the address names the time it stands at
  }
  /** All trains at a minute of the day. */
  function all(at, { frame = true } = {}) {
    pause();
    alone = way = null;
    minute = at;
    fill();
    if (frame) frameIndia(app, el);
  }
  /** One train by itself, from its start or from where it was pressed. */
  function select(tr, from = null) {
    pause();
    app.clearSelection(); // a district's card would cover the way
    if (!alone) back = minute;
    alone = tr;
    t = from ?? (still.matches ? tr.length : 0);
    way = [...tr.at].map((i) => data.stations[i]);
    fill();
    el.scrollTop = 0;
    const xs = way.map((p) => p.x), ys = way.map((p) => p.y), pad = 30;
    frameBox(app, el, [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad], { maxScale: 4, ms: still.matches ? 1 : 900 });
    if (!still.matches) play();
  }
  let back = 0; // the time of the day to go back to

  // --- on the map ----------------------------------------------------------------------------------------------------
  const box = (cam) => { const [x0, y0] = cam.toWorld(-20, -20), [x1, y1] = cam.toWorld(cam.w + 20, cam.h + 20); return [x0, y0, x1, y1]; };
  app.registerOverlay({
    id: "trains-lines", z: 42, space: "world",
    draw(ctx, cam) {
      if (!isOpen || !data) return;
      const [x0, y0, x1, y1] = box(cam);
      ctx.fillStyle = "rgba(8,12,22,.5)"; // the map steps back behind the lights
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (!network) {
        network = new Path2D();
        for (let i = 0; i < data.lines.length; i += 2) { const a = data.stations[data.lines[i]], b = data.stations[data.lines[i + 1]]; network.moveTo(a.x, a.y); network.lineTo(b.x, b.y); }
      }
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.lineWidth = 1 / cam.scale;
      ctx.strokeStyle = alone ? "rgba(255,240,210,.16)" : "rgba(255,240,210,.3)";
      ctx.stroke(network);
      if (!alone) return;
      const p = placeAt(alone, data.stations, t), line = (pts, style, w) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.strokeStyle = style; ctx.lineWidth = w / cam.scale; ctx.stroke(); };
      line(way, INK, 5);
      line(way, "rgba(255,255,255,.45)", 2);
      line([...way.slice(0, p.i + 1), p], KINDS[alone.kind].color, 3.4);
    },
  });
  const here = {}, past = {};
  app.registerOverlay({
    id: "trains-now", z: 86, space: "screen",
    draw(ctx, cam) {
      if (!isOpen || !data) return;
      ctx.lineCap = "round";
      if (alone) return drawAlone(ctx, cam);
      const r = Math.max(1.5, Math.min(5, 1.1 + cam.scale * 1.6)), [x0, y0, x1, y1] = box(cam), heads = KINDS.map(() => new Path2D()), tails = KINDS.map(() => new Path2D());
      onTheWay(data.trains, minute, (tr, m) => {
        if (!on[tr.kind]) return;
        placeAt(tr, data.stations, m, here);
        if (here.x < x0 || here.x > x1 || here.y < y0 || here.y > y1) return;
        const [x, y] = cam.toScreen(here.x, here.y);
        heads[tr.kind].moveTo(x + r, y);
        heads[tr.kind].arc(x, y, r, 0, Math.PI * 2);
        if (here.halt) return;
        placeAt(tr, data.stations, Math.max(0, m - TAIL), past);
        tails[tr.kind].moveTo(x, y);
        tails[tr.kind].lineTo(...cam.toScreen(past.x, past.y));
      });
      for (let k = KINDS.length - 1; k >= 0; k--) { // the fast ones on top
        ctx.globalAlpha = 0.5; ctx.strokeStyle = KINDS[k].color; ctx.lineWidth = r * 0.9; ctx.stroke(tails[k]);
        ctx.globalAlpha = 1; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke(heads[k]);
        ctx.fillStyle = KINDS[k].color; ctx.fill(heads[k]);
      }
    },
  });
  function drawAlone(ctx, cam) {
    const halts = haltsOf(alone, data.stations), z = textScale(), size = 9 * z, p = placeAt(alone, data.stations, t, here), [px, py] = cam.toScreen(p.x, p.y), put = [[px - 12, py - 12, px + 12, py + 12]];
    ctx.strokeStyle = INK;
    for (const h of halts) { const [x, y] = cam.toScreen(h.station.x, h.station.y); ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = "#fff6df"; ctx.fill(); }
    ctx.font = `600 ${12.5 * z}px ${LABEL_FONT}`;
    ctx.textBaseline = "middle";
    const long = (h) => (h.i === 0 || h.i === alone.at.length - 1 ? 1e6 : h.dep - h.arr); // the ends first, then where it stands longest
    for (const h of [...halts].sort((a, b) => long(b) - long(a))) {
      const text = stationName(h.station).replace(/ (Junction|Jn|जंक्शन)$/i, ""), w = ctx.measureText(text).width, [x, y] = cam.toScreen(h.station.x, h.station.y);
      const free = [[x + 7, y], [x - 7 - w, y], [x - w / 2, y - 8 - size], [x - w / 2, y + 8 + size]].find(([a, b]) => !put.some((q) => a < q[2] + 6 && a + w > q[0] - 6 && b - size < q[3] + 2 && b + size > q[1] - 2));
      if (!free) continue;
      put.push([free[0], free[1] - size, free[0] + w, free[1] + size]);
      ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.strokeText(text, ...free);
      ctx.fillStyle = "#fff6df"; ctx.fillText(text, ...free);
    }
    ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fillStyle = KINDS[alone.kind].color; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = "#fff"; ctx.stroke();
  }
  // Pressing a train on the map.
  app.registerStaticLayer({
    id: "trains-hit", z: 1e3, draw() {},
    hit(x, y) {
      if (!isOpen || !data || alone) return null;
      let best = 12 / app.cam.scale, got = null;
      onTheWay(data.trains, minute, (tr, m) => {
        if (!on[tr.kind]) return;
        placeAt(tr, data.stations, m, past);
        const d = Math.hypot(past.x - x, past.y - y);
        if (d < best) { best = d; got = { tr, m }; }
      });
      return got;
    },
    tooltip: ({ tr }) => `<b>${esc(nameOf(tr))}</b> ${tr.no}<br>${fromTo(tr)}`,
    click({ tr, m }) { select(tr, m); return true; },
  });

  // --- what is pressed -----------------------------------------------------------------------------------------------
  const trainBy = (no) => data?.trains.find((x) => x.no === no);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"), d = b?.dataset;
    if (!b) return;
    if ("close" in d) close();
    else if ("menu" in d) { close(); menu(); }
    else if (!data) return;
    else if ("play" in d) playing ? pause() : play();
    else if (d.speed) { speed = +d.speed; el.querySelectorAll("[data-speed]").forEach((x) => x.setAttribute("aria-pressed", String(+x.dataset.speed === speed))); }
    else if (d.kind) {
      on[+d.kind] = !on[+d.kind];
      fill();
    } else if (d.train) select(trainBy(d.train));
    else if (d.halt) { pause(); t = alone.arr[+d.halt]; tell(); app.requestDraw(); }
    else if ("all" in d) { all(back); if (!still.matches) play(); }
  });
  el.addEventListener("input", (e) => {
    if (!data) return;
    if (e.target.type === "range") {
      const v = +e.target.value;
      pause();
      if (alone) t = v; else minute = v;
      tell();
      app.hash.update();
      app.requestDraw();
    } else if (e.target.matches("[data-find]")) { text = e.target.value; el.querySelector(".mv-list").innerHTML = found(); }
  });
  // Enter opens the first train found.
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !data || !e.target.matches("[data-find]")) return;
    e.preventDefault();
    el.querySelector(".mv-list [data-train]")?.click();
  });
  el.addEventListener("change", (e) => { if (data && e.target.matches("[data-known]") && e.target.value) select(trainBy(e.target.value)); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  // --- opening and closing -------------------------------------------------------------------------------------------
  /** open() plays from the time it is in India now; open("08:30") shows that time, open("12301") plays one train. */
  async function open(where = "") {
    opened();
    if (!isOpen) {
      before = keepMap(app);
      isOpen = true;
      el.hidden = false;
      document.body.classList.add("guide-on", "trains-on");
    }
    app.clearSelection();
    app.siteCard.close();
    app.setLens(null, { remember: false });
    app.ui.setMapLayers([]);
    app.setShowResources(false);
    const me = ++token;
    pause();
    if (!data) {
      wanted = String(where) || clockText(nowInIndia());
      el.innerHTML = `${head()}<h2>${pick("Trains through a day", "दिन भर की ट्रेनें")}</h2><p class="muted">${pick("Loading the trains…", "ट्रेनें लोड हो रही हैं…")}</p>`;
      const [d] = await Promise.all([app.loadData("trains").catch(() => null), css.sheet || new Promise((ok) => { css.onload = css.onerror = ok; setTimeout(ok, 3000); })]);
      if (me !== token || !isOpen) return;
      if (!d) return close(); // the page says what did not load
      data = readTrains(d);
      bars = countByTime(data.trains, KINDS.length, STEP);
      peak = Math.max(...bars.map((n) => n.reduce((a, b) => a + b)));
    }
    wanted = null;
    const tr = trainBy(String(where)), at = readClock(String(where));
    back = at ?? nowInIndia();
    if (tr) { alone = null; minute = back; return select(tr); }
    all(back);
    if (at == null && !still.matches) play();
    el.querySelector("[data-play]").focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen) return;
    pause();
    isOpen = false; wanted = null; alone = way = null;
    token++;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    document.body.classList.remove("guide-on", "trains-on");
    before();
    app.requestDraw();
  }
  // While the day plays the address keeps the time it began at: it must not change with every minute.
  let named = null;
  function address() {
    if (!isOpen) return null;
    if (wanted || !data) return wanted;
    if (alone) return alone.no;
    if (!playing || !named) named = clockText(minute);
    return named;
  }
  app.hash.register("trains", {
    get: address,
    set(v) {
      if (!v) { if (isOpen) close(); return; }
      if (v === address()) return;
      app.extensions ? open(v) : app.on("extensions", () => { open(v); });
    },
  });
  return { open, close, get isOpen() { return isOpen; }, get now() { return data && isOpen ? { minute, alone: alone?.no || null, t, playing, counts } : null; } };
}
