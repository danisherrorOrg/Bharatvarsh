// "Explore": ways into the map beside looking around it. A menu in the top bar opens
//   stories.js  short guided tours, step by step              #story=ganga.2
//   quiz.js     find the state, district or city              (no link: every game is new)
//   compare.js  two places side by side                       #compare=s:JK,s:KL
//   split.js    two lenses with a divider to drag             #lens=literacy&lens2=mpi_poor
// Each exports setup(app, ui) → {open(), close(), isOpen}; only one is open at a time.
import { icon } from "../../ui/icon.js";
import { esc } from "../../format.js";
import { lang } from "../../i18n/index.js";
import * as stories from "./stories.js";
import * as quiz from "./quiz.js";
import * as compare from "./compare.js";
import * as split from "./split.js";

const ITEMS = [
  { id: "stories", icon: "pedia", name: "Guided stories", text: "Follow the Ganga, chase the monsoon, climb the peaks.", mod: stories },
  { id: "quiz", icon: "help", name: "Quiz: find the place", text: "Ten questions on states, districts or cities.", mod: quiz },
  { id: "compare", icon: "l-sex-ratio", name: "Compare two places", text: "Any two states, districts or cities, side by side.", mod: compare },
  { id: "split", icon: "layers", name: "Two lenses side by side", text: "Drag a line between, say, literacy and poverty.", mod: split },
];

export function install(app) {
  if (!document.getElementById("explore-css")) {
    const l = document.createElement("link");
    l.id = "explore-css";
    l.rel = "stylesheet";
    l.href = new URL("../../../css/explore.css", import.meta.url).href;
    document.head.appendChild(l);
  }
  const parts = new Map();
  const closeOthers = (id) => { for (const [k, p] of parts) if (k !== id && p.isOpen) p.close(); };
  for (const it of ITEMS) parts.set(it.id, it.mod.setup(app, { opened: () => { hide(); closeOthers(it.id); } }));

  const pop = document.createElement("div");
  pop.id = "explore-pop";
  pop.className = "panel ex-pop";
  pop.hidden = true;
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Explore");
  pop.innerHTML = ITEMS.map((it) => `<button type="button" class="wl-step" data-go="${it.id}"><span class="wl-ic">${icon(it.icon, "•", { size: 18 })}</span>
    <span><b>${esc(it.name)}</b><small>${esc(it.text)}</small></span></button>`).join("") +
    `<button type="button" class="wl-step ex-lang" data-lang data-en><span><b>${lang() === "hi" ? "English" : "हिन्दी में देखें"}</b></span></button>`;
  document.body.appendChild(pop);
  const btn = app.ui.addTopButton({ id: "btn-explore", icon: "explore", label: "Explore", title: "Stories, a quiz, and ways to compare",
    onClick: (e) => { e.stopPropagation(); pop.hidden ? show() : hide(); } });
  btn?.setAttribute("aria-haspopup", "dialog");
  btn?.setAttribute("aria-expanded", "false");
  function show() {
    pop.hidden = false;
    btn?.setAttribute("aria-expanded", "true");
    const b = btn?.getBoundingClientRect();
    pop.style.top = `${(document.getElementById("topbar")?.offsetHeight || 40) + 6}px`;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, b ? b.left : 8))}px`;
    pop.querySelector("button").focus();
  }
  function hide() {
    if (pop.hidden) return;
    pop.hidden = true;
    btn?.setAttribute("aria-expanded", "false");
  }
  pop.addEventListener("click", (e) => {
    if (e.target.closest("[data-lang]")) return document.getElementById("btn-lang").click();
    const go = e.target.closest("[data-go]")?.dataset.go;
    if (go) { hide(); parts.get(go).open(); }
  });
  pop.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.stopPropagation(); hide(); btn?.focus(); }
    const rows = [...pop.querySelectorAll("button")], step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { e.preventDefault(); rows[(rows.indexOf(document.activeElement) + step + rows.length) % rows.length].focus(); }
  });
  document.addEventListener("pointerdown", (e) => { if (!pop.hidden && !pop.contains(e.target) && !btn?.contains(e.target)) hide(); });
  app.on("escape", () => {
    for (const p of parts.values()) if (p.isOpen) { p.close(); return true; }
    return false;
  });
  app.on("mode", ({ name }) => { if (name) closeOthers(null); }); // the City View and the advisors take the screen
  app.explore = Object.fromEntries(parts);
}
