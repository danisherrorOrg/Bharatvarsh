// Map-art extension: tile improvements (highways, railways, ports, airports) and wonders, each as a static layer
// drawn into the cached map (nothing animates; an idle map draws no frames), with a switch in the "Map" menu. The menu
// also switches the power plants, which the resource overlay draws (shown with the Resources button).
//
// Data: infrastructure.json and wonders.json (loaded eagerly by main.js right after the
// first frame; app.loadData returns the same promise). A missing file (null) leaves its layers off and their switches
// harmless. Defaults: everything on (roads, rail, ports and airports only from the region view in: see each layer's
// minRpx).
import { createModel } from "./model.js";
import { makeLayers } from "./layers.js";
import { tips } from "./tips.js";

// The resource types that the Power plants switch hides (resources.json types measured in MW).
const POWER_PLANTS = ["nuclear", "hydro", "coal_plant", "gas_plant", "wind", "solar"];

const TOGGLES = [
  { id: "roads", label: "Roads", icon: "t-road", def: true, title: "Major highways and main roads (Natural Earth, as map art)", layers: ["roads"] },
  { id: "rail", label: "Railways", icon: "t-rail", def: true, title: "Main and secondary railway lines (Natural Earth, as map art)", layers: ["rail"] },
  { id: "ports", label: "Ports", icon: "t-port", def: true, title: "The major ports by cargo (MoPSW)", layers: ["hubs"] },
  { id: "airports", label: "Airports", icon: "t-airport", def: true, title: "Airports by passengers (AAI)", layers: ["hubs"] },
  { id: "plants", label: "Power plants", icon: "r-coal_plant", def: true, title: "Power plants of the resource overlay (WRI Global Power Plant Database); shown while Resources is on", resources: true },
  { id: "wonders", label: "Wonders", icon: "w-landmark", def: true, title: "UNESCO World Heritage Sites and NIRF's 20 top-ranked institutions", layers: ["wonders", "protected", "plates"] },
];

export function install(app) {
  const model = createModel(app.w);
  const on = Object.fromEntries(TOGGLES.map((t) => [t.id, t.def]));
  const layers = makeLayers(model, on, { tips, app });
  for (const l of layers) app.registerStaticLayer(l);

  for (const t of TOGGLES) {
    if (t.resources && !app.w.resources) continue;
    app.ui.addMapToggle({
      id: t.id, label: t.label, icon: t.icon, title: t.title, default: t.def,
      get: () => on[t.id],
      set: (v) => {
        on[t.id] = !!v;
        if (t.resources) app.setResourceTypesHidden?.(POWER_PLANTS, !on[t.id]);
        app.requestDraw();
      },
    });
  }

  const apply = (name, data) => {
    model.setData(name, data);
    app.requestDraw();
  };
  for (const name of ["infrastructure", "wonders"]) {
    if (app.data[name] !== undefined) apply(name, app.data[name]);
    else app.loadData(name).then((d) => apply(name, d), (err) => console.warn(`map layers: ${name} failed to load`, err));
  }

  // For debugging and the gallery: the model and switches.
  app.mapArt = { model, on, layers };
}
