// How a city grew from the census of 2001 to that of 2011, in words. No DOM, so tests/test_small_touches_js.py runs it in Node.
import { compact } from "../../format.js";
import { pick } from "../../i18n/index.js";

/** The growth of a city as a fraction (0.27), or null where its people of 2001 are not known. file: city_growth.json. */
export function grownOf(file, city) {
  const before = file?.people?.[city.id];
  return before > 0 && city.population > 0 ? city.population / before - 1 : null;
}
export const signed = (g) => `${g >= 0 ? "+" : "−"}${Math.abs(g * 100).toFixed(1)}%`;

/** The line of a tip and of the city's card: {text, note}. */
export function growthWords(file, city) {
  const g = grownOf(file, city);
  if (g == null) return null;
  const [from, to] = file.years, n = compact(file.people[city.id]);
  return {
    up: g >= 0,
    figure: `${g >= 0 ? "▲" : "▼"} ${signed(g)}`,
    years: pick(`from ${from} to ${to}`, `${from} से ${to} तक`),
    note: pick(`${n} people in the census of ${from}. Each census counted the city within its borders of that year, so a big change can also be new borders.`,
      `${from} की जनगणना में ${n} लोग। हर जनगणना ने शहर को उस साल की सीमाओं में गिना, इसलिए बड़ा बदलाव नई सीमाओं से भी हो सकता है।`),
  };
}
