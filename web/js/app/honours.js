// The two lines under a place's name on its card: its title from its work, and its best rank (issue 43; placeTitles.js, placeBest.js).
import { esc } from "../format.js";
import { drawn, lang, pick } from "../i18n/index.js";
import { peersOf } from "../ui/facts.js";
import { bestRanks } from "../ext/picture/posterModel.js";
import { cityBest, placeText, stateBest } from "./placeBest.js";
import { cityTitle, districtTitle } from "./placeTitles.js";

const titleHtml = (t) => (!t ? "" : `<p class="pl-title" data-en lang="${lang()}"><b>${esc(t.text)}</b> ${t.url
  ? `<a href="${esc(t.url)}" target="_blank" rel="noopener" aria-label="${pick("Where this title is from: Wikipedia", "यह उपनाम कहां से: विकिपीडिया")}">${pick("Wikipedia", "विकिपीडिया")} ↗</a>` : `<small>${esc(t.why)}</small>`}</p>`);
const bestHtml = (kind, r, state) => (!r ? "" : `<p class="pl-best" data-en lang="${lang()}"><span>${pick("Its best rank", "इसका सबसे अच्छा स्थान")}</span> <b>${esc(placeText(kind, r, state))}</b>: ${esc(r.label)} <small>${esc(`${r.approx ? "≈ " : ""}${r.value}${r.year ? `, ${r.year}` : ""}`)}</small></p>`);

/** What the head of a card says more: app.honours("district", its index), ("city", its row) or ("state", its row) → HTML.
 *  The titles from people's work wait for districts.json, and come into the card when it is there. */
export function setupHonours(app) {
  const title = (kind, o, k) => {
    const file = app.data.districts;
    if (kind === "district") return districtTitle(o, file?.counties?.[app.w.raw.counties[k].code]?.districts);
    return kind === "city" ? cityTitle(o, file?.cities?.[o.id]?.badge) : null;
  };
  let n = 0;
  app.honours = (kind, what) => {
    const rows = kind === "district" ? peersOf(app.data.counties, null) : null, o = rows ? rows[what] : what;
    if (!o) return "";
    const top = rows ? bestRanks(o, rows, app.data.counties.fields, 1)[0] : kind === "city" ? cityBest(o, app.data.cities) : stateBest(o, app.data.states);
    const state = rows && top && !top.india ? app.w.raw.states.find((s) => s.abbr === o.state)?.name : null;
    const id = `pl-${++n}`;
    if (kind !== "state" && !app.data.districts) app.loadData("districts").then(() => { const el = document.getElementById(id); if (el) el.innerHTML = titleHtml(title(kind, o, what)); });
    return `<div class="pl-honours"><div id="${id}">${titleHtml(title(kind, o, what))}</div>${bestHtml(kind, top, state)}</div>`;
  };
}
