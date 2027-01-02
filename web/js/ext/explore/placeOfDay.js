// "Place of the day": a city, a peak or a monument with one fact, the same for everyone until midnight in India. It stands on the welcome
// card and, for those who have seen that, in the Explore menu. Both open the place's card. The places: place_of_day.json.
import { esc } from "../../format.js";
import { dayInIndia } from "../../app/studyLog.js";
import { pick, placeName, placeOf } from "../../i18n/index.js";
import { seeded, shuffled } from "./quizModel.js";

const FIRST_DAY = "2027-01-01";
const KINDS = ["city", "peak", "monument"]; // one after the other
const WORD = { city: pick("A city", "एक शहर"), peak: pick("A peak", "एक चोटी"), monument: pick("A monument", "एक धरोहर") };

/** The place of a day ("2027-01-01"): {kind, layer, id, en, hi, state, fact, fact_hi}. None of a kind comes twice before all have had their day. */
export function placeOn(file, day) {
  const n = Math.max(0, Math.round((Date.parse(day) - Date.parse(FIRST_DAY)) / 864e5)), kind = KINDS[n % KINDS.length], pool = file.places[kind];
  const turn = Math.floor(n / KINDS.length), round = Math.floor(turn / pool.length);
  return { kind, ...shuffled(pool, seeded(`place of the day ${kind} ${round}`))[turn % pool.length] };
}

export function setup(app, { opened }) {
  const today = async () => { const f = await app.loadData("place_of_day"); return f && placeOn(f, dayInIndia()); };
  const nameOf = (p) => pick(p.en, p.hi || placeOf(p.id, p.en));
  const show = async () => {
    opened();
    const p = await today();
    if (!p) return;
    if (p.layer === "cities") app.selectCity(p.id, { fly: true });
    else await app.openSite(p.layer, p.id, { fly: true, focus: true });
  };
  /** Write today's place into the button whenever its box is opened: it may have been open since yesterday. */
  const fill = (box, button, html, put = (p) => { button.innerHTML = html(p); }) => {
    if (!box || !button) return;
    const write = async () => {
      if (box.hidden) return;
      const p = await today();
      if (p) { put(p); button.disabled = false; }
      else if (button.closest("#welcome")) button.hidden = true; // the file did not come
    };
    new MutationObserver(write).observe(box, { attributes: true, attributeFilter: ["hidden"] });
    write();
  };
  const state = (p) => placeName(app.w.raw.states.find((s) => s.abbr === p.state)?.name || "");
  const title = pick("Place of the day", "आज की जगह");
  const card = document.getElementById("welcome"), slot = card?.querySelector("[data-today]");
  fill(card, slot, (p) => `<small>${title} · ${WORD[p.kind]}</small><b>${esc(nameOf(p))}</b> <small class="wl-in">${esc(state(p))}</small><span>${esc(pick(p.fact, p.fact_hi))}</span>`);
  slot?.addEventListener("click", show);
  // The menu is made after its parts.
  queueMicrotask(() => {
    const pop = document.getElementById("explore-pop"), row = pop?.querySelector('[data-go="today"]');
    fill(pop, row, null, (p) => { row.title = `${nameOf(p)}: ${pick(p.fact, p.fact_hi)}`; row.setAttribute("aria-description", row.title); });
  });
  return { open: show, close() {}, isOpen: false };
}
