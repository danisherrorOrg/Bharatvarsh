// A white outline map to print for a class: India with its states, or one state with its districts; with the names or blank to
// fill in, with or without the big rivers, whose numbers have a key at the foot (which can be left off for the class).
import { esc } from "../../format.js";
import { pick, placeName } from "../../i18n/index.js";
import { printPage } from "../../ui/brief.js";
import { outlineMap, printable, riverMap } from "./printModel.js";
import { bigRivers } from "./quizModel.js";

export function setup(app, { opened }) {
  let el = null;
  const w = app.w, { states, owner } = w.raw, g = w.grid;
  const show = { names: true, rivers: false, only: false, key: true }; // only: the rivers alone, without borders and names inside
  let state = null; // an index into world.json states, or null: India
  let rivers = null; // {india, state}: the long rivers, once asked for (5 MB)

  /** The page's own content, for `state` and the rivers if they are on. */
  function page() {
    const m = outlineMap(w, state), only = show.only && rivers;
    if (only) { m.borders = ""; m.places = []; m.left = []; }
    // The size of the marks: a state is drawn larger than India, so its marks are fewer km; at 0.56 the circles of two hexes side by side still fit.
    const k = state == null ? 1 : Math.max(0.16, Math.min(0.56, Math.max(m.box[2], m.box[3]) / 1800));
    const inside = (x, y) => { const c = g.cellAt(x, y); return c >= 0 && (state == null ? owner[c] >= 0 : owner[c] === state); };
    const course = (min) => riverMap(rivers[state == null ? "india" : "state"], inside, { taken: m.places, gap: 130 * k, min, max: state == null ? Infinity : 12 });
    let water = { path: "", marks: [] };
    if (show.rivers && rivers) {
      water = course(state == null ? 100 : 40);
      if (!water.marks.length) water = course(10); // Delhi has only a short stretch of the Yamuna
    }
    const px = (v) => (v * k).toFixed(1);
    const mark = (p, shape) => `<g>${shape}<text x="${p.x}" y="${(p.y + 11 * k).toFixed(1)}" font-size="${px(32)}">${p.number}</text></g>`;
    const text = (p) => (p.number != null ? mark(p, `<circle cx="${p.x}" cy="${p.y}" r="${px(26)}" fill="#fff" stroke="#333" stroke-width="${px(2)}"/>`)
      : `<text x="${p.x}" y="${p.y}" font-size="${p.cells > 120 ? 44 : 32}">${lines(placeName(p.name)).map((l, i, a) => `<tspan x="${p.x}" dy="${i ? "1.05em" : `${-0.5 * (a.length - 1) + 0.3}em`}">${esc(l)}</tspan>`).join("")}</text>`);
    const square = (p) => mark(p, `<rect x="${(p.x - 25 * k).toFixed(1)}" y="${(p.y - 25 * k).toFixed(1)}" width="${px(50)}" height="${px(50)}" fill="#e3f1fc" stroke="#1d5f9c" stroke-width="${px(3)}"/>`);
    const numbered = m.places.filter((p) => p.number != null), name = state == null ? null : placeName(states[state].name);
    const key = (title, cls, list) => (list.length ? `<section class="pm-key ${cls}"><h2>${title}</h2><ol>${list.map((p) => `<li>${esc(placeName(p.name))}</li>`).join("")}</ol></section>` : "");
    return `<header><h1>${only ? pick(`${name == null ? "India" : esc(name)}: rivers`, `${name == null ? "भारत" : esc(name)}: नदियां`) : name == null ? pick("India: states and union territories", "भारत: राज्य और केंद्र शासित प्रदेश") : pick(`${esc(name)}: districts`, `${esc(name)}: ज़िले`)}</h1>
        <p class="pm-fill">${["Name: ______________________", "Class: __________", "Date: __________"].map((t, i) => `<span>${pick(t, ["नाम: ______________________", "कक्षा: __________", "तारीख: __________"][i])}</span>`).join(" ")}</p></header>
      <svg viewBox="${m.box.map((v) => v.toFixed(0)).join(" ")}" style="--k:${k.toFixed(3)}" role="img" aria-label="${name == null ? pick("Outline map of India", "भारत का रेखा मानचित्र") : pick(`Outline map of ${esc(name)}`, `${esc(name)} का रेखा मानचित्र`)}">
        <path class="pm-rivers" d="${water.path}"/><path class="pm-borders" d="${m.borders}"/><path class="pm-outline" d="${m.outline}"/>
        <g class="pm-names">${m.places.map(text).join("")}</g><g class="pm-rivers-n">${water.marks.map(square).join("")}</g></svg>
      ${key(state == null ? pick("Small states and territories (circles)", "छोटे राज्य और केंद्र शासित प्रदेश (गोले)") : pick("Districts (circles)", "ज़िले (गोले)"), "pm-names", numbered)}
      ${key(pick("Rivers (squares)", "नदियां (चौकोर)"), "pm-rivers-n", water.marks)}
      ${show.rivers && rivers && !water.marks.length ? `<p class="pm-none">${pick(`${esc(name)} has no river long enough for this map.`, `${esc(name)} में इस नक्शे के लायक कोई लंबी नदी नहीं है।`)}</p>` : ""}
      <footer>${m.left.length ? `<p>${pick("Too small for this map:", "इस नक्शे के लिए बहुत छोटे:")} ${m.left.map((n) => esc(placeName(n))).join(", ")}.</p>` : ""}<p>${
        state == null ? pick("India's official boundary, drawn on hexagons 32 km across; borders of 2021. Very small territories are not to scale or are left out.",
          "भारत की आधिकारिक सीमा, 32 किमी चौड़े षट्भुजों पर; 2021 की सीमाएं। बहुत छोटे क्षेत्र पैमाने पर नहीं हैं या छूट गए हैं।")
          : pick("Drawn on hexagons 32 km across, so the borders are rough; districts of 2021.", "32 किमी चौड़े षट्भुजों पर बना है, इसलिए सीमाएं मोटी हैं; 2021 के ज़िले।")}
        Bharatvarsh. geoBoundaries (CC BY 2.5 India), Natural Earth, © OpenStreetMap contributors.</p></footer>`;
  }

  function open() {
    opened();
    const check = (id, label) => `<label><input type="checkbox" data-show="${id}"${show[id] ? " checked" : ""}> ${label}</label>`;
    // The state whose card is open is the likely one.
    state = printable(w).includes(app.state.selectedState) ? app.state.selectedState : null;
    show.names = show.key = true;
    show.rivers = show.only = false;
    const list = printable(w).map((i) => [placeName(states[i].name), i]).sort((a, b) => a[0].localeCompare(b[0]));
    el = printPage(pick("Map to print", "छापने का नक्शा"), `<article class="br-page pm-page"></article>`,
      `<select aria-label="${pick("What to print", "क्या छापना है")}"><option value="">${pick("India", "भारत")}</option>${list.map(([n, i]) => `<option value="${i}"${i === state ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>`
      + check("names", pick("Names", "नाम")) + check("rivers", pick("Rivers", "नदियां")) + check("only", pick("Rivers only", "केवल नदियां")) + check("key", pick("Answers", "उत्तर")));
    const art = el.querySelector(".pm-page");
    const draw = () => {
      art.innerHTML = page();
      for (const id of ["names", "key"]) art.classList.toggle(`no-${id}`, !show[id]);
    };
    draw();
    el.querySelector("select").onchange = (e) => { state = e.target.value === "" ? null : +e.target.value; draw(); };
    el.querySelectorAll("[data-show]").forEach((c) => {
      c.onchange = async () => {
        show[c.dataset.show] = c.checked;
        // The rivers alone need the rivers; without them, or with the names wanted, they are not alone.
        if (c.dataset.show === "only") { if (c.checked) show.rivers = true; show.names = !c.checked; }
        else if (c.dataset.show === "rivers" ? !c.checked : c.dataset.show === "names" && c.checked) { if (show.only) show.names = true; show.only = false; }
        if (show.rivers && c.checked && !rivers) {
          // From the same file as the map's own rivers.
          const file = await app.loadData("waters");
          if (file) rivers = { india: bigRivers(file), state: bigRivers(file, 60) }; // a state's own rivers are shorter: the Periyar, the Pamba
          else { if (show.only) show.names = true; show.rivers = show.only = false; app.ui.toast?.(pick("The rivers could not be loaded. Try again.", "नदियां लोड नहीं हुईं। फिर कोशिश करें।")); }
        }
        el.querySelectorAll("[data-show]").forEach((x) => { x.checked = show[x.dataset.show]; });
        draw();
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
