// One page on a district or a state to print or save as PDF: every line has its year and its source, and ≈ marks an estimate.
import { shortRank } from "../app/rankWords.js";
import { esc, int } from "../format.js";
import { pick, placeName } from "../i18n/index.js";
import { icon } from "./icon.js";

const SHORT = pick({ census2011_pca: "Census", census2011_hl: "Census (houses)", census2011_c16: "Census C-16", census2011_b04: "Census B-04", census_by_area: "Census people ÷ area on the map", nfhs5_districts: "NFHS-5", nfhs6_districts: "NFHS-6 (provisional)", ghs_pop: "GHS-POP", plfs_2025: "PLFS", niti_mpi: "NITI Aayog MPI", population_projections: "NCP/MoHFW projections", rbi_gsdp: "RBI", des_apy: "DES, Min. of Agriculture", wikidata_all_stations: "Wikidata", flight_airports: "AAI, Wikidata", osm_transport: "OpenStreetMap", osm_hospitals: "OpenStreetMap", cea_installed: "CEA" },
{ census2011_pca: "जनगणना", census2011_hl: "जनगणना (घर)", census2011_c16: "जनगणना C-16", census2011_b04: "जनगणना B-04", census_by_area: "जनगणना के लोग ÷ नक्शे का क्षेत्रफल", nfhs5_districts: "NFHS-5", nfhs6_districts: "NFHS-6 (अस्थायी)", ghs_pop: "GHS-POP", plfs_2025: "PLFS", niti_mpi: "नीति आयोग MPI", population_projections: "NCP/MoHFW अनुमान", rbi_gsdp: "RBI", des_apy: "DES, कृषि मंत्रालय", wikidata_all_stations: "Wikidata", flight_airports: "AAI, Wikidata", osm_transport: "OpenStreetMap", osm_hospitals: "OpenStreetMap", cea_installed: "CEA" });

/** Opens a white page over the map, to print or save as PDF. `bar` is the HTML of more controls beside its buttons. Returns the page. */
export function printPage(label, html, bar = "") {
  document.getElementById("brief")?.remove();
  const restore = document.activeElement;
  const el = document.createElement("div");
  el.id = "brief";
  el.className = "brief";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", label);
  el.innerHTML = `<div class="br-bar">${bar}<button type="button" class="btn" data-print>${pick("Print or save as PDF", "छापें या PDF बनाएं")}</button>
      <button type="button" class="btn" data-close>${icon("close", "✕", { size: 12 })} ${pick("Close", "बंद करें")}</button></div>${html}`;
  document.body.appendChild(el);
  document.body.classList.add("brief-on");
  const close = () => {
    el.remove();
    document.body.classList.remove("brief-on");
    if (restore && document.contains(restore)) restore.focus();
  };
  el.querySelector("[data-print]").onclick = () => window.print();
  el.querySelector("[data-close]").onclick = close;
  el.addEventListener("keydown", (e) => {
    e.stopPropagation(); // the map's keys rest while the page is up
    if (e.key === "Escape") close();
    if (e.key === "Tab") { // keep the focus on the page's own controls
      const b = [...el.querySelectorAll("button, input, select")], i = b.indexOf(document.activeElement);
      e.preventDefault();
      b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
    }
  });
  el.querySelector("[data-print]").focus();
  return el;
}

/**
 * spec: {kind: "district"|"state", name, state (its state's name, for a district), facts: [{group, rows}] (ui/facts.js), places: [{group, total, items}],
 *        neighbours: {heads: [text], rows: [{name, cells: [text]}]} or null, notes: [text], url}. The rows of a district also hold its state's figure, India's and its rank in the state.
 */
