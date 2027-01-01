// "What stands out" and "Districts like this one" on a district's card, and "Surprise me" (app/standoutModel.js has the sums).
import { esc } from "../format.js";
import { pick, placeName } from "../i18n/index.js";
import { peersOf } from "../ui/facts.js";
import { standoutModel } from "./standoutModel.js";

let model = null, counties = null;
/** The model over the loaded files, made once. app.data.counties must be there. */
export function standouts(app) {
  if (model && counties === app.data.counties) return model;
  counties = app.data.counties;
  const { raw } = app.w, cells = new Map();
  raw.county.forEach((k, i) => { if (k >= 0) cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); });
  const rows = peersOf(counties, null), rain = app.lensById.get("rainfall")?.values || [];
  const meanOf = (values) => rows.map((r, k) => {
    const list = (cells.get(k) || (Number.isInteger(r.cell) ? [r.cell] : [])).map((i) => values[i]).filter((v) => v != null);
    return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
  });
  return (model = standoutModel({ rows, fields: counties.fields, nation: app.data.nation.nation, rain: meanOf(rain), height: meanOf(raw.elev) }));
}

const seen = new Set();
/** Goes to a district that stands out and opens its card; another one each time. */
export async function surpriseMe(app) {
  await app.loadData("counties");
  if (!app.data.counties) return; // the page has said that the file did not load
  if (app.state.selectedDistrict != null) seen.add(app.state.selectedDistrict);
  const k = standouts(app).surprise(seen), d = app.w.raw.counties[k];
  app.selectState(app.w.raw.states.findIndex((s) => s.code === d.state), { district: k, fly: true });
}

/** What the card of district k shows: {title, html} each, and wire(panel). */
export function standoutSections(app, k) {
  const m = standouts(app), best = m.best(k), like = m.like(k), { counties: all, states } = app.w.raw;
  const stateName = (j) => placeName(states.find((s) => s.code === all[j].state)?.name || "");
  const chip = (id, text) => `<button type="button" class="chip" data-so="${id}">${text}</button>`;
  return {
    out: best && { title: pick("What stands out", "क्या ख़ास है"), html: `<p class="so-say">${esc(best.text)}${best.year ? ` <small class="yr">${esc(best.year)}</small>` : ""}</p><div class="chips">${chip("surprise", pick("Surprise me: another district", "चौंकाइए: कोई और ज़िला"))}</div>` },
    like: like.length && { title: pick("Districts like this one", "इस जैसे ज़िले"), html: `<div class="city-list">${like.map((x) => `<button type="button" class="city-row" data-so-k="${x.k}"><span class="cr-name">${esc(placeName(all[x.k].name))}<small class="so-why">${
      esc([stateName(x.k), x.shared.length ? pick(`both: ${x.shared.join(", ")}`, `दोनों में: ${x.shared.join(", ")}`) : pick("close in most figures", "ज़्यादातर आंकड़ों में क़रीब")].join(" · "))}</small></span><span class="cr-go" aria-hidden="true">›</span></button>`).join("")}</div>
      <div class="chips">${chip("compare", pick("Compare them side by side", "साथ-साथ तुलना करें"))}</div>
      <p class="muted">${pick("The closest in land, climate, crops, people, work and homes together. At most two are from one state.", "ज़मीन, जलवायु, फसल, लोग, काम और घर, इन सबको मिलाकर सबसे क़रीब। एक राज्य से ज़्यादा से ज़्यादा दो।")}</p>` },
    wire(panel) {
      panel.querySelectorAll("[data-so-k]").forEach((b) => { b.onclick = () => { const j = +b.dataset.soK; app.selectState(states.findIndex((s) => s.code === all[j].state), { district: j, fly: true }); }; });
      const run = { surprise: () => surpriseMe(app), compare: () => app.explore?.compare.show([k, ...like.slice(0, 3).map((x) => x.k)].map((j) => `d:${all[j].code}`)) };
      panel.querySelectorAll("[data-so]").forEach((b) => { b.onclick = () => run[b.dataset.so](); });
    },
  };
}
