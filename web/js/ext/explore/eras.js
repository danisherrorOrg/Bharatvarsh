// "India through the ages": a strip of sixteen eras along the foot of the map. An era shows who ruled where, from which capital, and lights up
// the sites of ours that are of its time. The outlines are drawn by hand and approximate (data/manual/eras): soft edges and broken lines say so,
// and today's official boundary stays as it is. Data: eras.json (docs/DATA_CONTRACTS.md). Address: #era=mauryas.
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { textScale } from "../../ui/bigText.js";
import { drawn, lang, pick, placeOf } from "../../i18n/index.js";
import { LABEL_FONT } from "../../world.js";
import { strokeSegs } from "../../render/art/water.js";
import { beside, closeButton, comeHome, frameBox, isTouch, onWipe } from "./touch.js";
import { keepMap } from "./showStep.js";

export const COLORS = ["#d1495b", "#3f88e0", "#2fa36b", "#a566d6", "#f0913a", "#1fb0bd", "#e070b0", "#a9b63a", "#9aa7b8", "#c98a5a"];
const PX_PER_KM = 0.35; // of the picture of an era
const FEW = 8; // sites in the list before "all"
const SURE = { finds: ["where its towns were found", "जहां उसके नगर मिले"], guess: ["outline: a guess", "रेखा: अनुमान"], rough: ["outline: rough", "रेखा: मोटे तौर पर"], fair: ["outline: fairly well known", "रेखा: काफ़ी हद तक ज्ञात"] };
const DASH = { finds: [3, 9], guess: [3, 9], rough: [12, 8], fair: [22, 6] };
const SITE = "#ffe08a";

