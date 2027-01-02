// Which oilseed a state grows on the most land, as far as the three biggest crops of each district tell (counties.json `top_crops`). A crop that is not
// among the three takes at most the share of the third, and at most what is left of the district's oilseeds: a leader is named only where it
// stands first even if every other oilseed took all that room. No DOM, so the tests run it in Node.
const OILSEEDS = /soybean|groundnut|mustard|sesam|sunflower|castor|linseed|niger|safflower/i;
const parts = (text) => String(text || "").split("; ").map((t) => /^(.+) (<1|[\d.]+)%$/.exec(t)).filter(Boolean).map((m) => [m[1], m[2] === "<1" ? 0.005 : m[2] / 100]);

/** rows: counties.json rows as objects → Map(oilseed → [state codes, the most land first]). */
export function leadingOilseeds(rows) {
  const names = [...new Set(rows.flatMap((d) => parts(d.top_crops).map(([n]) => n)).filter((n) => OILSEEDS.test(n)))], states = new Map();
  for (const d of rows) {
    if (!(d.crops_area > 0) || !d.top_crops) continue;
    const s = states.get(d.state) || states.set(d.state, { low: new Map(), high: new Map(), all: 0 }).get(d.state);
    const top = parts(d.top_crops), has = new Map(top), known = names.reduce((a, n) => a + (has.get(n) || 0), 0);
    const room = Math.max(0, Math.min(top.length < 3 ? 0 : top[2][1], (d.crop_oilseeds || 0) - known));
    s.all += d.crops_area * (d.crop_oilseeds || 0);
    for (const n of names) {
      s.low.set(n, (s.low.get(n) || 0) + d.crops_area * (has.get(n) || 0));
      s.high.set(n, (s.high.get(n) || 0) + d.crops_area * (has.get(n) ?? room));
    }
  }
  const out = new Map();
  for (const [code, s] of [...states].sort((a, b) => b[1].all - a[1].all)) {
    const [lead] = [...s.low].sort((a, b) => b[1] - a[1])[0] || [];
    if (!lead || !s.low.get(lead) || [...s.high].some(([n, v]) => n !== lead && v >= s.low.get(lead))) continue;
    out.set(lead, [...(out.get(lead) || []), code]);
  }
  return out;
}
