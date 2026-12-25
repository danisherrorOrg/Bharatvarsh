// Figures about a city for its illustrated map: from cities.json (the census of 2011 and our estimates) and from the map's own ground.
import { cityFact } from "../../app/didYouKnow.js";
import { pick } from "../../i18n/index.js";

const JOBS = {
  cultivators: ["farming their own land", "अपनी खेती"], agri_labourers: ["farm work for others", "दूसरों के खेतों में मज़दूरी"], plantation: ["plantations, livestock and fishing", "बागान, पशुपालन और मछली पालन"], mining: ["mining", "खनन"],
  manufacturing: ["making things", "चीज़ें बनाने का काम"], utilities: ["electricity and water", "बिजली और पानी"], construction: ["building work", "निर्माण"], trade: ["trade", "व्यापार"], transport: ["transport", "परिवहन"],
  accommodation: ["hotels and food", "होटल और भोजन"], information: ["information and communication", "सूचना और संचार"], finance_professional: ["finance and offices", "वित्त और दफ़्तर"],
  admin_public: ["government and administration", "सरकारी और प्रशासनिक काम"], education_health: ["schools and hospitals", "स्कूल और अस्पताल"], other_services: ["other services", "दूसरी सेवाएं"],
};
const km = (m) => (m / 1000).toFixed(1);

/** One sentence each. data: the city's map file. */
export function cityFigures(app, data) {
  const list = app.data.cities || [], c = list.find((x) => x.id === data.city), out = [];
  if (c) {
    const people = cityFact(list, c);
    if (people) out.push(people.text);
    if (c.literacy != null) { const p = Math.round(c.literacy * 100); out.push(pick(`${p} of every 100 people aged seven or more could read and write (2011).`, `सात साल या उससे बड़े हर 100 लोगों में ${p} पढ़-लिख सकते थे (2011)।`)); }
    if (c.sex_ratio != null) out.push(pick(`There were ${Math.round(c.sex_ratio)} women and girls for every 1,000 men and boys (2011).`, `हर 1,000 पुरुषों और लड़कों पर ${Math.round(c.sex_ratio)} महिलाएं और लड़कियां थीं (2011)।`));
    const jobs = Object.entries(c.jobs || {}).filter(([k, v]) => v && JOBS[k] && k !== "other_services").sort((a, b) => b[1] - a[1]), all = Object.values(c.jobs || {}).reduce((s, v) => s + (v || 0), 0);
    if (jobs.length && all) { const near = c.jobs_estimated ? "≈ " : ""; out.push(pick(`The work most people do: ${JOBS[jobs[0][0]][0]} (${near}${Math.round((jobs[0][1] / all) * 100)}% of the workers).`, `सबसे ज़्यादा लोगों का काम: ${JOBS[jobs[0][0]][1]} (काम करने वालों का ${near}${Math.round((jobs[0][1] / all) * 100)}%)।`)); }
  }
  const heights = data.heights.flat(), low = Math.min(...heights), high = Math.max(...heights);
  out.push(high - low < 4 ? pick(`The ground here is about ${high} m above the sea.`, `यहां की ज़मीन समुद्र से लगभग ${high} मीटर ऊपर है।`)
    : pick(`The ground on this map lies between ${low} and ${high} m above the sea.`, `इस नक्शे की ज़मीन समुद्र से ${low} से ${high} मीटर ऊपर है।`));
  out.push(pick(`The picture shows ${km(data.w)} by ${km(data.h)} km.`, `चित्र में ${km(data.w)} गुणा ${km(data.h)} किमी का इलाका है।`));
  return out;
}