export function openBrief(spec) {
  const has = (k) => spec.facts.some((g) => g.rows.some((r) => r[k] != null)), india = has("india"), state = has("state"), rank = has("rank");
  const extra = +state + india + rank, of = Math.max(0, ...spec.facts.flatMap((g) => g.rows.map((r) => r.rank?.of || 0)));
  const title = pick(spec.kind === "district" ? "District brief" : "State brief", spec.kind === "district" ? "ज़िला: एक पन्ना" : "राज्य: एक पन्ना");
  const head = `<thead><tr><th></th><th>${esc(placeName(spec.name))}</th>${state ? `<th>${esc(placeName(spec.state))}</th>` : ""}${india ? `<th>${pick("India", "भारत")}</th>` : ""}${rank ? `<th>${pick("Rank", "स्थान")}</th>` : ""}<th></th></tr></thead>`;
  // A list of languages or crops takes the room of the comparison, which it has none of.
  const cells = (r) => {
    const wide = extra && r.state == null && r.india == null && !r.rank, v = `${r.approx ? "≈ " : ""}${esc(r.value)}`;
    return wide && !/^[\d₹]/.test(r.value) ? `<td class="v" colspan="${extra + 1}">${v}</td>`
      : `<td class="v">${v}</td>${state ? `<td class="c">${esc(r.state ?? "")}</td>` : ""}${india ? `<td class="c">${esc(r.india ?? "")}</td>` : ""}${rank ? `<td class="c">${r.rank ? esc(r.rank.of === of ? shortRank(r.rank.words) : r.rank.words) : ""}</td>` : ""}`;
  };
  // The same columns in every section, each under its own heads.
  const cols = `<colgroup><col class="w-l"><col class="w-v">${state ? "<col>" : ""}${india ? "<col>" : ""}${rank ? "<col>" : ""}<col class="w-s"></colgroup>`;
  const near = spec.neighbours?.rows.length > 1 ? `<section><h2>${pick("Beside its neighbours", "पड़ोसी ज़िलों के साथ")}</h2><table class="br-near"><thead><tr><th></th>${spec.neighbours.heads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${spec.neighbours.rows.map((r, i) => `<tr><th scope="row">${i ? "" : "<b>"}${esc(placeName(r.name))}${i ? "" : "</b>"}</th>${r.cells.map((c) => `<td class="c">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></section>` : "";
  const today = new Date().toLocaleDateString(pick("en-IN", "hi-IN-u-nu-latn"), { day: "numeric", month: "long", year: "numeric" });
  const rankNote = rank ? `<p>${pick(`Rank: among the ${of} districts of ${spec.state}; in the same words as on its card. “Best” is the good end: for poverty, the lowest figure.`, `स्थान: ${placeName(spec.state)} के ${of} ज़िलों में; कार्ड वाले ही शब्दों में। “सबसे अच्छा” यानी अच्छा सिरा: ग़रीबी में सबसे कम आंकड़ा।`)}</p>` : "";
  printPage(pick(`Brief: ${spec.name}`, `एक पन्ना: ${placeName(spec.name)}`), `<article class="br-page"><header><small>${title}</small><h1>${esc(placeName(spec.name))}</h1>${spec.state ? `<p>${esc(placeName(spec.state))}</p>` : ""}<p class="br-date">${pick(`Made on ${today}`, `बनाने की तारीख़: ${today}`)}</p></header>
    <div class="br-cols">${spec.facts.map((g) => `<section><h2>${esc(g.group)}</h2><table class="br-even">${cols}${extra ? head : ""}<tbody>${g.rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th>
      ${cells(r)}<td class="s">${esc([r.year, SHORT[r.from || r.source] || r.source].filter(Boolean).join(", "))}</td></tr>`).join("")}</tbody></table></section>`).join("")}
    ${near}${spec.places?.length ? `<section><h2>What is here</h2><table><tbody>${spec.places.map((g) => `<tr><th scope="row">${esc(g.group)}</th><td class="v">${int(g.total)}</td><td>${esc(g.items.map((e) => placeName(e.name)).join(", "))}</td></tr>`).join("")}</tbody></table></section>` : ""}</div>
    <section class="br-notes"><h2>${pick("Your notes", "आपके नोट")}</h2><i></i><i></i><i></i><i></i></section>
    <footer>${rankNote}${spec.notes.map((n) => `<p>${esc(n)}</p>`).join("")}<p data-en>${esc(spec.url)}</p></footer></article>`);
}
