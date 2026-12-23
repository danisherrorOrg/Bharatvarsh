"""relief.json: the ground of India on a fine grid, and its long rivers, for the 3D model (web/js/ext/india3d/).

The heights are the relief_tiles source's, kept for India only (the outline is outlines.json's, India's official boundary) and
MARGIN cells around it, so that the model can be cut along the true border. Of the neighbours the file has only where
their land is: the model shows it flat and plain. Rivers are those of waters.json, simplified to what the grid can show.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web
from .outlines import points, rings_from, simplify

REQUIRES = ["relief_tiles", "outlines.json", "waters.json"]
PRODUCES = ["relief.json"]

MARGIN = 2  # cells of ground kept beyond the border
RIVER_KM = 300  # rivers of at least this length are on the model
RIVER_IN_INDIA_KM = 100  # ... and with this much of it in India
RIVER_TOLERANCE_KM = 0.8
LOWEST, HIGHEST = 0, 8700


def india_rings(outlines: dict) -> list:
    """India's outline as closed rings, map km."""
    return rings_from([points(l[2]) for l in outlines["lines"] if l[1] < 0])


def cells_inside(rings, cols: int, rows: int, step: float) -> list[bytearray]:
    """1 for every cell whose centre is inside the rings (even-odd, row by row)."""
    cross = [[] for _ in range(rows)]
    for ring in rings:
        for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
            if y0 == y1:
                continue
            lo, hi = sorted((y0, y1))
            for i in range(max(0, int(lo / step - 0.5)), min(rows, int(hi / step + 0.5) + 1)):
                y = (i + 0.5) * step
                if (y0 > y) != (y1 > y):
                    cross[i].append(x0 + (x1 - x0) * (y - y0) / (y1 - y0))
    out = [bytearray(cols) for _ in range(rows)]
    for i, xs in enumerate(cross):
        xs.sort()
        for a, b in zip(xs[::2], xs[1::2]):
            for j in range(max(0, int(a / step + 0.5)), min(cols, int(b / step + 0.5))):
                out[i][j] = 1
    return out


def grown(cells: list[bytearray], by: int) -> list[bytearray]:
    """The cells and those up to `by` steps from them, diagonals included."""
    for _ in range(by):
        rows, cols = len(cells), len(cells[0])
        out = [bytearray(r) for r in cells]
        for i, r in enumerate(cells):
            for j in range(cols):
                if r[j]:
                    for y in range(max(0, i - 1), min(rows, i + 2)):
                        for x in range(max(0, j - 1), min(cols, j + 2)):
                            out[y][x] = 1
        cells = out
    return cells


def runs(row) -> list[int]:
    """[start, length, start, length …] of the cells that are set."""
    out, j = [], 0
    while j < len(row):
        if row[j]:
            k = j
            while k < len(row) and row[k]:
                k += 1
            out += [j, k - j]
            j = k
        else:
            j += 1
    return out


def long_rivers(waters: dict, inside) -> list[dict]:
    """The named rivers of at least RIVER_KM, longest first, where they are in India (or are its border): [{name, km, parts: [[x, y, …]]}]."""
    out = []
    for r in waters["rivers"]:
        if not r["name"] or (r["length_km"] or 0) < RIVER_KM:
            continue
        parts = []
        for flat in r["parts"]:
            x = y = 0
            run = []
            for i in range(0, len(flat), 2):
                x, y = x + flat[i], y + flat[i + 1]
                p = (x * waters["unit"], y * waters["unit"])
                if inside(*p):
                    run.append(p)
                else:
                    parts.append(run)
                    run = []
            parts.append(run)
        parts = [[round(v, 1) for p in simplify(l, RIVER_TOLERANCE_KM) for v in p] for l in parts if len(l) > 1 and l[0] != l[-1]]
        if sum(math.dist(l[i : i + 2], l[i + 2 : i + 4]) for l in parts for i in range(0, len(l) - 2, 2)) >= RIVER_IN_INDIA_KM:
            out.append({"name": r["name"], "km": r["length_km"], "parts": parts})
    return sorted(out, key=lambda r: (-r["km"], r["name"]))


