"""Named peaks and mountain passes in India, from the Wikidata extract in data/manual/mountains/.

make_mountains.py next to the extract queried Wikidata once (December 2026) and kept what lies inside India's official
outline (a summit on the border line if Wikidata lists India among its countries); see its docstring for the rules.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "mountains"


def _rows(path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as f:
        return [{"id": r["id"], "name": r["name"], "lon": float(r["lon"]), "lat": float(r["lat"]),
                 "elev_m": int(r["elev_m"]) if r["elev_m"] else None} for r in csv.DictReader(f)]


class Mountains(Source):
    info = SourceInfo(
        id="wikidata_mountains",
        title="Peaks and mountain passes of India in Wikidata",
        publisher="Wikidata",
        homepage="https://www.wikidata.org/wiki/Q8502",
        license="CC0 1.0 (public domain)",
        description="Position and height of every mountain, hill and pass inside India's official boundary that has "
        "an article in the English Wikipedia (heights required for peaks), extracted in December 2026. Kept by "
        "volunteers: some heights differ from the survey's by a few metres, one wrong height was corrected by hand "
        "(make_mountains.py FIX), and many passes have none.",
        used_for=["Peaks and passes on the map"],
    )

    def fetch(self, force=False):
        url = "https://query.wikidata.org/sparql"
        copy_manual(self, FOLDER, {"peaks.csv": url, "passes.csv": url}, force, transcribed_from="extract (make_mountains.py)")

    def process(self):
        peaks, passes = _rows(self.raw_dir / "peaks.csv"), _rows(self.raw_dir / "passes.csv")
        print(f"    {len(peaks)} peaks, {len(passes)} passes")
        return {"vintage": "Wikidata, December 2026", "_files": ["peaks.csv", "passes.csv"], "peaks": peaks, "passes": passes}
