// "Find the animals": a page for children. Big pictures to press; the map then shows where that animal has been seen,
// and the parks where it has been seen can be visited. Everything on it is counted from nature.json (GBIF records).
import { esc, int } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { pick, placeName } from "../../i18n/index.js";

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel guide kids";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Find the animals");
  el.setAttribute("aria-live", "polite");
  document.body.appendChild(el);
  let isOpen = false, animals = [], parks = new Map();
  const head = `<button type="button" class="icon-btn sc-close" data-close aria-label="Close (Esc)">${icon("close", "✕", { size: 12 })}</button>`;

  function menu() {
    app.pickers?.animal?.(null);
    el.innerHTML = `${head}<h2>${pick("Find the animals", "जानवर खोजें")}</h2><p>${pick("Press an animal. The map shows where people have seen it.", "कोई जानवर चुनें। नक्शा दिखाएगा कि लोगों ने उसे कहां देखा है।")}</p>
      <div class="kd-grid">${animals.map((a) => `<button type="button" data-animal="${esc(a.id)}"><span aria-hidden="true">${a.sign}</span>${esc(placeName(a.name))}</button>`).join("")}</div>`;
    el.querySelector("[data-animal]")?.focus({ preventScroll: true });
  }
  async function show(id) {
    const a = animals.find((x) => x.id === id), list = parks.get(id) || [];
    app.home();
    await app.pickers?.animal?.(id);
    if (!isOpen) return;
    const n = list.length, name = esc(placeName(a.name));
    el.innerHTML = `${head}<h2><span aria-hidden="true">${a.sign}</span> ${name}</h2>
      <p>${n ? pick(`People have seen it in ${int(n)} parks and sanctuaries of India. The dots on the map are the places.`, `लोगों ने इसे भारत के ${int(n)} उद्यानों और अभयारण्यों में देखा है। नक्शे के बिंदु वही जगहें हैं।`)
        : pick("No park on this map has a record of it, but the dots show where people have seen it.", "इस नक्शे के किसी उद्यान में इसका रिकॉर्ड नहीं है, पर बिंदु दिखाते हैं कि लोगों ने इसे कहां देखा।")}</p>
      ${n ? `<p><b>${pick("Fly to a park:", "किसी उद्यान पर चलें:")}</b></p>${list.slice(0, 6).map((p, i) => `<button type="button" class="wl-step" data-park="${i}"><span><b>${esc(placeName(p.name))}</b></span></button>`).join("")}` : ""}
      <div class="sc-row"><button type="button" class="btn" data-menu>${pick("Another animal", "दूसरा जानवर")}</button></div>
      <p class="muted">${pick("From sightings people reported since 2000 (GBIF). An animal can live where nobody has reported it.", "2000 से लोगों की दी गई सूचनाओं से (GBIF)। जहां किसी ने सूचना नहीं दी, वहां भी जानवर हो सकता है।")}</p>`;
    el.dataset.animal = id;
    el.querySelector("[data-menu]").focus({ preventScroll: true });
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) close();
    else if ("menu" in b.dataset) menu();
    else if (b.dataset.animal) show(b.dataset.animal);
    else if (b.dataset.park) { const p = parks.get(el.dataset.animal)[+b.dataset.park]; app.fitBounds(p.x - 130, p.y - 130, p.x + 130, p.y + 130); }
  });
  async function open() {
    opened();
    if (isOpen) return;
    isOpen = true;
    app.setMode(null);
    app.clearSelection();
    app.siteCard?.close();
    el.innerHTML = `${head}<p>${pick("Loading…", "लोड हो रहा है…")}</p>`;
    el.hidden = false;
    document.body.classList.add("guide-on");
    const d = await app.loadData("nature");
    if (!isOpen) return;
    if (!d) { el.innerHTML = `${head}<p>${pick("The animals could not be loaded. Try again.", "जानवर लोड नहीं हुए। फिर कोशिश करें।")}</p>`; return; }
    animals = d.animals;
    const at = Object.fromEntries(d.area_columns.map((c, i) => [c, i]));
    parks = new Map(animals.map((a) => [a.id, d.areas.filter((r) => r[at.animals].includes(a.id)).map((r) => ({ name: r[at.name], x: r[at.x], y: r[at.y] }))])); // largest first
    menu();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    app.pickers?.animal?.(null);
    document.body.classList.remove("guide-on");
  }
  return { open, close, get isOpen() { return isOpen; } };
}
