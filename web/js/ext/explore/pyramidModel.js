// The sums behind "Age pyramid" (pyramid.js). No DOM, so Node tests it (tests/test_ages.py).
// data/ages.json: men and then women in each of the 17 age groups, of India ("IN"), each state of today and each district of 2011.

const sum = (list) => list.reduce((a, b) => a + b, 0);
export const YEARS = 5; // in each group but the last, which has no end

/** districts: counties.json's rows as objects. Returns {get(id), known(id)}: id is "IN", a state's letters ("KL") or the code of a district of today. */
export function pyramids(doc, districts) {
  const byCode = new Map(districts.map((d) => [d.code, d])), n = doc.groups.length;
  const made = (id, name, values, more) => {
    const all = sum(values), part = (from, to) => sum([0, n].map((side) => sum(values.slice(side + from, side + to)))) / all;
    return { id, name, all, men: values.slice(0, n), women: values.slice(n), share: values.map((v) => v / all), young: part(0, 3), old: part(12, n), middle: part(3, 12), median: median(values, n), foot: foot(values, n), ...more };
  };
  function get(id) {
    if (doc.states[id]) return made(id, null, doc.states[id], { kind: id === "IN" ? "india" : "state" });
    const d = byCode.get(id), parents = d?.census_2011 ? d.census_2011.split(";") : [];
    if (!parents.length || parents.some((p) => !doc.districts[p])) return null;
    return made(id, d.name, doc.districts[parents[0]].map((_, i) => sum(parents.map((p) => doc.districts[p][i]))), { kind: "district", state: d.state, parents, whole: d.method === "exact" });
  }
  return { get, known: (id) => Boolean(doc.states[id] || get(id)) };
}

/** The age that half of the people are younger than, as if the people of a group were spread evenly over its years. */
export function median(values, n) {
  const half = sum(values) / 2;
  for (let i = 0, before = 0; i < n; i++) {
    const here = values[i] + values[n + i];
    if (before + here >= half) return i * YEARS + ((half - before) / here) * YEARS;
    before += here;
  }
  return null;
}
/** What the foot says of births: "narrow" (fewer children under 5 than of 10 to 14), "wide" (more), or "even". */
export function foot(values, n) {
  const ratio = (values[0] + values[n]) / (values[2] + values[n + 2]);
  return ratio < 0.93 ? "narrow" : ratio > 1.07 ? "wide" : "even";
}
/** The end of the scale for these pyramids: a whole per cent, as a share. */
export const reach = (...list) => Math.ceil(Math.max(...list.flatMap((p) => p.share)) * 100) / 100;
