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

/** The short version, for a caption or a post: what, where and when, without the list of sources. */
export function shortCitation({ what, url, date = new Date() }) {
  const name = what.length > 90 ? `${what.slice(0, 88).replace(/\s+\S*$/, "")} …` : what;
  return `${name} (Bharatvarsh, ${date.getFullYear()}), ${url}`;
}

/** Both versions in a small box, each with its own Copy. copy(text) → a promise of true when it is on the clipboard. */
export function showCitation(full, short, { copy, toast }) {
  document.getElementById("cite-box")?.close();
  const box = document.createElement("dialog"), back = document.activeElement;
  box.id = "cite-box";
  box.className = "panel cite-box";
  box.setAttribute("aria-label", pick("Cite this", "हवाला दें"));
  const part = (id, name, text) => `<section><h3>${name}</h3><p data-en tabindex="0">${esc(text)}</p><button type="button" class="btn" data-copy="${id}">${pick("Copy", "कॉपी करें")}</button></section>`;
  box.innerHTML = `<h2>${pick("Cite this", "हवाला दें")}</h2>${part("short", pick("Short", "छोटा"), short)}${part("full", pick("With its sources", "स्रोतों के साथ"), full)}
    <button type="button" class="btn" data-close>${pick("Close", "बंद करें")}</button>`;
  document.body.appendChild(box);
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return void (e.target === box && box.close()); // beside the box
    if ("close" in b.dataset) return box.close();
    if (!await copy(b.dataset.copy === "full" ? full : short)) return getSelection().selectAllChildren(b.previousElementSibling); // no clipboard: ready for Ctrl+C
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
