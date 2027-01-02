// Questions in the search box that name two things or a wish, not a place: "compare A and B", "places near X", "Ahmedabad growth", "richest
// states", "crops". asksOf() says what was asked, search.js finds the places. No DOM, so tests/test_search_js.py runs it in Node.
const strip = (s) => s.replace(/\s+/g, " ").trim();

/**
 * q: the text in lower case; n: norm() of search.js, which the place names go through.
 * → {kind: "compare", a, b, level ("district", "state", "city" or null)} | {kind: "near", at} | {kind: "growth", at} | {kind: "lenses", first: [lens ids and topic names], table} | null
 */
export function asksOf(text) {
  const q = strip(text.toLowerCase().replace(/[?!.।]+$/g, ""));
  const two = /^(?:please )?(?:compare|comparison (?:of|between)|difference between) (.+?) (?:and|with|to|vs\.?|versus|&|और) (.+)$/.exec(q) || /^(.+?) (?:vs\.?|v\/s|versus|बनाम) (.+)$/.exec(q)
    || /^(.+?) (?:and|&) (.+?) (?:comparison|compared)$/.exec(q) || /^(?:तुलना(?: करें| करो)? )?(.+?) (?:और|एवं|तथा|व) (.+?)(?: (?:की|के बीच|में))* (?:तुलना|फ़र्क|फर्क|अंतर)(?: .*)?$/.exec(q) || /^(.+?) (?:की|का) (.+?) से तुलना(?: .*)?$/.exec(q);
  if (two) {
    const level = /\bdistricts?\b|ज़िल|ज़िल|जिल/.test(q) ? "district" : /\bstates?\b|राज्य/.test(q) ? "state" : /\b(city|cities)\b|शहर/.test(q) ? "city" : null;
    const bare = (s) => strip(s.replace(/\b(the|districts?|states?|city|cities)\b|ज़िल[ाेों]+|ज़िल[ाेों]+|जिल[ाेों]+|राज्यों?|शहरों?/g, " "));
    return { kind: "compare", a: bare(two[1]), b: bare(two[2]), level };
  }
  const WHAT = "(?:(?:best |top |famous )?(?:things|places|what|sights?|sightseeing|attractions?|tourist (?:places|spots|attractions))(?: (?:to|worth) (?:see|do|visit|seeing|visiting|go))?|where to go)";
  const near = new RegExp(`^${WHAT} (?:near|around|nearby|close to|in|at) (.+)$`).exec(q) || /^(?:near|around) (?!me$)(.+)$/.exec(q)
    || /^(.+?) (?:के (?:पास|आसपास|आस-पास|नज़दीक)|में)(?: (?:की|के))?(?: (?:क्या देखें|क्या देखना है|घूमने|देखने)(?: .*)?| जगहें?| दर्शनीय स्थल)$/.exec(q) || /^(.+?) (?:sightseeing|tourist places|places to (?:see|visit)|things to (?:see|do)|nearby places)$/.exec(q);
  if (near && !/^(me|मेरे)$/.test(near[1])) return { kind: "near", at: near[1] };
  const grown = /^(.+?)(?:'s)? (?:city )?(?:growth|sprawl|expansion|built[- ]?up(?: area)?)(?: since 1975)?$/.exec(q) || /^(?:growth|sprawl|expansion) of (.+?)(?: since 1975)?$/.exec(q) || /^(.+?) (?:का फैलाव|की बढ़त|की बढ़त|का विस्तार|की वृद्धि)$/.exec(q);
  if (grown) return { kind: "growth", at: grown[1] };
  if (/^(?:which |what |top \S+ |the )*(?:poorest|most poor|सबसे (?:ग़रीब|ग़रीब|गरीब)) ?(?:states?|राज्य)?(?: .*)?$/.test(q) && !/district|ज़िल|ज़िल|जिल/.test(q)) return { kind: "lenses", table: "states", first: ["mpi_poor", "income_per_person"] };
  if (/^(?:the |which |what |top \S+ |by |is |are |average |highest |states? by |india'?s? )*(?:per[- ]capita (?:income|gdp|gsdp)|income(?: per (?:person|head|capita))?|incomes|rich(?:est)?|wealth(?:iest|y)?|earnings)(?: (?:states?|in india|of states?|of india|by states?|state ?wise|india|list))*$/.test(q)
    || /^(?:प्रति व्यक्ति )?(?:आय|आमदनी)$|^(?:सबसे )?(?:अमीर|धनी) (?:राज्य|राज्यों)(?: .*)?$|^(?:राज्यों की )?प्रति व्यक्ति आय$/.test(q)) return { kind: "lenses", table: "states", first: ["income_per_person", "GDP and income"] };
  if (/^(?:the |main |major |biggest |food |which |what |indian |top )*(?:crops?|food ?grains?|cereals?|food|grains?|agriculture|farming)(?: (?:map|grown|of india|in india|where|by state))*$|^(?:मुख्य |प्रमुख )?(?:फ़सल|फ़सल|फसल|फ़सलें|फ़सलें|फसलें|अनाज|खाद्यान्न|खाना|भोजन)$/.test(q)) return { kind: "lenses", first: ["main_crop", "crop_rice", "crop_wheat", "crop_millets", "crop_pulses", "crop_oilseeds", "crop_cotton", "crop_sugarcane"] };
  if (/^(?:irrigation|irrigated(?: land| area)?|सिंचाई|सिंचित ज़मीन)$/.test(q)) return { kind: "lenses", first: ["irrigated", "groundwater"] };
  return null;
}
