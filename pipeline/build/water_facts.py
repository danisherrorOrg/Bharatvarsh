"""What the outlines and the river lines cannot say, by hand from Wikipedia → waters.json (a helper, not a builder).

* data/manual/water_bodies/figures.csv: the published area of a lake whose mapped outline is only a part of it (HydroLAKES drew
  Tehri and Sardar Sarovar before they had filled, OpenStreetMap one arm of Vembanad). The outline stays as mapped.
* data/manual/river_lengths/about.csv: where a great river starts and ends, its states and its main tributaries.
"""

from __future__ import annotations

import csv

from ..core.paths import ROOT

FIGURES = ROOT / "data" / "manual" / "water_bodies" / "figures.csv"
ABOUT = ROOT / "data" / "manual" / "river_lengths" / "about.csv"
# HydroLAKES divides the volume of the full lake by the area it mapped. No lake of India is this deep on average (Tehri, behind the
# country's tallest dam, comes to about 84 m with its published area): such a depth is a wrong area or volume.
DEEPEST_MEAN_M = 100


def _rows(path) -> list[dict]:
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def lake_figures() -> dict[str, dict]:
    """Lake id → {area_km2, note: [English, Hindi] or null, source}."""
    return {r["id"]: {"area_km2": float(r["area_km2"]), "note": [r["note"], r["note_hi"]] if r["note"] else None, "source": r["source"]}
            for r in _rows(FIGURES)}


def believable(lake_id, volume, depth, figures: dict) -> tuple:
    """(volume, mean depth) without what cannot be right: null, not a guess."""
    if str(lake_id) in figures:  # the depth was worked out with the area that is wrong
        return volume, None
    if depth is not None and depth > DEEPEST_MEAN_M:
        return None, None
    return volume, depth


def river_facts() -> dict[str, dict]:
    """River → {source, ends: [English, Hindi], states: [abbr], tributaries: [[English, Hindi]], url}."""
    split = lambda s: [x.strip() for x in s.split(";") if x.strip()]  # noqa: E731
    return {r["name"]: {"source": [r["source"], r["source_hi"]], "ends": [r["ends"], r["ends_hi"]], "states": r["states"].split(),
                        "tributaries": [list(p) for p in zip(split(r["tributaries"]), split(r["tributaries_hi"]), strict=True)], "url": r["url"]}
            for r in _rows(ABOUT)}
