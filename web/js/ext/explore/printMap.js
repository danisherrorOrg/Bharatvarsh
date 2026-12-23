// A white outline map of India to print for a class: with the states' names, or blank to fill in; with or without the big rivers.
import { esc } from "../../format.js";
import { pick, placeName } from "../../i18n/index.js";
import { printPage } from "../../ui/brief.js";
import { outlineMap } from "./printModel.js";
import { bigRivers } from "./quizModel.js";

export function setup(app, { opened }) {
  let el = null;
  function open() {
    opened();
    const w = app.w, m = outlineMap(w), g = w.grid;
    // Only the stretches inside India: the page shows no other country.
    const inIndia = (line) => {
      let d = "", pen = false, last = null;
      line.forEach(([x, y], k) => {
        if (last && k < line.length - 1 && Math.hypot(x - last[0], y - last[1]) < 4) return; // km: finer than the paper shows
        last = [x, y];
        const c = g.cellAt(x, y), inside = c >= 0 && w.raw.owner[c] >= 0;
        if (inside) d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
        pen = inside;
      });
      return d;
    };
    const text = (p) => (p.number != null ? `<g><circle cx="${p.x}" cy="${p.y}" r="26" fill="#fff" stroke="#333" stroke-width="2"/><text x="${p.x}" y="${p.y + 11}" font-size="32">${p.number}</text></g>`
      : `<text x="${p.x}" y="${p.y}" font-size="${p.cells > 120 ? 44 : 32}">${lines(placeName(p.name)).map((l, i, a) => `<tspan x="${p.x}" dy="${i ? "1.05em" : `${-0.5 * (a.length - 1) + 0.3}em`}">${esc(l)}</tspan>`).join("")}</text>`);
    const check = (id, label, on) => `<label><input type="checkbox" data-show="${id}"${on ? " checked" : ""}> ${label}</label>`;
    el = printPage(pick("Map to print", "छापने का नक्शा"), `<article class="br-page pm-page no-rivers"><header><h1>${pick("India: states and union territories", "भारत: राज्य और केंद्र शासित प्रदेश")}</h1>
        <p class="pm-fill">${pick("Name: ______________________    Class: __________    Date: __________", "नाम: ______________________    कक्षा: __________    तारीख: __________")}</p></header>
      <svg viewBox="${m.box.map((v) => v.toFixed(0)).join(" ")}" role="img" aria-label="${pick("Outline map of India", "भारत का रेखा मानचित्र")}">
        <path class="pm-rivers" d=""/><path class="pm-borders" d="${m.borders}"/><path class="pm-outline" d="${m.outline}"/>
        <g class="pm-names">${m.places.map(text).join("")}</g></svg>
      <ol class="pm-names pm-key">${m.places.filter((p) => p.number != null).map((p) => `<li>${esc(placeName(p.name))}</li>`).join("")}</ol>
      <footer><p>${pick("India's official boundary, drawn on hexagons 32 km across; borders of 2021. Very small territories are not to scale or are left out.",
        "भारत की आधिकारिक सीमा, 32 किमी चौड़े षट्भुजों पर; 2021 की सीमाएं। बहुत छोटे क्षेत्र पैमाने पर नहीं हैं या छूट गए हैं।")}
        Bharatvarsh. geoBoundaries (CC BY 2.5 India), Natural Earth, © OpenStreetMap contributors.</p></footer></article>`,
      check("names", pick("Names", "नाम"), true) + check("rivers", pick("Rivers", "नदियां"), false));
    const page = el.querySelector(".pm-page");
    el.querySelectorAll("[data-show]").forEach((c) => {
      c.onchange = async () => {
        page.classList.toggle(`no-${c.dataset.show}`, !c.checked);
        const line = page.querySelector(".pm-rivers");
        if (c.dataset.show !== "rivers" || !c.checked || line.getAttribute("d")) return;
        // The rivers of 500 km and more, from the same file as the map's own (5 MB: only when asked for).
        const file = await app.loadData("waters");
        if (file) line.setAttribute("d", bigRivers(file).flatMap((r) => r.parts.map(inIndia)).join(""));
        else { c.checked = false; page.classList.add("no-rivers"); app.ui.toast?.(pick("The rivers could not be loaded. Try again.", "नदियां लोड नहीं हुईं। फिर कोशिश करें।")); }
      };
    });
  }
  return { open, close: () => el?.querySelector("[data-close]")?.click(), get isOpen() { return Boolean(el?.isConnected); } };
}

/** A long name on two lines. */
function lines(name) {
  const words = name.split(" ");
  if (words.length < 2) return [name];
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(" "), words.slice(half).join(" ")];
}
