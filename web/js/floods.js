// data/floods.json holds the flood lens and the districts' flood column apart from the rest, for its licence (CC BY-NC 4.0:
// no commercial use), and data/landslides.json those of landslides, for its terms. Both have one shape. These put them where the app
// expects them; without the file the app simply has no such data.

/** lenses.json's lenses with the floods lens in its place, first of the hazard event lenses. */
export function withFloodLens(lenses, floods) {
  if (!floods?.lens || lenses.some((l) => l.id === floods.lens.id)) return lenses;
  const at = lenses.findIndex((l) => l.group === floods.lens.group);
  return at < 0 ? [...lenses, floods.lens] : [...lenses.slice(0, at), floods.lens, ...lenses.slice(at)];
}

/** counties.json with the flood column after `mpi_poor` (floods.json `values` are in the order of its rows). */
export function withFloodColumn(counties, floods) {
  const { field, values } = floods || {};
  if (!counties?.rows || !field || values?.length !== counties.rows.length || counties.columns.includes(field.key)) return counties;
  const at = counties.columns.indexOf("mpi_poor") + 1 || counties.columns.length;
  const put = (list, x) => [...list.slice(0, at), x, ...list.slice(at)];
  return { ...counties, fields: put(counties.fields, field), columns: put(counties.columns, field.key),
    rows: counties.rows.map((r, i) => put(r, values[i])) };
}
