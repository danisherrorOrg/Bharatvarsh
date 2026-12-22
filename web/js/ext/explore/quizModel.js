// The quiz's questions and how an answer is judged. No DOM, so tests/test_explore_js.py runs it in Node.
const CITY_KM = 75; // a click this near a city finds it
const MIN_CELLS = 3; // a state or district of fewer hexes is too small to click fairly

function shuffled(list, rnd) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** n different questions of a kind: [{kind, name, cells, state (the state a district is asked in, or null)}]. */
export function questions(w, cities, kind, n, rnd = Math.random) {
  const { owner, county, counties, states } = w.raw;
  if (kind === "cities") {
    return shuffled(cities.slice(0, 60), rnd).slice(0, n).map((c) => ({ kind, name: c.name, cells: c.footprint?.length ? c.footprint : [c.cell], cell: c.cell, state: null }));
  }
  const cells = new Map(), of = kind === "states" ? owner : county;
  of.forEach((k, i) => { if (k >= 0 && owner[i] >= 0) cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); });
  const all = [...cells].filter(([, c]) => c.length >= MIN_CELLS).map(([k, c]) => {
    if (kind === "states") return { kind, key: k, name: states[k].name, cells: c, state: null };
    return { kind, key: k, name: counties[k].name, cells: c, state: states.findIndex((s) => s.code === counties[k].state) };
  }).filter((q) => !/no district data/.test(q.name));
  return shuffled(all, rnd).slice(0, n);
}

/** A click on hex `cell`: {ok, km (to the place's nearest hex, null: not on Indian land), clicked (the name of what was hit)}. */
export function judge(w, q, cell) {
  const { owner, county, counties, states } = w.raw, g = w.grid;
  if (!(cell >= 0) || !(owner[cell] >= 0)) return { ok: false, km: null, clicked: null };
  const km = Math.min(...(q.kind === "cities" ? [q.cell] : q.cells).map((c) => Math.hypot(g.cx(c) - g.cx(cell), g.cy(c) - g.cy(cell))));
  const state = states[owner[cell]].name, district = counties[county[cell]]?.name;
  if (q.kind === "cities") return { ok: km <= CITY_KM, km, clicked: district ? `${district}, ${state}` : state };
  const hit = q.kind === "states" ? owner[cell] === q.key : county[cell] === q.key;
  return { ok: hit, km: hit ? 0 : km, clicked: q.kind === "states" ? state : district || state };
}