export function setup(app, { opened }) {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/eras.css", import.meta.url).href;
  document.head.appendChild(css);
  const make = (tag, cls, label) => {
    const el = document.createElement(tag);
    el.className = cls;
    el.hidden = true;
    el.dataset.en = ""; // in both languages already
    el.setAttribute("aria-label", label);
    document.body.appendChild(el);
    return el;
  };
  const title = pick("India through the ages", "युगों में भारत");
  const el = make("section", "panel guide eras", title), strip = make("nav", "panel era-strip", pick("Eras", "युग"));
  el.setAttribute("role", "region");
  const L = lang() === "hi" ? 1 : 0, shut = closeButton(["Close the eras", "युग बंद करें"]);
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  let eras = null, k = 0, all = false, isOpen = false, before = null, token = 0, wanted = null;
  const era = () => eras[k];
  const nameOf = (s) => placeOf(s[1], s[2]);
  const yearText = (when) => (/^c\d+$/.test(when) ? pick(`${when.slice(1)}th century`, `${when.slice(1)}वीं सदी`) : when);

  // --- the panel and the strip ---------------------------------------------------------------------------------------
  function fill() {
    const e = era(), sites = all ? e.sites : e.sites.slice(0, FEW), step = (d, text, label) => `<button type="button" class="btn" data-go="${d}" ${eras[k + d] ? "" : "disabled"} aria-label="${label}">${text}</button>`;
    el.innerHTML = `${shut}<div class="gd-kind">${title}</div><h2 tabindex="-1">${esc(e.name[L])}</h2>
      <p class="er-when">${esc(e.when[L])} · ${pick("the map shows", "नक्शे में")} ${esc(e.shown[L])}</p><p>${esc(e.text[L])}</p>
      <ul class="er-key">${e.powers.map((p, i) => `<li><i style="background:${COLORS[i]}"></i><span><b>${esc(p.name[L])}</b>${p.capital ? ` <span class="er-cap">★ ${esc(p.capital[0][L])}</span>` : ""}<small>${pick(...SURE[p.sure])}</small></span></li>`).join("")}</ul>
      <p class="er-warn">${pick("Drawn by hand from written descriptions, and approximate: the borders of the past were seldom lines, and were never surveyed. Land without a colour had other rulers, or none that we can draw. India's official boundary of today stays on the map.",
        "लिखे हुए वर्णनों से हाथ से बनाया गया, इसलिए लगभग: पुराने ज़माने की सीमाएं कम ही रेखाएं थीं और कभी नापी नहीं गईं। बिना रंग की ज़मीन पर दूसरों का राज था, या हम उसे दिखा नहीं सकते। आज के भारत की आधिकारिक सीमा नक्शे पर बनी रहती है।")}</p>
      <h3>${pick("To see from this time", "इस समय की देखने लायक़ जगहें")} <small>${int(e.sites.length)}</small></h3>
      <div class="er-sites">${sites.map((s, i) => `<button type="button" data-site="${i}"><i></i>${esc(nameOf(s))}${s[6] ? ` <small>${esc(yearText(s[6]))}</small>` : ""}</button>`).join("")}</div>
      ${sites.length < e.sites.length ? `<button type="button" class="btn" data-all>${pick(`Show all ${e.sites.length}`, `सभी ${e.sites.length} दिखाएं`)}</button>` : ""}
      ${e.edicts ? `<h3>${pick("Ashoka's edicts", "अशोक के अभिलेख")} <small>${int(e.edicts.length)}</small></h3><p>${pick("The white marks: a square is a rock, a tall bar a pillar.", "सफ़ेद निशान: चौकोर चट्टान है, खड़ी पट्टी स्तंभ।")} ${e.edicts.map((d) => esc(d[0][L])).join(", ")}${pick(". These are the best known in India; others stand in Nepal, Pakistan and Afghanistan.", "। ये भारत के सबसे जाने-माने अभिलेख हैं; कुछ और नेपाल, पाकिस्तान और अफ़ग़ानिस्तान में हैं।")}</p>` : ""}
      <p class="muted er-src">${pick("Dates of sites: Wikidata and Wikipedia, as far as they have them. Read more", "जगहों की तारीख़ें: विकिडेटा और विकिपीडिया, जहां उपलब्ध हैं। और पढ़ें (अंग्रेज़ी में)")}: ${e.src.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener" data-en>${esc(decodeURIComponent(u.split("/").pop()).replace(/_/g, " "))}</a>`).join(", ")}</p>
      <div class="sc-row gd-nav er-nav">${step(-1, "‹", pick("The era before", "पिछला युग"))}${step(1, `${pick("Next era", "अगला युग")} ›`, pick("The next era", "अगला युग"))}</div>`;
  }
  function choose(i, { focus = false } = {}) {
    if (!eras[i]) return;
    k = i; all = false;
    app.siteCard.close();
    fill();
    el.scrollTop = 0;
    for (const b of strip.children) b.toggleAttribute("aria-current", +b.dataset.era === k);
    const now = strip.children[k];
    strip.scrollTo({ left: now.offsetLeft - (strip.clientWidth - now.offsetWidth) / 2, behavior: still.matches ? "auto" : "smooth" });
    if (focus) el.querySelector("h2").focus({ preventScroll: true });
    app.hash.update();
    app.requestDraw();
    if (app.w.grid.R * app.cam.scale > 14) frame(); // from a site back to the whole country
  }
  function frame() {
    const w = app.w.raw, foot = app.isMobile() ? 0 : strip.offsetHeight;
    frameBox(app, el, [350, 60, w.width - 420, w.height - 260], { ms: still.matches ? 1 : 900, ...(foot ? { padBottom: foot + 24, padLeft: beside(app, el) + 24 } : { padLeft: 4, padRight: 4, padTop: 4 }) });
    comeHome(app, el);
  }

  // --- on the map -----------------------------------------------------------------------------------------------------
  let veil = null; // all land
  const pictures = new Map(); // era → canvas; the last few
  const hexes = (test) => {
    const g = app.w.grid, p = new Path2D(), R = g.R * 1.03, dx = R * Math.sqrt(3) / 2; // a little larger than a hex: no seams
    app.w.raw.owner.forEach((o, i) => {
      if (!test(o)) return;
      const x = g.cx(i), y = g.cy(i);
      p.moveTo(x, y - R); p.lineTo(x + dx, y - R / 2); p.lineTo(x + dx, y + R / 2); p.lineTo(x, y + R); p.lineTo(x - dx, y + R / 2); p.lineTo(x - dx, y - R / 2); p.closePath();
    });
    return p;
  };
  const ring = (ctx, r) => { for (let i = 0; i < r.length; i += 2) i ? ctx.lineTo(r[i], r[i + 1]) : ctx.moveTo(r[i], r[i + 1]); };
  const canvas = () => { const c = document.createElement("canvas"); c.width = Math.ceil(app.w.raw.width * PX_PER_KM); c.height = Math.ceil(app.w.raw.height * PX_PER_KM); return c; };
  /** The realms of an era in colour: soft at the edges, and only on land. */
  function picture(e) {
    if (pictures.has(e.id)) return pictures.get(e.id);
    const out = canvas(), o = out.getContext("2d"), one = canvas(), c = one.getContext("2d");
    e.powers.forEach((p, i) => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, one.width, one.height);
      c.setTransform(PX_PER_KM, 0, 0, PX_PER_KM, 0, 0);
      c.fillStyle = COLORS[i];
      c.filter = `blur(${p.sure === "fair" ? 2 : 5}px)`;
      c.beginPath();
      for (const r of p.area) { ring(c, r); c.closePath(); }
      c.fill();
      c.filter = "none";
      if (p.states.length) c.fill(hexes((s) => s >= 0 && p.states.includes(app.w.raw.states[s].abbr)));
      c.globalCompositeOperation = "destination-in";
      c.fill(veil);
      c.globalCompositeOperation = "source-over";
      if (p.over) { o.globalCompositeOperation = "destination-out"; o.drawImage(one, 0, 0); o.globalCompositeOperation = "source-over"; }
      o.drawImage(one, 0, 0);
    });
    if (pictures.size > 3) pictures.delete(pictures.keys().next().value);
    pictures.set(e.id, out);
    return out;
  }
  const showing = () => isOpen && eras && !app.state.lens;
  app.registerOverlay({
    id: "eras-realms", z: 41, space: "world",
    draw(ctx, cam) {
      if (!showing()) return;
      ctx.save();
      veil ??= hexes((o) => o !== -1);
      const near = Math.min(1, Math.max(0.3, 9 / (app.w.grid.R * cam.scale))); // close to a site its surroundings show through
      ctx.fillStyle = `rgba(34,38,48,${0.55 * near})`; // the colours of the ground would change those of the realms
      ctx.fill(veil);
      ctx.globalAlpha = 0.66 * near;
      ctx.drawImage(picture(era()), 0, 0, app.w.raw.width, app.w.raw.height);
      ctx.globalAlpha = 1;
      ctx.lineJoin = "round";
      for (const p of era().powers) {
        ctx.beginPath();
        for (const r of p.edge) ring(ctx, r);
        ctx.setLineDash(DASH[p.sure].map((d) => d / cam.scale));
        for (const [w, c] of [[3.4, "rgba(16,14,20,.5)"], [1.8, "rgba(255,248,230,.95)"]]) { ctx.lineWidth = w / cam.scale; ctx.strokeStyle = c; ctx.stroke(); }
      }
      ctx.setLineDash([]); // India's official boundary of today, over the colours
      strokeSegs(ctx, app.w.nationLines, "rgba(255,232,160,.95)", 2 / cam.scale);
      ctx.restore();
    },
  });
  app.registerOverlay({
    id: "eras-names", z: 108, space: "screen",
    draw(ctx, cam) {
      if (!showing()) return;
      const e = era(), z = textScale(), put = [], W = cam.w, open = app.siteCard.current?.info?.id;
      ctx.save();
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      // A text beside or on a point, if there is room for it.
      const write = (text, x, y, size, fill, { weight = 600, r = 0, must = false } = {}) => {
        ctx.font = `${weight} ${size * z}px ${LABEL_FONT}`;
        const w = ctx.measureText(text).width, h = size * z * 0.62;
        const spots = r ? [[x + r, y], [x - r - w, y], [x - w / 2, y - r - h], [x - w / 2, y + r + h]] : [[0, 0], [0, 2], [0, -2], [0, 4], [0, -4], [0.5, 2], [-0.5, 2], [0.5, -2], [-0.5, -2], [0, 6], [0, -6], [0.7, 4], [-0.7, 4]].map(([a, b]) => [x - w / 2 + a * w, y + b * h]);
        const free = spots.find(([a, b]) => !put.some((p) => a < p[2] && a + w > p[0] && b - h < p[3] && b + h > p[1])) || (must ? spots[0] : null);
        if (!free) return;
        put.push([free[0] - 3, free[1] - h, free[0] + w + 3, free[1] + h]);
        ctx.lineWidth = 3.6; ctx.strokeStyle = "rgba(14,14,20,.88)"; ctx.strokeText(text, ...free);
        ctx.fillStyle = fill; ctx.fillText(text, ...free);
      };
      const caps = e.powers.filter((p) => p.capital).map((p) => [p.capital[0][L].replace(/ \(.*/, ""), ...cam.toScreen(p.capital[1], p.capital[2])]);
      const places = e.places.map(([n, x, y]) => [n[L], ...cam.toScreen(x, y)]), sites = e.sites.map((s) => [s, ...cam.toScreen(s[3], s[4])]);
      for (const [s, x, y] of [...sites].reverse()) {
        if (x < -9 || x > W + 9 || y < -9 || y > cam.h + 9) continue;
        ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fillStyle = "rgba(255,224,138,.26)"; ctx.fill(); // the glow
        ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 4.4, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 4.4, y); ctx.closePath();
        ctx.lineWidth = 2.4; ctx.strokeStyle = "rgba(20,16,10,.9)"; ctx.stroke();
        ctx.fillStyle = s[1] === open ? "#fff" : SITE; ctx.fill();
      }
      for (const [, x, y] of places) { ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.lineWidth = 2.6; ctx.strokeStyle = "rgba(14,14,20,.9)"; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.fill(); put.push([x - 5, y - 5, x + 5, y + 5]); }
      for (const [, x, y] of caps) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 9; ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
        ctx.closePath(); ctx.lineWidth = 3; ctx.strokeStyle = "rgba(14,14,20,.9)"; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.fill();
        put.push([x - 9, y - 9, x + 9, y + 9]);
      }
      const edicts = (e.edicts || []).map(([n, x, y, kind]) => [n[L], ...cam.toScreen(x, y), kind]);
      for (const [, x, y, kind] of edicts) { // Ashoka's words: a square for a rock, a tall bar for a pillar
        const [w, h] = kind === "pillar" ? [4, 13] : [8, 8];
        ctx.lineWidth = 2.6; ctx.strokeStyle = "rgba(14,14,20,.9)"; ctx.strokeRect(x - w / 2, y - h / 2, w, h); ctx.fillStyle = "#fff"; ctx.fillRect(x - w / 2, y - h / 2, w, h);
      }
      const small = W < 700, named = [...caps, ...places].map(([n]) => n);
      for (const p of e.powers) if (!p.quiet) write(drawn((p.short || p.name)[L].replace(/ \(.*/, "")), ...cam.toScreen(...p.at), small ? 14 : 18, "#ffefc2", { weight: 700, must: true });
      for (const [n, x, y] of caps) write(drawn(n), x, y, small ? 12 : 13.5, "#fff", { r: 12, weight: 700 });
      for (const [n, x, y] of places) write(drawn(n), x, y, small ? 11 : 12.5, "#f3ead6", { r: 8 });
      for (const [n, x, y] of edicts) if (!named.some((m) => m.includes(n))) write(drawn(n.replace(/ \(.*/, "")), x, y, small ? 10.5 : 11.5, "#fff", { r: 9 });
      for (const [s, x, y] of sites.slice(0, app.w.grid.R * cam.scale > 9 ? 200 : 6)) {
        const text = nameOf(s).replace(/ \(.*/, "");
        if (x > 0 && x < W && text.length < 34 && !named.some((n) => text.startsWith(n))) write(drawn(text), x, y, 11.5, SITE, { r: 9 });
      }
      ctx.restore();
    },
  });
  app.registerStaticLayer({
    id: "eras-hit", z: 1e3, draw() {},
    hit(x, y) {
      if (!showing()) return null;
      const near = era().sites.map((s) => [Math.hypot(s[3] - x, s[4] - y), s]).sort((a, b) => a[0] - b[0])[0];
      return near && near[0] * app.cam.scale < (isTouch() ? 16 : 9) ? near[1] : null;
    },
    tooltip: (s) => `<b>${esc(nameOf(s))}</b>${s[6] ? `<br>${esc(yearText(s[6]))}` : ""}`,
    click(s) { site(s); return true; },
  });
  /** A site's card: beside the panel, or in its place where there is no room for both. */
  async function site(s, fly = false) {
    const me = token;
    await app.openSite(s[0], s[1], { fly, focus: true });
    if (me !== token || !isOpen) return;
    app.ui.setMapLayers([]); // the card switched its layer on; the map shows the sites of this time alone
    document.body.classList.toggle("guide-more", innerWidth <= 1000);
    app.requestDraw();
  }
  const card = document.getElementById("site-card");
  if (card) new MutationObserver(() => { if (isOpen && card.hidden) document.body.classList.remove("guide-more"); }).observe(card, { attributes: true, attributeFilter: ["hidden"] });

  // --- what is pressed --------------------------------------------------------------------------------------------------
  el.addEventListener("click", (ev) => {
    const d = ev.target.closest("button")?.dataset;
    if (!d) return;
    if ("close" in d) close();
    else if (!eras) return;
    else if (d.go) choose(k + +d.go, { focus: true });
    else if (d.site) site(era().sites[+d.site], true);
    else if ("all" in d) { all = true; fill(); el.querySelectorAll("[data-site]")[FEW]?.focus(); }
  });
  strip.addEventListener("click", (ev) => { const b = ev.target.closest("[data-era]"); if (b) choose(+b.dataset.era); });
  strip.addEventListener("keydown", (ev) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
    if (!d || !eras[k + d]) return;
    ev.preventDefault(); ev.stopPropagation();
    choose(k + d);
    strip.children[k].focus({ preventScroll: true });
  });
  onWipe(el, (d) => { if (eras) choose(k + d); });

  // --- opening and closing ------------------------------------------------------------------------------------------------
  /** open() starts with the first era, or the one shown last; open("mauryas") shows that one. */
  async function open(id = "") {
    opened();
    if (!isOpen) {
      before = keepMap(app);
      isOpen = true;
      el.hidden = false;
      document.body.classList.add("guide-on", "eras-on");
    }
    app.clearSelection();
    app.siteCard.close();
    app.setLens(null, { remember: false });
    app.ui.setMapLayers([]);
    app.setShowResources(false);
    if (!app.state.lessonNames) { app.state.lessonNames = true; app.invalidate(); } // the names of today's cities and states step back
    const me = ++token;
    if (!eras) {
      wanted = id || "indus";
      el.innerHTML = `${shut}<h2>${title}</h2><p class="muted">${pick("Loading the eras…", "युग लोड हो रहे हैं…")}</p>`;
      const [d] = await Promise.all([app.loadData("eras").catch(() => null), css.sheet || new Promise((ok) => { css.onload = css.onerror = ok; setTimeout(ok, 3000); })]);
      if (me !== token || !isOpen) return;
      if (!d) return close(); // the page says what did not load
      eras = d.eras;
      strip.innerHTML = eras.map((e, i) => `<button type="button" data-era="${i}"><small>${esc(e.when[L])}</small><b>${esc(e.name[L])}</b></button>`).join("");
    }
    wanted = null;
    strip.hidden = false;
    const i = eras.findIndex((e) => e.id === id);
    choose(i < 0 ? k : i, { focus: true });
    frame();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false; wanted = null;
    token++;
    if (el.contains(document.activeElement) || strip.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = strip.hidden = true;
    document.body.classList.remove("guide-on", "eras-on", "guide-more");
    app.state.lessonNames = false;
    app.invalidate();
    before();
    app.requestDraw();
  }
  const address = () => (!isOpen ? null : wanted || era().id);
  app.hash.register("era", {
    get: address,
    set(v) {
      if (!v) { if (address()) close(); return; }
      if (v === address()) return;
      app.extensions ? open(v) : app.on("extensions", () => { open(v); });
    },
  });
  return { open, close, get isOpen() { return isOpen; }, get now() { return isOpen && eras ? era().id : null; } };
}
