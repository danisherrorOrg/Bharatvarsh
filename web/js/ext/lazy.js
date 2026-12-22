// A map layer's file is loaded when the layer is first needed: its switch is turned on, a search result or a link opens
// something in it, or the Almanac lists it. Every layer starts off, so a first visit loads none of them.
//
//   const load = lazyData(app, "heritage", (data) => { … build the model … });
//   load() → Promise (once; later calls return the same one)
//
// app.ensure(name) (set up here) is the same from anywhere: app.ensure("heritage").
export function lazyData(app, name, use) {
  let p = null;
  const load = () => (p ??= app.loadData(name).then((d) => {
    if (d) use(d);
    app.requestDraw();
    app.emit("layer", name);
  }).catch((err) => console.warn(`${name} failed to load`, err)));
  (app.lazy ??= new Map()).set(name, load);
  app.ensure ??= (n) => app.lazy.get(n)?.() ?? Promise.resolve();
  return load;
}
