// The address of an illustrated city map, and the words for its places. No DOM, so tests/test_city_map_js.py reads it in Node.
// The list of the cities is web/data/citymaps.json, loaded with the first map.

/** "jodhpur" or "jodhpur.clock-tower" → {slug, place}; null when it cannot be an address. Whether there is such a city, the list says. */
export function readAddress(v) {
  const m = /^([a-z][a-z0-9-]*)(?:\.([a-z0-9-]+))?$/.exec(String(v || ""));
  return m ? { slug: m[1], place: m[2] ?? null } : null;
}
export const writeAddress = ({ slug, place }) => (place ? `${slug}.${place}` : slug);

/** The city of a slug or of an id of cities.json, or null. */
export const cityOf = (list, key) => list.find((c) => c.slug === key) || list.find((c) => c.city !== null && c.city === key) || null;

const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim();
/** The cities that fit what was typed: those whose name begins with it first, then other names and the state. also(city) → more words that find it. */
export function findCities(list, typed, also = () => "") {
  const q = plain(typed);
  if (!q) return list;
  const rank = (c) => {
    const names = [plain(c.en), plain(c.hi || "")];
    if (names.some((n) => n.startsWith(q))) return 0;
    const more = `${names.join(" ")} ${plain(also(c))}`;
    return more.startsWith(q) || more.includes(` ${q}`) ? 1 : more.includes(q) ? 2 : 9;
  };
  return list.map((c) => [rank(c), c]).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
}

/** What a place without a drawing of its own is: the kind of place.kind, in both languages. */
export const KIND_NAMES = {
  temple: ["Temple", "मंदिर"], gopuram: ["Temple", "मंदिर"], keralatemple: ["Temple", "मंदिर"], jain: ["Jain temple", "जैन मंदिर"], mosque: ["Mosque", "मस्जिद"], dargah: ["Dargah", "दरगाह"],
  gurdwara: ["Gurdwara", "गुरुद्वारा"], church: ["Church", "गिरजाघर"], fort: ["Fort", "क़िला"], palace: ["Palace or great house", "महल या हवेली"], tomb: ["Tomb", "मक़बरा"], monument: ["Monument", "स्मारक"],
  gate: ["Gate", "दरवाज़ा"], clocktower: ["Clock tower", "घंटाघर"], museum: ["Museum", "संग्रहालय"], civic: ["Public building", "सार्वजनिक भवन"], college: ["College or university", "कॉलेज या विश्वविद्यालय"],
  school: ["School", "स्कूल"], hospital: ["Hospital", "अस्पताल"], market: ["Market", "बाज़ार"], stadium: ["Stadium", "स्टेडियम"], park: ["Park or garden", "पार्क या बाग"], zoo: ["Zoo", "चिड़ियाघर"],
  theatre: ["Theatre or hall", "रंगमंच या सभागार"], lighthouse: ["Lighthouse", "लाइटहाउस"], port: ["Port", "बंदरगाह"], airport: ["Airport", "हवाई अड्डा"], dam: ["Dam", "बांध"], factory: ["Factory", "कारख़ाना"],
  lake: ["Lake or pond", "झील या तालाब"], station: ["Railway station", "रेलवे स्टेशन"], bus: ["Bus station", "बस अड्डा"], river: ["River", "नदी"], beach: ["Beach", "समुद्र तट"], hill: ["Hill", "पहाड़ी"],
};
