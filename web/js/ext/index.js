// Extension loader. Each entry is a folder under web/js/ext/ whose index.js exports install(app) (sync or async).
// `app` is the API object built in main.js (also window.__app). A missing folder is fine: it is reported with
// console.info and skipped, so an extension can be left out without breaking the app. A failing install() is logged
// as an error and does not stop the others. Modules are fetched in parallel and installed in list order.
// layers/: static map layers (roads, rail, ports, airports, wonders) and their toggles. waters/: lakes, rivers, seas.
// mountains/: peaks, passes and the names of ranges. nature/: forests, protected areas, wildlife, zoos and gardens.
// transport/: railway stations, metro systems, smaller ports and fishing harbours. towns/: towns of 15,000 people or more.
// heritage/: temples, mosques, gurdwaras, churches, forts, palaces, protected monuments and pilgrimage circuits.
// capitals/: the state and UT capitals on the map, and the States & UTs list in the top bar.
// cricket/: the grounds in use for international matches.
// explore/: stories, the quiz, comparing two places and two lenses side by side (the "Explore" menu).
// india3d/: India as a relief model, and figures as heights, full screen (its files load when it is opened).
// cityMap/: every city as a drawn picture map, full screen (its files load when one is opened; before cityView, which shows its button).
// growth/: how each city grew from 2001 to 2011 (the arrow on its plate; before live, whose lines stand under it).
// live/: the weather and air of each city now (after cityView, whose city panel it adds to).
const MODULES = ["./cityMap/index.js", "./cityView/index.js", "./advisors/index.js", "./layers/index.js", "./waters/index.js", "./mountains/index.js",
  "./nature/index.js", "./towns/index.js", "./heritage/index.js", "./transport/index.js", "./capitals/index.js", "./cricket/index.js", "./growth/index.js", "./live/index.js", "./india3d/index.js", "./explore/index.js"];

export async function installExtensions(app, list = MODULES) {
  const loads = list.map((spec) => import(spec).then((m) => ({ m }), (err) => ({ err })));
  const installed = [];
  for (let k = 0; k < list.length; k++) {
    const spec = list[k];
    const { m, err } = await loads[k];
    if (err) {
      console.info(`extension ${spec} not loaded (${err.message || err})`);
      continue;
    }
    if (typeof m.install !== "function") {
      console.info(`extension ${spec} has no install(app); skipped`);
      continue;
    }
    try {
      await m.install(app);
      installed.push(spec);
    } catch (e) {
      console.error(`extension ${spec} failed to install`, e);
    }
  }
  app.extensions = installed;
  app.emit?.("extensions", installed);
  return installed;
}
