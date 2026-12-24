// The cities that have an illustrated map, and the address of one. No DOM, so tests/test_city_map_js.py reads it in Node.

/** slug: the file web/data/citymaps/<slug>.json. city: the id in cities.json, null for a town too small for that list (the test compares both with citymaps.json). */
export const CITIES = [
  { slug: "jodhpur", city: "08-501600000", en: "Jodhpur", hi: "जोधपुर" },
  { slug: "jaipur", city: "08-800522", en: "Jaipur", hi: "जयपुर" },
  { slug: "udaipur", city: "08-502800000", en: "Udaipur", hi: "उदयपुर" },
  { slug: "varanasi", city: "09-506200000", en: "Varanasi", hi: "वाराणसी" },
  { slug: "amritsar", city: "03-501500000", en: "Amritsar", hi: "अमृतसर" },
  { slug: "hyderabad", city: "28-501400000", en: "Hyderabad", hi: "हैदराबाद" },
  { slug: "madurai", city: "33-501800000", en: "Madurai", hi: "मदुरै" },
  { slug: "kochi", city: "32-501100000", en: "Kochi", hi: "कोच्चि" },
  { slug: "delhi", city: "07-500100000", en: "Delhi", hi: "दिल्ली" },
  { slug: "agra", city: "09-502300000", en: "Agra", hi: "आगरा" },
  { slug: "mumbai", city: "27-501300000", en: "Mumbai", hi: "मुंबई" },
  { slug: "kolkata", city: "19-503400000", en: "Kolkata", hi: "कोलकाता" },
  { slug: "lucknow", city: "09-503400000", en: "Lucknow", hi: "लखनऊ" },
  { slug: "mysuru", city: "29-501800000", en: "Mysuru", hi: "मैसूरु" },
  { slug: "jaisalmer", city: null, en: "Jaisalmer", hi: "जैसलमेर" },
  { slug: "puducherry", city: "34-500100000", en: "Puducherry", hi: "पुदुच्चेरी" },
];

/** "jodhpur" or "jodhpur.clock-tower" → {slug, place}; null when there is no such city. */
export function readAddress(v) {
  const [slug, place = null] = String(v || "").split(".");
  return CITIES.some((c) => c.slug === slug) ? { slug, place } : null;
}
export const writeAddress = ({ slug, place }) => (place ? `${slug}.${place}` : slug);
