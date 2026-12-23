// The parks best known for an animal. The records on the map (GBIF, open licences only) are few for the shy ones: three for the
// snow leopard and none inside a park, though it lives in several. So its page names these too, always apart from the records.
// Each animal: areas of nature.json by name; tests/test_nature_js.py checks that they exist.
//   snow leopard: Project Snow Leopard, Annexure 3, https://moef.gov.in/uploads/2018/03/Project-Snow-Leopard-2008.pdf
//   red panda and clouded leopard: https://en.wikipedia.org/wiki/Neora_Valley_National_Park,
//     https://en.wikipedia.org/wiki/Namdapha_National_Park, https://en.wikipedia.org/wiki/Khangchendzonga_National_Park
//   dolphin: https://en.wikipedia.org/wiki/Vikramshila_Gangetic_Dolphin_Sanctuary, https://en.wikipedia.org/wiki/National_Chambal_Sanctuary
//   the others: the parks' own Wikipedia articles.
export const HOMES = {
  snow_leopard: ["Hemis National Park", "Pin Valley National Park", "Great Himalayan National Park", "Gangotri National Park", "Nanda Devi National Park", "Khangchendzonga National Park"],
  red_panda: ["Khangchendzonga National Park", "Neora Valley National Park", "Namdapha National Park / Tiger Reserve"],
  dolphin: ["Vikramshila Gangetic Dolphin WLS", "National Chambal WLS"],
  clouded_leopard: ["Namdapha National Park / Tiger Reserve", "Neora Valley National Park"],
  wild_ass: ["Wild Ass WLS"],
  bustard: ["Desert National Park (Thar)"],
  lion: ["Gir National Park"],
  nilgiri_tahr: ["Eravikulam National Park", "Silent Valley National Park"],
  lion_tailed_macaque: ["Silent Valley National Park"],
  rhino: ["Kaziranga National Park", "Manas National Park", "Jaldapara National Park"],
};
// Flagship animals that are not among the map's animals (they have no records of their own here): [English, Hindi], from
// https://en.wikipedia.org/wiki/Keibul_Lamjao_National_Park and https://en.wikipedia.org/wiki/Dachigam_National_Park.
export const FLAGSHIPS = {
  "Keibul Lamjao National Park": ["Sangai (brow-antlered deer), the state animal of Manipur", "संगाई (हिरण), मणिपुर का राज्य पशु"],
  "Dachigam National Park": ["Hangul (Kashmir stag)", "हंगुल (कश्मीरी हिरण)"],
};
/** The ids of the animals an area is known for. */
export const knownFor = (name) => Object.keys(HOMES).filter((id) => HOMES[id].includes(name));

/** "3 records · 33 protected areas" in a sentence, for the search box and the message on the map: never "in 0 protected areas". */
export const seenText = (areas) => (areas ? `seen in ${areas} protected area${areas === 1 ? "" : "s"}` : "few sightings on record");
