import { css } from "../color.js";
import { esc } from "../format.js";
import { isCapital } from "../world.js";
import { whenSeen } from "./lazySection.js";
import { fillNear } from "./nearHtml.js";
import { yieldGrid, people, industries, gdpRow, popLine, growthSpan, showPanel, hidePanel } from "./infoPanel.js";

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
      ? `<button class="chip" data-state="${i}" title="Open ${esc(w.raw.states[i].name)}">${esc(abbr)}</button>`
      : `<span class="chip">${esc(abbr)}</span>`))
    .join("");

  const growth = growthSpan(city, n);

  showPanel({
    kind: "city",
    stripe: col,
    title: city.name,
    titleHtml: `${isCapital(city) ? `<span class="cap" title="National capital">★</span> ` : ""}${esc(city.name)}`,
    sub: `${esc(city.full || "")}${states ? `<div class="chips">${states}</div>` : ""}`,
    headExtra: popLine(city, growth),
    sections: [
      { title: "People", html: people(city, n) + gdpRow(city) },
      ctx.near && { title: "Near this place", html: `<div data-near><p class="muted">Looking through the places on the map…</p></div>` },
      { title: `Industries · main workers, 2011${city.jobs_estimated ? " ≈" : ""}`, html: industries(city, nation) + `<i data-weather hidden></i>` }, // the live weather goes under this (ext/live)
      { title: "Yields", html: `<div class="yield-grid">${yieldGrid(nation, city.yields, null, 0, 0, city.gdp_estimated)}</div>` },
      city.towns?.length > 1 && { title: "Member towns", html: `<p class="muted">${esc(city.towns.slice(0, 12).join(", "))}${city.towns.length > 12 ? ` and ${city.towns.length - 12} more` : ""}</p>` },
      ctx.onCite && { title: "More", html: `<div class="city-list"><button type="button" class="city-row" data-more="cite"><span class="cr-name">Cite these figures</span><span class="cr-go" aria-hidden="true">›</span></button></div>` },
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
      whenSeen(near, () => ctx.near(city.x, city.y, null).then((g) => near.isConnected && fillNear(near, g, ctx.onPlaceEntry)));
    },
  });
}

export const closeCityPanel = hidePanel;
