import { esc, yieldCounts } from "../format.js";
import { icon, glyph } from "./icon.js";
import { statDefs, fmtStat } from "./yieldReport.js";

// The words under each number: what it counts.
const CAPTION = { population: "people, 2011", gold: "GDP of the states", literacy: "literate, age 7+" };

// The national stats are buttons: each opens its report (ui/yieldReport.js, wired in main.js).
export function renderTopbar(nation) {
  const items = statDefs(nation).map((d) => {
    const ic = d.yield ? glyph(d.yield, 17) : icon(d.iconId, d.emoji, { size: 17 });
    const value = fmtStat(d, d.value);
    const tip = `${d.name}: ${d.description} Click for the report.`;
    return `<button type="button" class="yield" data-report="${esc(d.key)}" aria-expanded="false" aria-haspopup="dialog" aria-controls="yield-report"
      title="${esc(tip)}" aria-label="${esc(d.name)}: ${esc(value)}. Open the report">
      <span class="ico" style="color:${esc(d.color)}">${ic}</span><span class="yv"><b style="color:${esc(d.color)}">${esc(value)}</b><small>${esc(CAPTION[d.key] || yieldCounts(d.key))}</small></span><span class="caret" aria-hidden="true"></span></button>`;
  });
  const el = document.getElementById("yields");
  el.innerHTML = items.join("");
  // When the bar is too narrow for every yield, the row scrolls on its own (search and buttons always fit; phones
  // give it a line of its own). A fade on the right edge shows there is more, until the row is scrolled to its end.
  const check = () => el.classList.toggle("clipped", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  el.addEventListener("scroll", check, { passive: true });
  if (typeof ResizeObserver === "function") new ResizeObserver(check).observe(el);
  check();
  document.getElementById("turn").innerHTML = `Turn <b>${esc(nation.year ?? "")}</b> · ${esc(nation.vintage || "")}`;
}