def make(tiles: dict, outlines: dict, waters: dict) -> dict:
    cols, rows, step, h = tiles["cols"], tiles["rows"], tiles["step_km"], tiles["h"]
    own = cells_inside(india_rings(outlines), cols, rows, step)
    kept = grown(own, MARGIN)
    near = grown(own, 1)
    inside = lambda x, y: 0 <= x < cols * step and 0 <= y < rows * step and near[int(y / step)][int(x / step)]
    heights, last = [], 0
    for i in range(rows):
        for j in range(cols):
            if kept[i][j]:
                v = h[i][j] or 0  # the sea beside the coast is at 0
                heights.append(v - last)
                last = v
    return {
        "step_km": step, "cols": cols, "rows": rows,
        "india": [runs(r) for r in kept], "h": heights,
        "land": [runs([v is not None for v in r]) for r in h],
        "highest_m": max(h[i][j] or 0 for i in range(rows) for j in range(cols) if own[i][j]),
        "rivers": long_rivers(waters, inside),
    }


def build() -> None:
    payload = load_interim_payload("relief_tiles")
    outlines, waters = (json.loads((WEB_DATA / f).read_text()) for f in ("outlines.json", "waters.json"))
    got = make(payload["data"], outlines, waters)
    write_web("relief.json", {
        "version": 1, "vintage": payload.get("vintage"), "sources": ["relief_tiles", "india_boundaries", "osm_rivers"],
        "rule": f"The mean height of the ground in squares of {got['step_km']:g} km. A peak is therefore lower here than its summit. "
                "The ground of India's neighbours is not in the file, only where their land is.",
        **got})
    print(f"    {len(got['h'])} heights, highest {got['highest_m']} m, {len(got['rivers'])} rivers")


# ------------------------------------------------------------------ check


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "relief.json"
    if not path.exists():
        return [("NOTE", "relief.json not built (India in 3D needs it; run: build relief)")]
    d, world = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    if d.get("version") != 1:
        return [("FAIL", "relief.json: version is not the contract's")]
    cols, rows, step = d["cols"], d["rows"], d["step_km"]
    if not (0 <= cols * step - world["width"] < step and 0 <= rows * step - world["height"] < step):
        return [("FAIL", f"relief.json: {cols}x{rows} cells of {step:g} km do not cover the map of world.json")]
    for key in ("india", "land"):
        if len(d[key]) != rows or any(len(r) % 2 or any(n < 1 for n in r[1::2]) or r and r[-2] + r[-1] > cols for r in d[key]):
            return [("FAIL", f"relief.json: `{key}` is not runs of cells in {rows} rows")]
    n = sum(sum(r[1::2]) for r in d["india"])
    if len(d["h"]) != n:
        return [("FAIL", f"relief.json: {len(d['h'])} heights for {n} cells")]
    v, lo, hi = 0, 9999, -9999
    for step_m in d["h"]:
        v += step_m
        lo, hi = min(lo, v), max(hi, v)
    if lo < LOWEST or not 6000 <= hi <= HIGHEST:
        return [("FAIL", f"relief.json: heights of {lo} to {hi} m; India's ground is between {LOWEST} and {HIGHEST}")]
    outline = Path(web_dir) / "outlines.json"
    if outline.exists():
        own = cells_inside(india_rings(json.loads(outline.read_text())), cols, rows, step)
        for i, r in enumerate(d["india"]):
            have = bytearray(cols)
            for a, k in zip(r[::2], r[1::2]):
                have[a:a + k] = b"\1" * k
            if any(o and not k for o, k in zip(own[i], have)):
                return [("FAIL", f"relief.json: ground of India's official outline is missing in row {i} (rebuild: build relief)")]
    return [("PASS", f"relief.json: {n} heights every {step:g} km cover India's official outline, 0 to {hi} m, {len(d['rivers'])} rivers, {path.stat().st_size / 1e3:.0f} kB")]
