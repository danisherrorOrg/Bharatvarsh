"""Hindi names of districts, rivers, towns, stations, heritage sites and other places, from the Wikidata extract in
data/manual/hindi_names/ (make_hindi_names.py next to it queried Wikidata once, December 2026).
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "hindi_names"
FILES = ["districts.csv", "places.csv", "rivers.csv"]


class HindiNames(Source):
    info = SourceInfo(
        id="wikidata_hindi_names",
        title="Hindi names of places in India in Wikidata",
        publisher="Wikidata",
        homepage="https://www.wikidata.org/wiki/Q1149652",
        license="CC0 1.0 (public domain)",
        description="The Hindi labels of India's districts and rivers, and of the towns, stations, peaks, dams, heritage sites, "
        "parks and zoos on the map that have one, extracted in December 2026. Written by volunteers: a few are spelled in "
        "another way than on signboards.",
        used_for=["Finding places by their Hindi name, and the Hindi interface"],
    )

    def fetch(self, force=False):
        url = "https://query.wikidata.org/sparql"
        copy_manual(self, FOLDER, dict.fromkeys(FILES, url), force, transcribed_from="extract (make_hindi_names.py)")

    def process(self):
        rows = {}
        for name in FILES:
            with open(self.raw_dir / name, encoding="utf-8", newline="") as f:
                rows[name] = list(csv.DictReader(f))
        out = {"districts": [{"state": r["state"], "name": r["name"], "hi": r["hi"]} for r in rows["districts.csv"]],
               "places": {r["id"]: r["hi"] for r in rows["places.csv"]}, "rivers": {r["name"]: r["hi"] for r in rows["rivers.csv"]}}
        print("    " + ", ".join(f"{len(v)} {k}" for k, v in out.items()))
        return {"vintage": "Wikidata, December 2026", "_files": FILES, **out}
