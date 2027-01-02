// The address of the plain page of a state, district or city (pipeline/pages makes them, in English and Hindi), and its row on a card.
// No DOM, so tests/test_pages.py compares the addresses with the pages there are.
import { esc } from "../format.js";
import { lang, pick } from "../i18n/index.js";

/** "Leh(Ladakh)" → "leh-ladakh": the same rule as slug() in pipeline/pages/__init__.py. */
export const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** kind: "state" | "district" | "city"; state: the state's name; name: the district's or city's. */
export const pageOf = (kind, state, name = "") =>
  `places/${lang() === "hi" ? "hi/" : ""}${slug(state)}${kind === "state" ? "" : `/${kind === "city" ? "cities/" : ""}${slug(name)}`}.html`;

export const pageRow = (kind, state, name) =>
  `<a class="city-row" href="${esc(pageOf(kind, state, name))}"><span class="cr-name">${pick("Plain page, with every source", "सादा पन्ना, हर स्रोत के साथ")}</span><span class="cr-go" aria-hidden="true">›</span></a>`;
