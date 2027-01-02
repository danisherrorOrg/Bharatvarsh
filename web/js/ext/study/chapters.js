// The chapters of Study, in the order of the list. They follow what Indian schools teach about the country's geography, in our own words.
//
// A chapter, as chapters/physical.js has it. Every text is [English, Hindi].
//   id, icon, t, about
//   steps  the lesson: [{t, text: [en, hi] or (h) => [en, hi] with figures of the map (../explore/storyData.js helpers), what the map shows (../explore/showStep.js),
//          and resources: true where the mines, plants and factories should show (they are hidden in a lesson)),
//          keep: [points to remember], see3d: what app.india3d.open() takes, cyclone: what app.explore.cyclones.open() takes, drift: an age for app.explore.drift.open(), world: a measure of india_world.json, src: [the pages it was checked against]}]
//   terms  the memory cards: [{t: the word, d: what it means}]
//          era: the id of an era (../explore/eras.js) that a button opens; each (of the chapter): how many of its questions are asked at a time
//   ask    the check at the end: [{q, a: [four answers, the RIGHT ONE FIRST], why}]; the page mixes the answers
// tests/test_study_js.py checks the shape, that every lens, switch, site and 3D view exists, and that no text is missing in one language.
import location from "./chapters/location.js";
import physical from "./chapters/physical.js";
import rivers from "./chapters/rivers.js";
import climate from "./chapters/climate.js";
import forests from "./chapters/forests.js";
import farming from "./chapters/farming.js";
import minerals from "./chapters/minerals.js";
import people from "./chapters/people.js";
import history from "./chapters/history.js";

export const CHAPTERS = [location, physical, rivers, climate, forests, farming, minerals, people, history];
