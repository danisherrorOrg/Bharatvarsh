"""The ground of the illustrated city maps, and the landmarks on them (data/manual/city_maps/).

Streets, water, city walls and buildings come from Overture Maps, which is mostly OpenStreetMap; the heights from the Terrain
Tiles. Overture's files are hundreds of GB in a format that Python's standard library cannot read, so the extract is made once by
make_city_maps.py next to the files and committed; see data/manual/README.md. landmarks.json is written by hand.
"""

from __future__ import annotations

import json

from ..core.paths import MANUAL
from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "city_maps"
LANDMARKS = "landmarks.json"


class CityMaps(Source):
    info = SourceInfo(
        id="city_maps",
        title="The ground of the illustrated city maps",
        publisher="© OpenStreetMap contributors, Overture Maps Foundation; heights: Terrain Tiles",
        homepage="https://docs.overturemaps.org/attribution/",
        license="Open Database License (ODbL) 1.0; attribution: © OpenStreetMap contributors, Overture Maps Foundation. "
        "Some buildings: Microsoft (ODbL) and Google Open Buildings (CC BY 4.0). The facts about landmarks: Wikipedia, CC BY-SA 4.0",
        description="Streets, railways, water, city walls and buildings of sixteen cities from Overture Maps' release of December 2026, "
        "thinned to what a picture can show, with the ground's height every 100 m. Landmarks were placed by hand.",
        used_for=["Illustrated city maps"],
    )

    def fetch(self, force=False):
        names = sorted(p.name for p in (MANUAL / FOLDER).glob("*.json"))
        copy_manual(self, FOLDER, {n: "https://docs.overturemaps.org/" for n in names}, force,
                    transcribed_from="Overture Maps extract (make_city_maps.py)")

    def process(self):
        marks = json.loads((self.raw_dir / LANDMARKS).read_text(encoding="utf-8"))
        ground = {slug: json.loads((self.raw_dir / f"{slug}.json").read_text(encoding="utf-8")) for slug in marks}
        return {"vintage": "Overture Maps 2026-12-16; OpenStreetMap, December 2026", "_files": [LANDMARKS, *(f"{s}.json" for s in marks)],
                "cities": [{"slug": s, **m, "ground": ground[s]} for s, m in marks.items()]}
