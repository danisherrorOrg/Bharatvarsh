// One page on a district or a state to print or save as PDF: every line has its year and its source, and ≈ marks an estimate.
import { esc, int } from "../format.js";
import { pick, placeName } from "../i18n/index.js";
import { icon } from "./icon.js";

const SHORT = { census2011_pca: "Census", census2011_hl: "Census (houses)", census2011_c16: "Census C-16", census2011_b04: "Census B-04", nfhs5_districts: "NFHS-5", niti_mpi: "NITI Aayog MPI", population_projections: "NCP/MoHFW projections", rbi_gsdp: "RBI", des_apy: "DES, Min. of Agriculture" };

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
      const b = [...el.querySelectorAll("button, input")], i = b.indexOf(document.activeElement);
      e.preventDefault();
      b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
    }
  });
  el.querySelector("[data-print]").focus();
  return el;
}

/**
 * spec: {kind: "district"|"state", name, state (its state's name, for a district), facts: [{group, rows}] (ui/facts.js), places: [{group, total, items}],
 *        notes: [text], url}
 */
export function openBrief(spec) {
  const india = spec.facts.some((g) => g.rows.some((r) => r.india != null));
  const title = pick(spec.kind === "district" ? "District brief" : "State brief", spec.kind === "district" ? "मेरा ज़िला" : "मेरा राज्य");
  printPage(`Brief: ${spec.name}`, `<article class="br-page"><header><small>${title}</small><h1>${esc(placeName(spec.name))}</h1>${spec.state ? `<p>${esc(placeName(spec.state))}</p>` : ""}</header>
    <div class="br-cols">${spec.facts.map((g) => `<section><h2>${esc(g.group)}</h2><table>${india ? `<thead><tr><th></th><th></th><th>India</th><th></th></tr></thead>` : ""}<tbody>${g.rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th>
      <td class="v">${r.approx ? "≈ " : ""}${esc(r.value)}</td>${india ? `<td class="v">${esc(r.india ?? "")}</td>` : ""}<td class="s">${esc([r.year, SHORT[r.source] || r.source].filter(Boolean).join(", "))}</td></tr>`).join("")}</tbody></table></section>`).join("")}
    ${spec.places?.length ? `<section><h2>What is here</h2><table><tbody>${spec.places.map((g) => `<tr><th scope="row">${esc(g.group)}</th><td class="v">${int(g.total)}</td><td>${esc(g.items.map((e) => e.name).join(", "))}</td></tr>`).join("")}</tbody></table></section>` : ""}</div>
    <footer>${spec.notes.map((n) => `<p>${esc(n)}</p>`).join("")}<p data-en>${esc(spec.url)}</p></footer></article>`);
}
