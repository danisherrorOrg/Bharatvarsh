// Spelling-tolerant matching for the search box, used only when nothing matches as typed ("hydrabad" → Hyderabad).

/** Edits (insert, delete, replace, swap two neighbours) that turn `q` into the start of `word`. */
function prefixDistance(q, word) {
  // Only the first q.length + 2 letters can matter: more would cost more edits than any query is allowed.
  const w = word.slice(0, q.length + 2);
  let before = null;
  let prev = Array.from({ length: w.length + 1 }, (_, j) => j);
  for (let i = 1; i <= q.length; i++) {
    const row = [i];
    for (let j = 1; j <= w.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (q[i - 1] === w[j - 1] ? 0 : 1));
      if (before && j > 1 && q[i - 1] === w[j - 2] && q[i - 2] === w[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = prev;
    prev = row;
  }
  return Math.min(...prev);
}

/** Mistakes allowed: none in short words (too many places would match), one from 4 letters, two from 8. */
const allowed = (q) => (q.length < 4 ? 0 : q.length < 8 ? 1 : 2);

/**
 * How far the query is from the closest run of words in `names` (normalised strings), or -1 when it is too far.
 * The first letter must be right: people rarely miss it, and it keeps unrelated names out.
 */
export function fuzzyDistance(q, names) {
  const max = allowed(q);
  if (!max) return -1;
  let best = max + 1;
  for (const name of names) {
    if (!name) continue;
    for (let at = 0; at >= 0; at = name.indexOf(" ", at) + 1 || -1) {
      if (name[at] === q[0]) best = Math.min(best, prefixDistance(q, name.slice(at)));
    }
  }
  return best > max ? -1 : best;
}
