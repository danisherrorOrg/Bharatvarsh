// The landmarks of the illustrated city maps, one drawing each: 100 units wide around x = 0, the foot at y = 0 (kit.js).
// They are our own drawings of what the buildings look like from the front, simplified; not plans, and not to scale.
import { GENERIC } from "./generic.js";
import { shade, DARK } from "./kit.js";
import { NORTH } from "./north.js";
import { PALACES } from "./palaces.js";
import { PLAINS } from "./plains.js";
import { PORTS } from "./ports.js";
import { RAJASTHAN } from "./rajasthan.js";
import { SOUTH } from "./south.js";

const COMMON = {
  gate(k, c = "#d39a64") { gateOf(k, c); },
  station(k) {
    const c = "#d9774f", t = "#f3dcb4";
    k.box(-48, 0, 96, 17, c, 7); k.arcade(-46, 0, 34, 11, 6, DARK, "round"); k.arcade(12, 0, 34, 11, 6, DARK, "round");
    k.rect(-49, -17, 98, 2.4, t);
    k.box(-13, 1, 26, 27, c, 5); k.arch(0, 1, 11, 16, DARK, "round"); k.rect(-14, -26, 28, 2.4, t); k.clock(0, -21, 3.6);
    k.dome(0, -33, 7, "#e9d3a6", "round"); for (const x of [-44, 44]) k.chhatri(x, -20, 7, t, c);
    k.box(-46, 12, 92, 5, "#8e979c", 0); // the platform and a train
    k.box(-42, 11, 58, 9, "#2f5f9e", 2); k.windows(-41, 9, 56, 7, 12, 1, "#f4e6b8", "round", 0.6); k.box(17, 11, 20, 10, "#c8443c", 2); k.windows(28, 9, 8, 7, 1, 1, "#dff0f2", "round", 0.8);
  },
  gardenhouse(k) {
    for (const [x, y] of [[-38, -6], [-26, -14], [36, -8], [26, -16]]) k.tree(x, y, 8);
    k.box(-20, 0, 40, 15, "#d98a5b", 5); k.arcade(-18, 0, 36, 11, 6, DARK, "cusp"); k.chhatri(0, -19, 11, "#f1d9ae", "#d98a5b"); k.chhatri(-16, -17, 7, "#f1d9ae", "#d98a5b"); k.chhatri(16, -17, 7, "#f1d9ae", "#d98a5b");
    for (const x of [-34, 34]) k.palm(x, 6, 26);
    k.oval(0, 10, 12, 3.6, "#efe0bd"); k.oval(0, 9.4, 9, 2.4, "#79b7c9"); k.stroke([0, 9, 0, 3], "#ffffff", 2);
  },
};
function gateOf(k, c) {
  for (const s of [-1, 1]) { k.tower(s * 32, 0, 30, 46, c, { merlons: true }); k.windows(s * 32 - 9, -20, 18, 18, 2, 1, DARK); }
  k.box(-22, 0, 44, 42, shade(c, 0.12), 0); k.arch(0, 0, 25, 33, shade(c, -0.25)); k.arch(0, 0, 18, 27, DARK);
  k.merlons(-22, -42, 44, c, 5.5); k.chhatri(0, -46, 15, shade(c, 0.3), c); for (const s of [-1, 1]) k.chhatri(s * 32, -49, 13, shade(c, 0.3), c);
}

const ART = { ...COMMON, ...RAJASTHAN, ...NORTH, ...SOUTH, ...PLAINS, ...PORTS, ...PALACES };
export const LANDMARKS = Object.keys(ART);
/** The names of the general drawings, as a place has them in `art`: "any:temple". */
export const KINDS = Object.keys(GENERIC).map((k) => `any:${k}`);
/** style: the city's (styles.js); it may have a colour for its gates. id: the place's, for the colour and form of a general drawing. */
export function drawLandmark(k, name, style, id = "") {
  if (name.startsWith("any:")) {
    const { colours, draw } = GENERIC[name.slice(4)], n = [...id].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5);
    draw(k, colours[n % colours.length], (n >>> 8) % 3);
  } else if (name === "gate") ART.gate(k, style?.gate);
  else ART[name](k);
}
