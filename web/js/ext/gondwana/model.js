// The globe of "From Gondwana to the Himalaya": where each piece of land stood at any age, from gondwana.json. No page, so Node can test it.
const UNIT = 1e4, RAD = Math.PI / 180;

/** lon, lat (degrees) → a point on the unit ball. */
export const ball = (lon, lat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
export const lonLat = ([x, y, z]) => [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD];

const ringOf = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push(ball(flat[i] / 10, flat[i + 1] / 10)); return out; };
const turnOf = (t) => { if (!t) return null; const [x, y, z] = t.map((v) => v / UNIT); return [Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)), x, y, z]; };

export function readDrift(doc) {
  const plates = new Map(doc.plates.map((p) => [p.id, { id: p.id, turns: p.turns.map(turnOf), pieces: p.pieces.map((c) => ({ from: c.from ?? Infinity, ring: ringOf(c.ring) })) }]));
  return { ages: doc.ages, start: doc.ages.at(-1), plates, home: plates.get(doc.india_plate), india: doc.india.map(ringOf), names: Object.entries(doc.names).map(([id, n]) => ({ id, plate: plates.get(n.plate), at: ball(...n.at) })) };
}

/** How a plate has to be turned at an age (million years), as the nine numbers of a matrix; null where the model does not say. */
export function turnAt(drift, plate, age) {
  const { ages } = drift, n = Math.max(0, Math.min(ages.length - 1, age / (ages[1] - ages[0]))), k = Math.min(ages.length - 2, Math.floor(n)), t = n - k;
  const a = plate.turns[k], b = plate.turns[k + 1];
  if (!a || (!b && t > 0)) return null;
  const s = b && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  let [w, x, y, z] = a.map((v, i) => v * (1 - t) + (b ? b[i] * s * t : 0));
  const l = Math.hypot(w, x, y, z);
  w /= l; x /= l; y /= l; z /= l;
  return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
}
export const turned = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];

const MIDDLE = ball(78, 22); // the middle of India
/** Where the middle of India stood: [lon, lat]. */
export const indiaAt = (drift, age) => lonLat(turned(turnAt(drift, drift.home, age), MIDDLE));

/** How many cm a year the middle of India went north or south between two ages: only the latitude, which the old rocks record. */
export const northward = (drift, old, young) => ((indiaAt(drift, young)[1] - indiaAt(drift, old)[1]) * 111.2) / (old - young) / 10;

/** The matrix of a globe seen from above (lon, lat): x right, y up, z towards the eye. */
export function eye(lon, lat) {
  const a = lon * RAD, b = lat * RAD, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
  return [-sa, ca, 0, -sb * ca, -sb * sa, cb, cb * ca, cb * sa, sb];
}
export const both = (m, n) => [0, 3, 6].flatMap((r) => [0, 1, 2].map((c) => m[r] * n[c] + m[r + 1] * n[c + 3] + m[r + 2] * n[c + 6])); // n first, then m

/** The step that is told at an age: the last one that has begun. steps: oldest first, each with its age. */
export const stepAt = (steps, age) => Math.max(0, steps.findLastIndex((s) => s.age >= age - 0.01));
/** An address ("66") as an age: a whole number from today to the start; null for anything else. */
export const ageOf = (text, start) => (/^\d{1,3}$/.test(text || "") && +text <= start ? +text : null);
