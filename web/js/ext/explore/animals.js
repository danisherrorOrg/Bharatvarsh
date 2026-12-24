// "Find the animals": a page for children. Big pictures to press; the map then shows where that animal has been seen,
// and the parks where it has been seen can be visited. Everything on it is counted from nature.json (GBIF records).
import { esc, int } from "../../format.js";
import { refocus } from "../../ui/infoPanel.js";
import { pick, placeName, placeOf } from "../../i18n/index.js";
import { HOMES } from "../nature/homes.js";
import { FACTS, STATUS } from "./animalFacts.js";
import { mergeParks } from "./animalParks.js";
import { closeButton, frameBox, frameIndia } from "./touch.js";

const FIRST = 6; // the parks shown before "all of them" is asked for
const CORNER_KM = 700; // sightings within so small a part of India are shown close up

export function setup(app, { opened }) {
  const el = document.createElement("section");
  el.className = "panel guide kids";
  el.hidden = true;
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", "Find the animals");
  el.setAttribute("aria-live", "polite");
  document.body.appendChild(el);
  let isOpen = false, animals = [], parks = new Map(), homes = new Map(), shown = [], animal = null; // animal: the one whose dots are on the map
  const head = closeButton(["Close", "बंद करें"]);

  function menu() {
    app.pickers?.animal?.(null);
    if (animal) frameIndia(app, el);
    animal = app.state.onClick = null;
    el.classList.remove("one");
    delete el.dataset.animal;
    el.innerHTML = `${head}<h2>${pick("Find the animals", "जानवर खोजें")}</h2><p>${pick("Press an animal. The map shows where people have seen it.", "कोई जानवर चुनें। नक्शा दिखाएगा कि लोगों ने उसे कहां देखा है।")}</p>
      <div class="kd-grid">${animals.map((a) => `<button type="button" data-animal="${esc(a.id)}"><span aria-hidden="true">${a.sign}</span>${esc(placeName(a.name))}</button>`).join("")}</div>`;
    el.querySelector("[data-animal]")?.focus({ preventScroll: true });
  }
  async function show(id) {
    const a = animals.find((x) => x.id === id), list = parks.get(id) || [], home = homes.get(id) || [];
    await app.pickers?.animal?.(id);
    if (!isOpen) return;
    animal = a;
    app.state.onClick = onClick; // the dots stay while the card speaks of them, whatever is tapped
    const known = home.filter((p) => !list.some((q) => q.name === p.name));
    const n = list.length, more = n > FIRST + 1 ? n - FIRST : 0, name = esc(placeName(a.name));
    shown = [...list, ...known];
    const chips = (l, rest = 0) => `<div class="kd-parks">${l.map((p, i) => `<button type="button" class="chip" data-park="${shown.indexOf(p)}"${rest && i >= l.length - rest ? " hidden" : ""}>${esc(placeOf(p.id, p.name))}</button>`).join("")}${
      rest ? `<button type="button" class="chip kd-more" data-all>${pick(`and ${int(rest)} more`, `और ${int(rest)} देखें`)}</button>` : ""}</div>`;
    const f = FACTS[id], say = (pair) => pick(...pair);
    // On a phone the panel takes a small part of the screen from here on (.one): the map is what is looked at.
    el.classList.add("one");
    el.innerHTML = `${head}<h2><span aria-hidden="true">${a.sign}</span> ${name}</h2>
      ${f ? `<p>${say(f.fact)}</p><p class="kd-iucn ${f.iucn}">${say(STATUS[f.iucn])}. <span class="muted">(${pick("IUCN Red List", "IUCN लाल सूची")})</span></p>` : ""}
      <div class="kd-spot" role="status"></div>
      <div class="sc-row"><button type="button" class="btn" data-menu>${pick("Another animal", "दूसरा जानवर")}</button></div>
      ${n ? `<p><b>${pick("Fly to a park:", "किसी उद्यान पर चलें:")}</b></p>${chips(list, more)}` : ""}
      ${known.length ? `<p><b>${n ? pick("Also known for it, but with no sighting on this map:", "इसके लिए ये भी जाने जाते हैं, पर इस नक्शे पर यहां का रिकॉर्ड नहीं है:") : pick("Parks known for it:", "इसके लिए जाने जाने वाले उद्यान:")}</b></p>${chips(known)}` : ""}
      <p>${n ? pick(`People have seen it in ${int(n)} ${n === 1 ? "park or sanctuary" : "parks and sanctuaries"} of India. The dots on the map are the places.`, `लोगों ने इसे भारत के ${int(n)} उद्यानों और अभयारण्यों में देखा है। नक्शे के बिंदु वही जगहें हैं।`)
        : pick(`It is hard to see: only ${int(a.records)} sighting${a.records === 1 ? " is" : "s are"} on record here, outside the parks. The dots show where.`, `यह मुश्किल से दिखता है: यहां इसके केवल ${int(a.records)} रिकॉर्ड हैं, उद्यानों के बाहर। बिंदु वही जगहें दिखाते हैं।`)}</p>
      <p class="muted">${pick("From sightings people reported since 2000 (GBIF). An animal can live where nobody has reported it.", "2000 से लोगों की दी गई सूचनाओं से (GBIF)। जहां किसी ने सूचना नहीं दी, वहां भी जानवर हो सकता है।")}${
        f ? ` ${pick("The facts are from", "जानकारी यहां से:")} <a href="https://en.wikipedia.org/wiki/${f.wiki}" target="_blank" rel="noopener">${pick("Wikipedia", "विकिपीडिया")}</a>.` : ""}</p>`;
    el.scrollTop = 0;
    // An animal of one corner of India (the lion of Gir): go there, or a city's name covers its few dots.
    const xs = a.cells.map((c) => c[0]), ys = a.cells.map((c) => c[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (a.cells.length && Math.max(box[2] - box[0], box[3] - box[1]) < CORNER_KM) frameBox(app, el, [box[0] - 120, box[1] - 120, box[2] + 120, box[3] + 120], app.isMobile() ? {} : { padLeft: el.offsetWidth + 24 });
    else frameIndia(app, el);
    el.dataset.animal = id;
    el.querySelector("[data-menu]").focus({ preventScroll: true });
  }
  /** A tap on the map while an animal is shown: a dot tells its park (or its district), a park its name; anything else changes nothing. */
  function onClick({ x, y, pointerType }) {
    const near = (pointerType === "mouse" ? 14 : 24) / app.cam.scale, [mx, my] = app.cam.toWorld(x, y);
    const [dot] = animal.cells.map((c) => [Math.hypot(c[0] - mx, c[1] - my), c]).filter(([km]) => km <= near).sort((a, b) => a[0] - b[0]);
    const at = (px, py) => app.nature?.areasAt(px, py) || [];
    const inside = at(mx, my), here = dot ? at(dot[1][0], dot[1][1]) : [];
    // A dot stands for a square of about 20 km: the park of its middle, else the one tapped, else the nearest that has the animal.
    const close = dot ? (parks.get(animal.id) || []).map((p) => [Math.hypot(p.x - dot[1][0], p.y - dot[1][1]), p]).filter(([km]) => km <= 30).sort((a, b) => a[0] - b[0])[0]?.[1] : null;
    const park = [...here, ...inside].find((p) => p.animals.some((a) => a.id === animal.id)) || (dot ? close : inside[0]);
    if (!dot && !park) return;
    const c = app.w.grid.cellAt(...(dot ? dot[1] : [mx, my])), k = app.w.raw.county[c], o = app.w.raw.owner[c];
    const where = [app.w.raw.counties[k]?.name, app.w.raw.states[o]?.name].filter(Boolean).map((n) => esc(placeName(n))).join(", ");
    const seen = dot ? pick(`${int(dot[1][2])} sighting${dot[1][2] === 1 ? "" : "s"} at this dot.`, `इस बिंदु पर ${int(dot[1][2])} बार देखा गया।`) : "";
    const spot = el.querySelector(".kd-spot");
    spot.innerHTML = park ? `<p><b>${esc(placeOf(park.id, park.name))}</b>${where ? `<br>${where}` : ""}</p><p>${seen} <button type="button" class="chip" data-card="${esc(park.id)}">${pick("Open the park's card", "उद्यान का कार्ड खोलें")}</button></p>`
      : `<p><b>${where}</b><br>${seen} ${pick("Outside the parks.", "उद्यानों के बाहर।")}</p>`;
    el.scrollTop = Math.max(0, spot.offsetTop - 60);
    // On a wide screen the card has room beside this one.
    if (park && innerWidth > 1000) app.openSite("wildlife", park.id);
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if ("close" in b.dataset) close();
    else if ("menu" in b.dataset) menu();
    else if ("all" in b.dataset) { const next = el.querySelector("[data-park][hidden]"); el.querySelectorAll("[data-park][hidden]").forEach((x) => { x.hidden = false; }); b.remove(); next?.focus({ preventScroll: true }); }
    else if (b.dataset.card) { const id = b.dataset.card; if (innerWidth <= 1000) close(); app.openSite("wildlife", id, { fly: true, focus: true }); }
    else if (b.dataset.animal) show(b.dataset.animal);
    else if (b.dataset.park) { const p = shown[+b.dataset.park]; frameBox(app, el, [p.x - 130, p.y - 130, p.x + 130, p.y + 130]); }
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
    const area = (r) => ({ id: r[at.id], name: r[at.name], kind: r[at.kind], state: r[at.state], x: r[at.x], y: r[at.y] });
    homes = new Map(animals.map((a) => [a.id, (HOMES[a.id] || []).map((n) => d.areas.find((r) => r[at.name] === n)).filter(Boolean).map(area)]));
    parks = new Map(animals.map((a) => [a.id, mergeParks(d.areas.filter((r) => r[at.animals].includes(a.id)).map(area), homes.get(a.id))]));
    menu();
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    animal = app.state.onClick = null;
    app.pickers?.animal?.(null);
    document.body.classList.remove("guide-on");
  }
  /** Open it at one animal (the search box). */
  async function showOne(id) {
    await open();
    if (isOpen && animals.some((a) => a.id === id)) await show(id);
  }
  return { open, close, show: showOne, get isOpen() { return isOpen; } };
}
