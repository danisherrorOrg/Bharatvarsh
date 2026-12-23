// "Cite this": one line that names what is shown, whose figures they are, and where it was seen. No DOM: tested in Node.

/** sources: [{title, publisher, vintage}] of sources.json; date: a Date; url: the address of the view. */
export function citation({ what, sources = [], url, date = new Date() }) {
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const from = sources.map((s) => [s.publisher, s.title, s.vintage && !s.title.includes(s.vintage) ? s.vintage : null].filter(Boolean).join(", "));
  return `${what}. ${from.length ? `Data: ${from.join("; ")}. ` : ""}Shown by Bharatvarsh, ${url} (seen ${day}).`;
}
