// Sites that the Archaeological Survey lists by what they are and not by a name: "Ancient Mound", "Three high conical mounds of brick which are
// evidently the ruins of stupas", "Painted Rock Shelters, Buddhist stupas and other remains". They are on the map, but are not named as a place
// to see where others have a name. Such a description has no proper name in it: each word is small or one of these.
const PLAIN = new Set(("an the one two three four five six seven some several large small extensive high low big great long conical ancient old prehistoric historic historical medieval ruined excavated " +
  "buried carved painted inscribed broken unnamed unknown other brick stone rock rocks cut site sites mound mounds ruin ruins remain remains structural structure structures buddhist hindu jain jaina muslim " +
  "mughal megalithic neolithic temple temples shrine shrines mosque mosques stupa stupas vihara viharas monastery monasteries cave caves shelter shelters fort forts fortress palace tomb tombs grave graves cemetery " +
  "cemeteries building buildings tank tanks well wells stepwell gateway gate wall walls tower pillar pillars column columns statue statues image images sculpture sculptures inscription inscriptions slab slabs " +
  "monument monuments group city town village burial burials cairns circles dolmens cists urn field area protected archaeological explored and or of in with on near no nos").split(" "));
export const nameless = (name) => /^un(known|named) /i.test(name) || (name.match(/[\p{L}\p{M}]+/gu) || []).every((w) => PLAIN.has(w.toLowerCase()) || !/^\p{Lu}/u.test(w) && /^[\p{Ll}\p{M}]+$/u.test(w));
/** The named ones, or all where none has a name. */
export const withNames = (list) => { const l = list.filter((e) => !nameless(e.name)); return l.length ? l : list; };
