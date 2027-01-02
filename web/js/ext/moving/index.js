// "Things that move": a small menu of what plays over time on this map. The trains are here (trains.js); the others are parts of Explore of their own.
//   #moving=1   the menu        #trains=08:30, #trains=12301   the trains, see trains.js
// A new one (the people of India since 1901, once its figures are there) is a line in THINGS.
import { esc } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { refocus } from "../../ui/infoPanel.js";
import { pick } from "../../i18n/index.js";
import { closeButton } from "../explore/touch.js";
import * as trainsPart from "./trains.js";

const THINGS = [
  { id: "trains", icon: "t-metro", name: pick("Trains through a day", "दिन भर की ट्रेनें"), text: pick("Some 4,900 trains by the clock, and the way of each one.", "घड़ी के साथ चलती क़रीब 4,900 ट्रेनें, और हर एक का रास्ता।") },
  { id: "grow", icon: "l-developed", name: pick("Cities growing since 1975", "1975 से बढ़ते शहर"), text: pick("Any city, or all India, being built over.", "कोई भी शहर, या पूरा भारत, फैलता हुआ।") },
  { id: "cyclones", icon: "cyclone", name: pick("Cyclones year by year", "साल-दर-साल चक्रवात"), text: pick("The storms of both seas since 1990.", "1990 से दोनों सागरों के तूफ़ान।") },
  { id: "sail", icon: "boat", name: pick("Sail down a river", "नाव से नदी की यात्रा"), text: pick("A boat from city to city, to the sea.", "शहर-दर-शहर समुद्र तक जाती नाव।") },
  { id: "rain", icon: "l-rain", name: pick("Follow a raindrop", "बारिश की बूंद के साथ"), text: pick("From wherever you press to the sea.", "जहां दबाएं, वहां से समुद्र तक।") },
];

export function setup(app, { opened }) {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("../../../css/moving.css", import.meta.url).href;
  document.head.appendChild(css);
  const el = document.createElement("section");
  el.className = "panel guide mv-menu";
  el.hidden = true;
  el.dataset.en = ""; // in both languages already
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", pick("Things that move", "चलती-फिरती चीज़ें"));
  el.innerHTML = `${closeButton(["Close", "बंद करें"])}<h2>${pick("Things that move", "चलती-फिरती चीज़ें")}</h2>`
    + THINGS.map((t) => `<button type="button" class="mv-thing" data-thing="${t.id}"><span class="mv-ic">${icon(t.icon, "•", { size: 20 })}</span><span><b>${esc(t.name)}</b><small>${esc(t.text)}</small></span></button>`).join("");
  document.body.appendChild(el);

  const trains = trainsPart.setup(app, { css, opened: () => { opened(); hide(); }, menu: () => open() });
  function open() {
    opened();
    trains.close();
    el.hidden = false;
    document.body.classList.add("guide-on");
    el.querySelector("[data-thing]").focus({ preventScroll: true });
    app.hash.update();
  }
  function hide() {
    if (el.hidden) return;
    if (el.contains(document.activeElement)) refocus(document.getElementById("btn-explore"));
    el.hidden = true;
    document.body.classList.remove("guide-on");
    app.hash.update();
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"), id = b?.dataset.thing;
    if (!b) return;
    hide();
    if (id) (id === "trains" ? trains : app.explore[id]).open();
  });
  app.hash.register("moving", {
    get: () => (el.hidden ? null : "1"),
    set(v) {
      if (!v) hide();
      else if (el.hidden) app.extensions ? open() : app.on("extensions", open);
    },
  });
  return { open, trains, close() { hide(); trains.close(); }, get isOpen() { return !el.hidden || trains.isOpen; } };
}
