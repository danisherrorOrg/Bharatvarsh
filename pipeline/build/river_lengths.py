"""The full length of the great rivers, source to mouth, onto the rivers of waters.json (a helper, not a builder).

OpenStreetMap maps a river in pieces and stops where the extract does, so the longest piece of the Tungabhadra is 266 km of a
river of 531. data/manual/river_lengths/lengths.csv has the published lengths. Every piece of such a river gets the same
`full_km`: the pieces near its longest one; a namesake far away (a second Kaveri in Gujarat) gets none.
"""

from __future__ import annotations

import csv

from ..core.paths import ROOT

LENGTHS = ROOT / "data" / "manual" / "river_lengths" / "lengths.csv"
JOIN_KM = 140  # unmapped stretches of these rivers are up to 135 km (Subarnarekha); the nearest namesake is 165 km away


def read_lengths() -> dict[str, int]:
    with LENGTHS.open(encoding="utf-8", newline="") as f:
        return {r["name"]: int(r["length_km"]) for r in csv.DictReader(f)}


def _points(river: dict, unit: float) -> list[tuple[float, float]]:
    out = []
    for p in river["parts"]:
        x = y = 0
        line = []
        for k in range(0, len(p) - 1, 2):
            x, y = x + p[k], y + p[k + 1]
            line.append((x * unit, y * unit))
        out += [pt for i, pt in enumerate(line) if i % 4 == 0 or i == len(line) - 1]
    return out


def add_full_lengths(rivers: list[dict], unit: float, lengths: dict[str, int] | None = None) -> None:
    """Give each piece of a river in `lengths` its `full_km`, in place."""
    for name, km in (read_lengths() if lengths is None else lengths).items():
        pieces = sorted((r for r in rivers if r["name"] == name), key=lambda r: -(r["length_km"] or 0))
        if not pieces:
            continue
        have, left = _points(pieces[0], unit), [(r, _points(r, unit)) for r in pieces[1:]]
        pieces[0]["full_km"] = km
        while True:
            near = [(r, pts) for r, pts in left if any((x - a) ** 2 + (y - b) ** 2 <= JOIN_KM ** 2 for x, y in pts for a, b in have)]
            if not near:
                break
            for r, pts in near:
                r["full_km"] = km
                have += pts
            left = [x for x in left if all(x[0] is not r for r, _ in near)]
