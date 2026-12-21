"""District Flood Severity Index (DFSI) of the India Flood Inventory with Impacts, 1967-2023 (IIT Delhi and IMD).

Zenodo record 16994648, one CSV: district, state, DFSI. The licence is CC BY-NC 4.0: attribution, and NO COMMERCIAL
USE, unlike the project's other sources. To drop the layer, remove this source from counties.py and lenses.py.
"""

from __future__ import annotations

import csv
from collections import Counter

from ..core.source import Source, SourceInfo
from .nfhs5 import STATES as NFHS_STATES

RECORD = "https://zenodo.org/records/16994648"
URL = "https://zenodo.org/api/records/16994648/files/DFSI.csv/content"
STATES = {**{k.upper(): v for k, v in NFHS_STATES.items()}, "ANDAMAN & NICOBAR": "IN-AN", "DELHI": "IN-DL",
          "DADRA & NAGAR HAVE": "IN-DH"}
PARTS_OF_POK = {("IN-JK", "Mirpur"), ("IN-JK", "Muzaffarabad")}  # no figures for the rest of PoK, so not used

# Six names belong to two districts in different states (Aurangabad, Balrampur, Bilaspur, Hamirpur, Pratapgarh, Raigarh).
# The file lists each of them twice in both states with two different values, so which value is whose is unknown.


class FloodSeverity(Source):
    info = SourceInfo(
        id="flood_severity",
        title="District Flood Severity Index (India Flood Inventory with Impacts, 1967–2023)",
        publisher="Saharia et al., Indian Institute of Technology Delhi, from India Meteorological Department records",
        homepage=RECORD,
        license="CC BY-NC 4.0 (non-commercial use only); cite doi:10.1007/s11069-025-07493-9 and "
        "doi:10.1007/s11069-021-04698-6",
        description="One index per district that combines the floods recorded by the India Meteorological Department "
        "from 1967 to 2023: people killed and injured, the area flooded, how long floods lasted and how many people "
        "live there (Saharia et al. 2025). A relative score without a unit. Recorded floods depend on reporting. The "
        "file gives two conflicting values for 12 districts that share a name with one in another state (such as "
        "Aurangabad and Bilaspur); those are left out.",
        used_for=["Flood severity lens", "District flood figures"],
    )

    def fetch(self, force=False):
        self.download(URL, "DFSI.csv", force=force)

    def process(self):
        rows = []
        with open(self.raw_dir / "DFSI.csv", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                st, name = STATES[r["State_Name"].strip()], " ".join(r[""].split())
                if (st, name) not in PARTS_OF_POK:
                    rows.append({"state": st, "name": name, "dfsi": float(r["DFSI"]) if r["DFSI"].strip() else None})
        twice = Counter((r["state"], r["name"]) for r in rows)
        rows = list({(r["state"], r["name"]): {**r, "dfsi": r["dfsi"] if twice[(r["state"], r["name"])] == 1 else None}
                     for r in rows}.values())
        if not 700 <= len(rows) <= 760:
            raise ValueError(f"expected about 740 districts in DFSI.csv, got {len(rows)}")
        return {"vintage": "India Flood Inventory v4 (1967–2023)", "_files": ["DFSI.csv"], "districts": rows}
