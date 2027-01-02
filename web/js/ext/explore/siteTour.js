// "Show me around": six short steps that point at the controls themselves and ask the visitor to try each one. Nothing has to be done: Next always
// works. What was tried is noticed (did), and the step says so. It stands apart from the guided stories, which are about India, not about the site.
import { pick } from "../../i18n/index.js";
import { refocus } from "../../ui/infoPanel.js";
import { closeButton, isTouch } from "./touch.js";
import { keepMap } from "./showStep.js";

const finger = isTouch();
const $ = (s) => document.querySelector(s);
const seen = (s) => { const e = $(s); return Boolean(e && !e.hidden && e.getClientRects().length); };

// on: what the ring goes round; start(app) → what did(app, then) compares with; low: the control is at the foot of a phone, so the card goes to its head
const STEPS = [
  { t: pick("Move the map", "नक्शा खिसकाएं"), low: false,
    text: finger ? pick("Drag with one finger. Pinch with two fingers to go closer: fields, forests and towns appear.", "एक उंगली से खिसकाएं। पास जाने के लिए दो उंगलियां फैलाएं: खेत, जंगल और शहर दिखने लगते हैं।")
      : pick("Drag it with the mouse. Scroll to go closer: fields, forests and towns appear.", "माउस से खिसकाएं। पास जाने के लिए स्क्रोल करें: खेत, जंगल और शहर दिखने लगते हैं।"),
    ask: pick("Try it now.", "अभी करके देखें।"),
    start: (app) => [app.cam.x, app.cam.y, app.cam.scale], did: (app, [x, y, s]) => !app.cam.flight && (Math.hypot(app.cam.x - x, app.cam.y - y) * s > 30 || Math.abs(app.cam.scale / s - 1) > 0.08) },
  { t: finger ? pick("Tap anything", "किसी भी चीज़ को छुएं") : pick("Click anything", "किसी भी चीज़ पर क्लिक करें"), low: true,
    text: pick("A city, a temple, a mine, or just a piece of land. A card opens with its facts and figures.", "कोई शहर, मंदिर, खदान, या बस ज़मीन का एक टुकड़ा। उसके तथ्यों और आंकड़ों का कार्ड खुलता है।"),
    ask: finger ? pick("Tap a city's name.", "किसी शहर के नाम को छुएं।") : pick("Click a city's name.", "किसी शहर के नाम पर क्लिक करें।"),
    did: (app) => app.siteCard.isOpen || Boolean(app.state.selectedCity) || app.state.selectedState != null },
  { t: pick("Find a place", "जगह खोजें"), on: ".search",
    text: pick("Type any name, in English or in Hindi: a village fort, a river, your own district.", "कोई भी नाम लिखें, हिंदी या अंग्रेज़ी में: कोई क़िला, नदी, या आपका अपना ज़िला।"),
    ask: pick("Try “Taj Mahal”.", "“ताजमहल” लिखकर देखें।"), did: (app) => seen("#search-results") || app.siteCard.isOpen },
  { t: pick("Colour the map", "नक्शे को रंगें"), on: "#lens-dock", low: true,
    text: pick("A lens colours the whole map by one subject: literacy, rain, crops, religion. “Lenses” has all of them.", "लेंस पूरे नक्शे को एक विषय से रंगता है: साक्षरता, बारिश, फ़सलें, धर्म। “लेंस” में सब हैं।"),
    ask: pick("Press “Literacy”.", "“साक्षरता” दबाएं।"), did: (app) => Boolean(app.state.lens) },
  { t: pick("Put things on it", "नक्शे पर चीज़ें रखें"), on: "#btn-maplayers", low: true,
    text: pick("“Layers” switches on mountains, rivers, temples, railway stations, wildlife and more.", "“परतें” से पहाड़, नदियां, मंदिर, रेलवे स्टेशन, वन्यजीव और बहुत कुछ दिखता है।"),
    ask: pick("Open it and switch one on.", "इसे खोलकर एक चीज़ चालू करें।"), did: (app) => app.ui.mapToggles().some((t) => t.on) },
  { t: pick("Where to next?", "अब कहां?"), on: "#btn-explore", last: true,
    text: pick("Stories, games, city pictures and more are always under “Explore”, and lessons under “Study”. The star at the top brings back the whole map.", "कहानियां, खेल, शहरों के चित्र और बहुत कुछ हमेशा “खोजबीन” में है, और पाठ “पढ़ाई” में। ऊपर का तारा पूरा नक्शा वापस लाता है।") },
];
export const TOUR_LENGTH = STEPS.length;

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel tour";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("Show me around", "साइट की सैर"));
  const ring = document.createElement("div");
  ring.className = "tour-ring";
  ring.hidden = true;
  document.body.append(ring, el);
  const shut = closeButton(["End the tour", "सैर ख़त्म करें"]);
  let isOpen = false, k = 0, then = null, done = false, timer = 0, restore = null;

  /** The map as it was at the start of the tour, with nothing open. */
  function clean() {
    app.ui.closeMenus?.();
    app.siteCard.close();
    app.clearSelection();
    app.setLens(null, { remember: false });
    app.ui.setMapLayers([]);
  }
  function step(i) {
    k = Math.max(0, Math.min(STEPS.length - 1, i));
    const s = STEPS[k];
    clean();
    done = false;
    const btn = (attrs, text, cls = "btn") => `<button type="button" class="${cls}" ${attrs}>${text}</button>`;
    el.innerHTML = `${shut}<div class="gd-kind">${pick("Show me around", "साइट की सैर")} · ${k + 1} / ${STEPS.length}</div><h2 tabindex="-1">${s.t}</h2><p>${s.text}</p>
      ${s.ask ? `<p class="tour-ask" role="status">${s.ask}</p>` : ""}
      ${s.last ? `<div class="wl-pair">${[["stories", pick("Follow a story", "कहानी के साथ चलें")], ["citymaps", pick("Illustrated city maps", "चित्रों वाले शहर के नक्शे")], ["games", pick("Play", "खेलें")], ["study", pick("Study", "पढ़ाई")]].map(([id, t]) => btn(`data-open="${id}"`, t)).join("")}</div>` : ""}
      <div class="sc-row gd-nav">${k ? btn('data-go="-1"', pick("Back", "पीछे")) : ""}${s.last ? btn("data-close", pick("Look around by myself", "बाक़ी ख़ुद देखें"), "btn st-main") : btn('data-go="1"', pick("Next", "आगे"), "btn st-main")}</div>`;
    el.classList.toggle("high", Boolean(s.low));
    app.home();
    setTimeout(() => { then = s.start?.(app) ?? null; }, 900); // when the map has come home
    place();
    el.querySelector("h2").focus({ preventScroll: true });
  }
  /** The ring round the control; and has it been tried? */
  function place() {
    const s = STEPS[k], busy = ["#lens-picker", "#map-layers-pop", "#search-results"].some(seen), on = s.on && !done && !busy ? $(s.on) : null, r = on?.getBoundingClientRect();
    ring.hidden = !r?.width;
    if (r?.width) { // inside the window, also round a bar that fills it
      const x0 = Math.max(0, r.left - 5), y0 = Math.max(0, r.top - 5), x1 = Math.min(innerWidth, r.right + 5), y1 = Math.min(innerHeight, r.bottom + 5);
      Object.assign(ring.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
    }
    if (done || !s.did || (s.start && !then) || !s.did(app, then)) return;
    done = true;
    ring.hidden = true;
    const ask = el.querySelector(".tour-ask");
    ask.classList.add("good");
    ask.innerHTML = `<span aria-hidden="true">✓</span> ${pick("That's it.", "बहुत बढ़िया।")}`;
  }

  el.addEventListener("click", (e) => {
    const d = e.target.closest("button")?.dataset;
    if (!d) return;
    if ("close" in d) close();
    else if (d.go) step(k + +d.go);
    else if (d.open) { close(true); app.explore[d.open].open(); }
  });
  el.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d && STEPS[k + d]) { e.preventDefault(); step(k + d); }
  });
  app.on("mode", ({ name }) => { if (name) close(true); });

  function open() {
    if (isOpen) return step(0);
    opened();
    restore = keepMap(app);
    isOpen = true;
    el.hidden = false;
    document.body.classList.add("tour-on");
    timer = setInterval(place, 250);
    step(0);
  }
  /** moved: something else opens in its place, and takes the focus. */
  function close(moved = false) {
    if (!isOpen) return;
    isOpen = false;
    clearInterval(timer);
    const had = el.contains(document.activeElement);
    el.hidden = ring.hidden = true;
    document.body.classList.remove("tour-on");
    clean();
    restore();
    if (had && !moved) refocus(null);
  }
  return { open, close, get isOpen() { return isOpen; } };
}
