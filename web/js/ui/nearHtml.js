// "Near this place": the nearest temples, falls, parks, stations and so on, each with its distance; a click goes there.
import { esc } from "../format.js";
import { kmText } from "../app/around.js";

/** Fill `el` with nearby() groups; onPick(entry) runs when one is chosen. */
export function fillNear(el, groups, onPick) {
  const items = groups.flatMap((g) => g.items);
  el.innerHTML = groups.length ? `${groups.map((g) => `<div class="here"><h4>${esc(g.group)}</h4>${g.items.map((e) =>
    `<button type="button" class="chip" data-e="${items.indexOf(e)}" title="${esc(e.sub)}">${esc(e.name)} <small>${esc(kmText(e.km))}</small></button>`).join("")}</div>`).join("")}
    <p class="muted">Straight-line distances, not by road.</p>` : `<p class="muted">Nothing on the map's lists within 100 km.</p>`;
  el.querySelectorAll("[data-e]").forEach((b) => { b.onclick = () => onPick(items[+b.dataset.e]); });
}
