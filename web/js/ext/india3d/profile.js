// The height profile of a cut across India, under the model: km along against metres, with the landforms and the rivers it crosses.
// Moving along it (pointer, or the arrow keys: it is a slider) tells the height and moves the marker on the model.
import { lang, pick } from "../../i18n/index.js";
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { heightColor } from "./content.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), M = () => pick("m", "मी"), KM = () => pick("km", "किमी");
const sans = "-apple-system, 'Segoe UI', system-ui, 'Noto Sans Devanagari', sans-serif";

/** box: the panel; onMove(i | null): the point of the line under the hand; onClose(). */
export function createProfile(box, { onMove, onClose }) {
  let o = null, at = null, scale = null;
  box.innerHTML = `<div class="i3-cut-head"><b></b><span class="i3-read" aria-hidden="true"></span><button type="button" class="icon-btn" aria-label="${pick("Close the cut", "काट बंद करें")}">${icon("close", "✕", { size: 11 })}</button></div>
    <canvas tabindex="0" role="slider" aria-label="${pick("Along the cut. Arrow keys move the marker.", "काट के साथ-साथ। तीर वाली कुंजियों से निशान खिसकाएं।")}"></canvas><p class="i3-cut-text"></p>`;
  const canvas = box.querySelector("canvas"), g = canvas.getContext("2d"), read = box.querySelector(".i3-read");
  box.querySelector("button").onclick = onClose;

  function draw() {
    if (!o || box.hidden) return;
    const W = canvas.clientWidth, H = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), big = document.documentElement.classList.contains("big-text") ? 1.2 : 1, f = Math.round(11.5 * big);
    if (!W || !H) return;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { line } = o, all = line.at(-1).km, most = Math.max(...line.map((p) => p.h ?? 0)), step = most > 4000 ? 2000 : most > 1500 ? 1000 : most > 600 ? 500 : 100, top = Math.ceil((most * 1.02) / step) * step;
    const l = 54 * big, r = 12, t = 47 * big, b = 20 * big, x = (km) => l + ((W - l - r) * km) / all, y = (m) => H - b - ((H - t - b) * m) / top;
    scale = { l, r, all, W };
    g.font = `${f}px ${sans}`;
    g.textBaseline = "middle";
    g.textAlign = "right";
    g.lineWidth = 1;
    for (let m = 0; m <= top; m += step) {
      g.strokeStyle = m ? "rgba(233,214,170,.16)" : "rgba(233,214,170,.5)";
      g.beginPath(); g.moveTo(l, y(m)); g.lineTo(W - r, y(m)); g.stroke();
      g.fillStyle = "#cdbf9d";
      g.fillText(m === top ? `${int(m)} ${M()}` : int(m), l - 6, y(m));
    }
    // The ground: each step in the colour of its height, as on the model.
    for (let i = 0; i + 1 < line.length; i++) {
      const p = line[i], q = line[i + 1];
      if (p.h == null || q.h == null) continue;
      const c = heightColor((p.h + q.h) / 2).map(Math.round), x1 = x(p.km), x2 = x(q.km) + 0.6, grad = g.createLinearGradient(0, y(Math.max(p.h, q.h)), 0, y(0));
      grad.addColorStop(0, `rgb(${c})`);
      grad.addColorStop(1, `rgba(${c.map((v) => Math.round(v * 0.55))},.92)`);
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(x1, y(0)); g.lineTo(x1, y(p.h)); g.lineTo(x2, y(q.h)); g.lineTo(x2, y(0)); g.fill();
    }
    g.beginPath();
    line.forEach((p, i) => { if (p.h != null) (i && line[i - 1].h != null ? g.lineTo(x(p.km), y(p.h)) : g.moveTo(x(p.km), y(p.h))); });
    g.strokeStyle = "#fff0cc";
    g.lineWidth = 1.5;
    g.stroke();
    // Distances
    const kms = [100, 200, 250, 500, 1000].find((s) => ((W - l - r) * s) / all > 62 * big) || 1000;
    g.fillStyle = "#cdbf9d";
    for (let km = 0; km <= all; km += kms) { const end = x(km) > W - 40 * big; if (end && x(all) - x(km) < 30) continue; g.textAlign = km ? (end ? "right" : "center") : "left"; g.fillText(`${int(km)} ${KM()}`, x(km), H - b / 2); }
    // Names: rows above the ground; a name with no room is left out, the landforms before the rivers, the long rivers before the short.
    const put = [];
    const place = (text, i, rows, color, tick) => {
      const w = g.measureText(text).width / 2 + 5, X = x(line[i].km), c = clamp(X, l + w - 4, W - r - w + 4);
      for (const row of rows) {
        if (put.some((q) => q[2] === row && c - w < q[1] && c + w > q[0])) continue;
        put.push([c - w, c + w, row]);
        g.beginPath(); g.moveTo(X, row + f * 0.75); g.lineTo(X, y(line[i].h ?? 0) - 2);
        g.strokeStyle = tick; g.lineWidth = 1; g.stroke();
        g.fillStyle = color; g.textAlign = "center"; g.fillText(text, c, row);
        return;
      }
    };
    g.font = `600 ${f}px ${sans}`;
    for (const n of [...o.names].sort((a, b) => b.big - a.big)) place(n.text, n.i, [f * 0.8, f * 2.1], "#fff3d6", "rgba(255,240,208,.4)");
    g.font = `${f}px ${sans}`;
    for (const n of [...o.rivers].sort((a, b) => b.big - a.big)) place(n.text, n.i, [f * 3.4], "#8fd0f5", "rgba(120,196,240,.55)");
    if (at != null && line[at].h != null) {
      const X = x(line[at].km), Y = y(line[at].h);
      g.beginPath(); g.moveTo(X, t - 4); g.lineTo(X, H - b); g.strokeStyle = "#ffd98a"; g.lineWidth = 1.4; g.stroke();
      g.beginPath(); g.arc(X, Y, 4.5, 0, 7); g.fillStyle = "#ffd98a"; g.fill(); g.strokeStyle = "#1a120b"; g.stroke();
    }
    // How much steeper the drawing is than the land: px per metre up against px per metre along.
    const tall = Math.round((((H - t - b) / top) * 1000) / ((W - l - r) / all) / 5) * 5;
    box.querySelector(".i3-cut-text").innerHTML = `${esc(o.text)} <span class="muted">${pick(`Heights in this drawing are about ${tall} times too tall.`, `इस चित्र में ऊंचाइयां लगभग ${tall} गुना बढ़ाकर हैं।`)}</span>`;
  }
  function go(i) {
    const { line } = o;
    at = i == null ? null : clamp(i, 0, line.length - 1);
    const p = at == null ? null : line[at], said = !p ? pick("Move along the profile", "रेखा पर चलकर देखें") : p.h == null ? `${int(Math.round(p.km))} ${KM()}: ${pick("outside India or at sea", "भारत के बाहर या समुद्र")}` : `${int(Math.round(p.km))} ${KM()} · ${int(Math.round(p.h))} ${M()}`;
    read.textContent = said;
    canvas.setAttribute("aria-valuenow", String(at ?? 0));
    canvas.setAttribute("aria-valuetext", said);
    onMove(at);
    draw();
  }
  const along = (e) => { if (!scale || !o) return; const km = ((e.clientX - canvas.getBoundingClientRect().left - scale.l) / (scale.W - scale.l - scale.r)) * scale.all; let k = 0; o.line.forEach((p, i) => { if (Math.abs(p.km - km) < Math.abs(o.line[k].km - km)) k = i; }); go(k); };
  canvas.addEventListener("pointermove", along);
  canvas.addEventListener("pointerdown", (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer made by a test */ } along(e); });
  canvas.addEventListener("keydown", (e) => {
    const n = o.line.length, step = { ArrowLeft: -3, ArrowDown: -3, ArrowRight: 3, ArrowUp: 3, PageUp: 25, PageDown: -25, Home: -n, End: n }[e.key];
    if (step) { e.preventDefault(); go((at ?? 0) + (at == null && step > 0 ? 0 : step)); }
  });
  new ResizeObserver(draw).observe(canvas);
  return {
    /** next: {title, text, line, rivers: [{i, text, big}], names: [{i, text, big}]} */
    show(next) {
      o = next;
      box.querySelector("b").textContent = o.title;
      box.querySelector(".i3-cut-text").textContent = o.text;
      canvas.setAttribute("aria-valuemin", "0");
      canvas.setAttribute("aria-valuemax", String(o.line.length - 1));
      canvas.lang = lang();
      go(null);
    },
    draw,
  };
}
