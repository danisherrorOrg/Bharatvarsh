// The chapters of Study, in the order of the list. They follow what Indian schools teach about the country's geography, in our own words.
//
// A chapter, as chapters/physical.js has it. Every text is [English, Hindi].
//   id, icon, t, about
//   steps  the lesson: [{t, text: [en, hi] or (h) => [en, hi] with figures of the map (../explore/stories.js helpers), what the map shows (../explore/showStep.js),
//          and resources: true where the mines, plants and factories should show (they are hidden in a lesson)),
//          keep: [points to remember], see3d: what app.india3d.open() takes, src: [the pages it was checked against]}]
//   terms  the memory cards: [{t: the word, d: what it means}]
//   ask    the check at the end: [{q, a: [four answers, the RIGHT ONE FIRST], why}]; the page mixes the answers
// tests/test_study_js.py checks the shape, that every lens, switch, site and 3D view exists, and that no text is missing in one language.
import physical from "./chapters/physical.js";

export const CHAPTERS = [physical];
