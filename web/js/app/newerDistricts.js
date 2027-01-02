// Well-known places that lie in a district made after 2021: the map's districts are those of 2021 (geoBoundaries, docs/DATA_CONTRACTS.md).
// Each: [lat, lon, km around it, the old district, its Hindi name, the new one, its Hindi name, since (year), source]. No DOM.
import { pick } from "../i18n/index.js";

const W = "https://en.wikipedia.org/wiki/";
export const NEWER = [
  [15.31, 76.46, 8, "Ballari", "बल्लारी", "Vijayanagara", "विजयनगर", 2021, `${W}Vijayanagara_district`], // Hampi and Hosapete
  [13.65, 79.4, 18, "Chittoor", "चित्तूर", "Tirupati", "तिरुपति", 2022, `${W}Tirupati_district`],
  [13.8, 77.61, 5, "Anantapur", "अनंतपुर", "Sri Sathya Sai", "श्री सत्य साईं", 2022, `${W}Sri_Sathya_Sai_district`], // Lepakshi
  [14.165, 77.81, 6, "Anantapur", "अनंतपुर", "Sri Sathya Sai", "श्री सत्य साईं", 2022, `${W}Sri_Sathya_Sai_district`], // Puttaparthi
  [16.575, 80.357, 4, "Guntur", "गुंटूर", "Palnadu", "पलनाडु", 2022, `${W}Palnadu_district`], // Amaravathi, the old town
];
/** The sentence about a place whose district has changed since the map's borders, or null. */
export function newerDistrict(lat, lon) {
  const d = NEWER.find(([a, o, km]) => Math.hypot((lat - a) * 111, (lon - o) * 111 * Math.cos((a * Math.PI) / 180)) <= km);
  return d ? pick(`Since ${d[7]} this place lies in the new ${d[5]} district, which was a part of ${d[3]}. This map has the districts of 2021.`,
    `${d[7]} से यह जगह नए ${d[6]} ज़िले में है, जो पहले ${d[4]} का हिस्सा था। इस नक्शे पर 2021 के ज़िले हैं।`) : null;
}
