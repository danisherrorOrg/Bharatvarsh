import { esc, yieldCounts } from "../format.js";
import { icon, glyph } from "./icon.js";
import { pick } from "../i18n/index.js";
import { statDefs, fmtStat } from "./yieldReport.js";

// The words under each number: what it counts. The year stands beside the number; that of the GDP is long, so it stands here.
const CAPTION = { population: "people", literacy: "literate, age 7+" };

// The three that everybody asks for. The others wait behind "More" (and out of the Tab order); on a phone the strip shows only under an open report.
const FIRST = ["population", "gold", "literacy"];
const ALL_KEY = "bharatvarsh.allFigures"; // for this visit

// The national stats are buttons: each opens its report (ui/yieldReport.js, wired in main.js).
export function renderTopbar(nation) {
  const n = nation.nation;
  const yearOf = (d) => String((d.key === "gold" ? n.gdp_year : n.census_year) ?? "").replace("-", "–");
  const rank = (d) => (FIRST.indexOf(d.key) + 1 || 9);
  const items = [...statDefs(nation)].sort((a, b) => rank(a) - rank(b)).map((d) => {
    const ic = d.yield ? glyph(d.yield, 17) : icon(d.iconId, d.emoji, { size: 17 });
    const value = fmtStat(d, d.value);
    const tip = `${d.name}: ${d.description} Click for the report.`, year = esc(yearOf(d)), gold = d.key === "gold";
    const caption = gold ? `${pick("States’ GDP", "राज्यों की GDP")}${year && `, ${year}`}` : esc(CAPTION[d.key] || yieldCounts(d.key));
    return `<button type="button" class="yield${rank(d) === 9 ? " extra" : ""}" data-report="${esc(d.key)}" aria-expanded="false" aria-haspopup="dialog" aria-controls="yield-report"
      title="${esc(tip)}" aria-label="${esc(d.name)}: ${esc(value)}${year && `, ${year}`}. Open the report">
      <span class="ico" style="color:${esc(d.color)}">${ic}</span><span class="yv"><b style="color:${esc(d.color)}">${esc(value)}${year && !gold ? ` <i>${year}</i>` : ""}</b><small>${caption}</small></span><span class="caret" aria-hidden="true"></span></button>`;
  });
  const el = document.getElementById("yields");
  let all = false;
  try { all = sessionStorage.getItem(ALL_KEY) === "1"; } catch { /* storage blocked */ }
  el.innerHTML = `${items.join("")}<button type="button" class="yv-all" id="btn-figures" data-en aria-controls="yields"></button>`;
  const more = el.querySelector(".yv-all");
  const show = () => {
    el.classList.toggle("all", all);
    more.setAttribute("aria-expanded", String(all));
    more.textContent = all ? pick("Less", "कम") : pick("More", "और");
    more.title = all ? pick("Show three figures", "तीन आंकड़े दिखाएं") : pick("Four more figures: crops, factories, science, culture", "चार और आंकड़े: फ़सलें, उद्योग, विज्ञान, संस्कृति");
  };
  more.addEventListener("click", () => {
    all = !all;
    try { sessionStorage.setItem(ALL_KEY, all ? "1" : "0"); } catch { /* for now only */ }
    show();
  });
  show();
  // When the bar is too narrow for every yield, the row scrolls on its own (search and buttons always fit; phones
  // give it a line of its own). A fade on the right edge shows there is more, until the row is scrolled to its end.
  const check = () => el.classList.toggle("clipped", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  el.addEventListener("scroll", check, { passive: true });
  if (typeof ResizeObserver === "function") new ResizeObserver(check).observe(el);
  check();
  document.getElementById("turn").innerHTML = `Turn <b>${esc(nation.year ?? "")}</b> · ${esc(nation.vintage || "")}`;
}
