// "Cite this": one line that names what is shown, whose figures they are, and where it was seen.
import { esc } from "../format.js";
import { pick } from "../i18n/index.js";
import { districtFacts, stateFacts } from "../ui/facts.js";

/** sources: [{title, publisher, vintage}] of sources.json; date: a Date; url: the address of the view. */
export function citation({ what, sources = [], url, date = new Date() }) {
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const from = sources.map((s) => [s.publisher, s.title, s.vintage && !s.title.includes(s.vintage) ? s.vintage : null].filter(Boolean).join(", "));
  return `${what}. ${from.length ? `Data: ${from.join("; ")}. ` : ""}Shown by Bharatvarsh, ${url} (seen ${day}).`;
}

// "Census of India 2011" of "Census of India 2011, table C-01 (population by religious community)": the tables of one census are one source here.
const nameYear = (s) => {
  const v = s.vintage || s.title, head = v.split(/, (?![^(]*\))/)[0]; // a comma in brackets ends nothing
  return /\d{4}/.test(head) ? head : v;
};
// Who made the figures, as short as a caption has room for: [the start of a source's id, its name]. The rest: the publisher and the year.
const NAMES = [["niti_mpi", "NITI Aayog, National MPI 2023 (NFHS-5, 2019–21)"], ["census2011", "Census of India 2011"], ["nfhs5", "IIPS, NFHS-5 (2019–21)"], ["nfhs6", "IIPS, NFHS-6 (2023–24, provisional)"],
  ["rbi_", "Reserve Bank of India, Handbook of Statistics on Indian States 2025-26"], ["plfs_2025", "National Statistics Office, PLFS 2025"], ["worldcover", "ESA, WorldCover 2021"]];
const makerYear = (s) => NAMES.find(([id]) => String(s.id || "").startsWith(id))?.[1] || [String(s.publisher || "").split(/[(;,]/)[0].trim(), nameYear(s)].filter((t, i, a) => t && !(i === 0 && a[1].includes(t))).join(", ");
/** The short version, for a caption or a post: whose figures of which year first (at most two), then "via Bharatvarsh", what (`brief`: without the
 *  filters and columns of a table) and where. */
export function shortCitation({ what, brief = null, sources = [], url, date = new Date() }) {
  if (sources.length) {
    const from = [...new Set(sources.map(makerYear))], about = brief || what;
    return `${from.slice(0, 2).join("; ")}${from.length > 2 ? ` and ${from.length - 2} more` : ""}, via Bharatvarsh (${date.getFullYear()}): ${about.length > 70 ? `${about.slice(0, 68).replace(/\s+\S*$/, "")} …` : about}, ${url}`;
  }
  const name = what.length > 90 ? `${what.slice(0, 88).replace(/\s+\S*$/, "")} …` : what;
  return `${name} (Bharatvarsh, ${date.getFullYear()}), ${url}`;
}

/** Both versions in a small box, each with its own Copy; `all`: the text with every source of the open card (`count` of them), folded away. copy(text) → a promise of true when it is on the clipboard. */
export function showCitation(full, short, { copy, toast, all = null, count = 0 }) {
  document.getElementById("cite-box")?.close();
  const box = document.createElement("dialog"), back = document.activeElement;
  box.id = "cite-box";
  box.className = "panel cite-box";
  box.setAttribute("aria-label", pick("Cite this", "हवाला दें"));
  const part = (id, name, text) => `<section><h3>${name}</h3><p data-en tabindex="0">${esc(text)}</p><button type="button" class="btn" data-copy="${id}">${pick("Copy", "कॉपी करें")}</button></section>`, texts = { short, full, all };
  box.innerHTML = `<h2>${pick("Cite this", "हवाला दें")}</h2>${part("short", pick("Short", "छोटा"), short)}${part("full", pick("With its source", "स्रोत के साथ"), full)}${all ? `<details class="cite-all"><summary>${pick(`All ${count} sources of what is open`, `जो खुला है उसके सभी ${count} स्रोत`)}</summary>${part("all", pick("With all sources", "सभी स्रोतों के साथ"), all)}</details>` : ""}
    <button type="button" class="btn" data-close>${pick("Close", "बंद करें")}</button>`;
  document.body.appendChild(box);
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return void (e.target === box && box.close()); // beside the box
    if ("close" in b.dataset) return box.close();
    if (!await copy(texts[b.dataset.copy])) return getSelection().selectAllChildren(b.previousElementSibling); // no clipboard: ready for Ctrl+C
    b.textContent = pick("Copied", "कॉपी हो गया");
    toast(pick("Citation copied", "हवाला कॉपी हो गया"));
  });
  box.addEventListener("keydown", (e) => e.stopPropagation()); // the map's keys rest
  box.addEventListener("close", () => { box.remove(); if (back && document.contains(back)) back.focus({ preventScroll: true }); });
  box.showModal();
  box.querySelector("[data-copy]").focus();
}

// Which sources (sources.json ids) the figures of a card come from: read off the same rows as the card draws (ui/facts.js), and
// the yields and industries below them. A figure that is missing (null) names no source.
const unique = (ids) => [...new Set(ids.filter(Boolean))];
const JOBS = ["production", "science", "culture"]; // the counts of workers by industry, census table B-04

export function districtSources(d, fields) {
  const facts = districtFacts(d, fields).flatMap((g) => g.rows.map((r) => r.source));
  return unique([...facts, JOBS.some((k) => d[k] != null) && "census2011_b04", d.gold != null && "rbi_gsdp"]);
}
export function stateSources(s) {
  const facts = stateFacts(s).flatMap((g) => g.rows.map((r) => r.source));
  return unique([...facts, s.growth != null && "population_projections", (s.jobs || s.yields) && "census2011_b04", s.capitals?.length && "capitals"]);
}
export function citySources(c) {
  return unique(["census2011_pca", (c.population_2026 != null || c.growth != null) && "population_projections", (c.jobs || c.yields) && "census2011_b04", c.gdp != null && "rbi_gsdp"]);
}
