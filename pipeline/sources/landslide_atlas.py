"""Landslide Atlas of India (NRSC/ISRO, February 2023): its rank of 147 hill districts by how much is exposed to landslides.

Table 3 of the PDF, copied to data/manual/landslide_atlas. The atlas may be reproduced for educational or non-profit purposes with its
citation, and NOT for commercial use (its page "Reproduction"), so the built figures stay in a file of their own, landslides.json.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .nfhs5 import STATES as NFHS_STATES

URL = "https://www.isro.gov.in/media_isro/pdf/LandslideAtlas_2023.pdf"
FILE = "exposure_rank.csv"
LADAKH = {"Kargil", "Leh-ladakh"}  # the atlas has them under Jammu and Kashmir
DISTRICTS = 147
STATES = {" ".join(k.lower().replace("&", "and").split()): v for k, v in NFHS_STATES.items()}


class LandslideAtlas(Source):
    info = SourceInfo(
        id="landslide_atlas",
        title="Landslide Atlas of India: districts by exposure to landslides",
        publisher="National Remote Sensing Centre, Indian Space Research Organisation (ISRO)",
        homepage="https://www.isro.gov.in/Landslide_Atlas_India.html",
        license="© 2023 NRSC/ISRO. May be reproduced for educational or non-profit purposes with the citation; no commercial use. Cite: "
        "Jain, Roy, Martha, Jalan and Nanda (2023), Landslide Atlas of India, NRSC special publication NRSC-RSA-GSG-GMED-FEB 2023-TR-0002167-V1.0",
        description="Rank of 147 districts in the hills of 17 states and 2 union territories by what landslides can hit there: 1 is the "
        "most exposed. ISRO worked it out from the landslides it mapped from satellite pictures and from the people, workers and houses of "
        "each district. The districts are those of about 2001. Copied from table 3 (data/manual/README.md).",
        used_for=["Landslide lens", "District landslide ranks"],
    )

    def fetch(self, force=False):
        copy_manual(self, "landslide_atlas", {FILE: URL}, force)

    def process(self):
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = [{"state": "IN-LA" if r["district"] in LADAKH else STATES[r["state"].lower().replace("&", "and")], "name": r["district"],
                     "rank": int(r["rank"])} for r in csv.DictReader(f)]
        if [r["rank"] for r in rows] != list(range(1, DISTRICTS + 1)):
            raise ValueError(f"landslide atlas: expected the ranks 1 to {DISTRICTS}, once each and in order")
        return {"vintage": "Landslide Atlas of India, February 2023", "_files": [FILE], "districts": rows}
