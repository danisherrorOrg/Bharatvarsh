// The growth of each city from 2001 to 2011: the arrow on its plate (render/banners.js reads city.grown), a line with the years in its
// tip and one on its card (ui/cityPanel.js calls app.cityGrowth). Cities whose people of 2001 are not known have none of the three.
import { esc } from "../../format.js";
import { pick } from "../../i18n/index.js";
import { grownOf, growthWords } from "./model.js";

export function install(app) {
  let file = null;
  const line = (city) => {
    const w = growthWords(file, city);
    return w ? `<span class="growth ${w.up ? "good" : "bad"}" title="${esc(w.note)}">${w.figure.replace(/^([▲▼]) ?/, (_, a) => `<span aria-hidden="true">${a}</span> <span class="sr-only">${a === "▲" ? pick("grew", "बढ़ा") : pick("shrank", "घटा")}</span>`)} <span class="since">${w.years}</span></span>` : "";
  };
  app.cityGrowth = line;
  app.registerCityInfo({ id: "growth", tooltip: line });
  // Not awaited: the extensions after this one do not wait for it.
  app.loadData("city_growth").then((d) => {
    if (!d) return;
    file = d;
    for (const c of app.data.cities) c.grown = grownOf(d, c);
    const open = document.querySelector("#city-panel [data-grown]"); // a card that was there first
    if (open) open.innerHTML = line(app.data.cities.find((c) => c.id === open.dataset.grown));
    app.invalidate();
  });
}
