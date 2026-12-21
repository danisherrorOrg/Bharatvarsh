"""India's major metal-mining centres: a hand-placed list (data/manual/metal_mines/positions.csv).

No open source gives India's metal mines with usable positions. USGS MRDS (https://mrdata.usgs.gov/mrds/) has 781 Indian
records, but many share one made-up point per state (five mines at 24.75943/85.59235) and others are far off (Daitari by
~100 km, Panchpatmali by ~150 km). So each centre here has its own checked position with its URL, and a URL that says what
is mined there. The Indian Bureau of Mines publishes output by state, not by mine, so there are no production figures.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FILE = "positions.csv"


class MetalMines(Source):
    info = SourceInfo(
        id="metal_mines",
        title="Major metal-mining centres of India (hand-placed list)",
        publisher="Compiled for this project from Wikipedia and the USGS Mineral Resources Data System",
        homepage="https://mrdata.usgs.gov/mrds/",
        license="Wikipedia: CC BY-SA 4.0; USGS MRDS: public domain (U.S. Government work)",
        description="Nineteen well-known iron, copper, lead-zinc, bauxite, chromite, manganese, gold and uranium mining "
        "centres, each with the page its position comes from. Not a complete list: Rampura Agucha (Rajasthan), India's "
        "largest zinc mine, is missing because no page gives a reliable position for it. No production figures.",
        used_for=["Metal mines on the map (Resources)"],
    )

    def fetch(self, force=False):
        copy_manual(self, "metal_mines", {FILE: self.info.homepage}, force,
                    transcribed_from="hand positions (Wikipedia / USGS MRDS; the URL of each is in the file)")

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            mines = [{**r, "lat": float(r["lat"]), "lon": float(r["lon"])} for r in csv.DictReader(f)]
        return {"vintage": "Compiled 2026-12-21", "_files": [FILE], "mines": mines}
