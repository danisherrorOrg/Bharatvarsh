import { css } from "../color.js";
import { esc, popShort } from "../format.js";
import { pageRow } from "../app/placePage.js";
import { isCapital } from "../world.js";
import { whenSeen } from "./lazySection.js";
import { fillNear } from "./nearHtml.js";
import { fillPlaces, hasMines, minerals } from "./placesHere.js";
import { lang, pick, placeName } from "../i18n/index.js";
import { yieldGrid, people, industries, gdpRow, popLine, showPanel, hidePanel } from "./infoPanel.js";

/** What is known of a city's people after 2011: nothing official, so what its state's growth would make is said as just that. */
const since2011 = (c) => (c.population_2026 == null ? "" : `<p class="muted" data-en lang="${lang()}">${pick(
  `This city was last counted in 2011. Had it grown only as fast as its state, it would have about ${popShort(c.population_2026)} people in 2026; many cities grow faster.`,
  `इस शहर की पिछली गिनती 2011 में हुई थी। अगर यह अपने राज्य जितनी ही तेज़ी से बढ़ा होता, तो 2026 में यहां करीब ${popShort(c.population_2026)} लोग होते; कई शहर इससे तेज़ बढ़ते हैं।`)}</p>`);

/**
 * ctx: {w, nation, onClose, onPedia, onState(stateIndex)}
 */
export function openCityPanel(city, ctx) {
  const { w, nation } = ctx;
  const n = nation.nation;
  const owner = city.cell != null ? w.raw.owner[city.cell] : -1;
  const col = css(w.stateColor[owner] || [190, 190, 190]);

  // The city's states as links to their state panels.
  const states = (city.states || [])
    .map((abbr) => ({ abbr, i: w.raw.states.findIndex((s) => s.abbr === abbr) }))
    .map(({ abbr, i }) => (i >= 0 && ctx.onState
      ? `<button class="chip" data-state="${i}" title="Open ${esc(w.raw.states[i].name)}">${esc(pick(abbr, placeName(w.raw.states[i].name)))}</button>`
      : `<span class="chip">${esc(abbr)}</span>`))
    .join("");

  const home = w.raw.states.find((s) => s.abbr === city.states?.[0]);
  const growth = `<span data-grown="${esc(city.id)}">${window.__app?.cityGrowth?.(city) || ""}</span>`; // ext/growth, which fills it when its file comes later
  // The mines of the city's own district (the hex it stands in): Dhanbad's are the Jharia coalfield.
  const district = city.cell != null ? w.raw.county?.[city.cell] : null, dug = (it) => it.cbsa === city.id || (it.district != null && it.district === district);

  showPanel({
    kind: "city",
    stripe: col,
    title: city.name,
    titleHtml: `${isCapital(city) ? `<span class="cap" title="National capital">★</span> ` : ""}${esc(city.name)}`,
    sub: `${esc(city.full || "")}${states ? `<div class="chips">${states}</div>` : ""}`,
    headExtra: popLine(city, growth) + (ctx.honours?.("city", city) || ""),
    sections: [
      { title: "People", html: people(city, n) + gdpRow(city) + since2011(city) },
      ctx.near && { title: "Near this place", html: `<div data-near><p class="muted">Looking through the places on the map…</p></div>` },
      ctx.entries && hasMines(ctx.resources, dug) && { title: "Minerals and mines", html: `<div data-mines></div>` },
      { title: `Industries · main workers, 2011${city.jobs_estimated ? " ≈" : ""}`, html: industries(city, nation) + `<i data-weather hidden></i>` }, // the live weather goes under this (ext/live)
      { title: "Yields", html: `<div class="yield-grid">${yieldGrid(nation, city.yields, null, 0, 0, city.gdp_estimated)}</div>` },
      city.towns?.length > 1 && { title: "Member towns", html: `<p class="muted">${esc(city.towns.slice(0, 12).join(", "))}${city.towns.length > 12 ? ` and ${city.towns.length - 12} more` : ""}</p>` },
      ctx.onCite && { title: "More", html: `<div class="city-list"><button type="button" class="city-row" data-more="cite"><span class="cr-name">Cite these figures</span><span class="cr-go" aria-hidden="true">›</span></button>${home ? pageRow("city", home.name, city.name) : ""}</div>` },
    ],
    foot: `Source: ${esc(nation.vintage)}, urban agglomerations and towns of 1 lakh+${nation.gdp_vintage ? `; GDP ≈ its state's GSDP × the city's share of the state's people (${esc(nation.gdp_vintage)})` : ""}.
      Industries other than farming ≈: the city's main workers split like its district's urban workers (table B-04).
      ×N all India = this industry's share of jobs is N× its share in all India, villages included.`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      panel.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => ctx.onState(+b.dataset.state)));
      panel.querySelector("[data-more=cite]")?.addEventListener("click", () => ctx.onCite());
      const near = panel.querySelector("[data-near]");
      whenSeen(near, () => ctx.near(city.x, city.y, null).then((g) => near.isConnected && fillNear(near, g, ctx.onPlaceEntry, true)));
      const mines = panel.querySelector("[data-mines]");
      whenSeen(mines, () => ctx.entries().then((list) => mines.isConnected && fillPlaces(mines, minerals(list, ctx.resources, dug), ctx.onPlaceEntry)));
    },
  });
}

export const closeCityPanel = hidePanel;
