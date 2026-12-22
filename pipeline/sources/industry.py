"""Factories: India's oil refineries (PPAC, with their capacity) and a hand-placed list of its major steel plants, car plants,
cement centres and textile centres.

* `ppac_refineries`: PPAC Ready Reckoner FY 2025-26, Table 4.1 (installed capacity of every refinery on 1 April 2026 and
  crude oil processed), transcribed into data/manual/ppac_rr_2026/table4_1_refineries.csv (see data/manual/README.md).
* `industry_centres`: data/manual/industry/positions.csv, made by make_positions.py next to it from centres_list.csv. Each
  site has a Wikipedia page its position comes from and a page that says what is made there (checked by the script).

No open dataset lists India's factories with positions: OpenStreetMap tags few of them by product, Wikidata has about a
hundred, and the Global Energy Monitor's steel and cement trackers state no open licence on their pages (checked
2026-12-22). Both lists stand in for that and say so.
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

PPAC_PDF = "https://ppac.gov.in/download.php?file=rep_studies/1784899305_The_PPAC_Ready_Reckoner_FY_2025%E2%80%9326_Final.pdf"
REFINERY_TABLE = "table4_1_refineries.csv"
POSITIONS = "positions.csv"
KINDS = ("refinery", "steel", "car", "cement", "textile")


def _rows(path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def _positions(path) -> list[dict]:
    rows = [{**r, "lat": float(r["lat"]), "lon": float(r["lon"])} for r in _rows(path)]
    bad = {r["type"] for r in rows} - set(KINDS)
    if bad:
        raise ValueError(f"{POSITIONS}: unknown types {sorted(bad)}")
    return rows


class PpacRefineries(Source):
    info = SourceInfo(
        id="ppac_refineries",
        title="Refineries: installed capacity and crude oil processing (PPAC Ready Reckoner FY 2025-26, Table 4.1)",
        publisher="Petroleum Planning & Analysis Cell (PPAC), Ministry of Petroleum and Natural Gas",
        homepage="https://ppac.gov.in/",
        license="Government of India publication (GODL-India); attribution: PPAC, MoPNG. Positions: Wikipedia (CC BY-SA "
        "4.0)",
        description="The installed capacity of each of India's 23 refineries on 1 April 2026 (provisional; 258.1 million "
        "tonnes a year in all) and the crude oil each processed in 2024-25 and 2025-26. Reliance's two Jamnagar "
        "refineries (DTA and SEZ) stand side by side and are drawn as one. The Cauvery Basin Refinery (Nagapattinam, "
        "0 capacity in the table while it is rebuilt) is not drawn.",
        used_for=["Factories: oil refineries (Resources)"],
    )

    def fetch(self, force=False):
        copy_manual(self, "ppac_rr_2026", {REFINERY_TABLE: PPAC_PDF}, force)
        copy_manual(self, "industry", {POSITIONS: "https://en.wikipedia.org/"}, force,
                    transcribed_from="positions from Wikipedia (make_positions.py; the URL of each is in the file)")

    def process(self):
        table = [{"refinery": r["refinery"], "company": r["company"], "capacity": float(r["capacity_mmtpa_2026"]),
                  "crude_2024_25": float(r["crude_mmt_2024_25"]), "crude_2025_26": float(r["crude_mmt_2025_26"])}
                 for r in _rows(self.raw_dir / REFINERY_TABLE)]
        pos = {r["name"]: r for r in _positions(self.raw_dir / POSITIONS) if r["type"] == "refinery"}
        out, unplaced = [], []
        for r in table:
            if r["capacity"] <= 0:
                unplaced.append(r["refinery"])
                continue
            key = r["refinery"].split(" (")[0]  # the two Jamnagar rows share one position
            if key not in pos:
                raise ValueError(f"refinery {r['refinery']} has no position in {POSITIONS}")
            p = pos[key]
            out.append({**r, "site": key, "state": p["state"], "lat": p["lat"], "lon": p["lon"], "position_source": p["position_source"]})
        print(f"    {len(out)} refinery rows ({sum(r['capacity'] for r in out):.1f} MMTPA); not drawn: {unplaced}")
        return {"vintage": "PPAC Ready Reckoner FY 2025-26 (capacity on 1 April 2026, provisional)",
                "_files": [REFINERY_TABLE, POSITIONS], "refineries": out, "not_drawn": unplaced}


class IndustryCentres(Source):
    info = SourceInfo(
        id="industry_centres",
        title="Major steel plants, car plants, cement centres and textile centres of India (hand-placed list)",
        publisher="Compiled for this project from Wikipedia",
        homepage="https://en.wikipedia.org/",
        license="Wikipedia: CC BY-SA 4.0 (each row names its pages)",
        description="The integrated steel plants of SAIL, RINL, NMDC, Tata Steel, JSW, Jindal Steel and AM/NS India; the "
        "car assembly plants of the main makers; towns known for their large cement works; and the main textile, "
        "knitwear and silk centres. Each site is placed at its Wikipedia coordinate (the plant's own, or else its town's) "
        "and kept only where a Wikipedia article says what is made there. Not a complete list, and no capacities.",
        used_for=["Factories: steel, cars, cement and textiles (Resources)"],
    )

    def fetch(self, force=False):
        copy_manual(self, "industry", {POSITIONS: "https://en.wikipedia.org/"}, force,
                    transcribed_from="positions from Wikipedia (make_positions.py; the URL of each is in the file)")

    def process(self):
        sites = [r for r in _positions(self.raw_dir / POSITIONS) if r["type"] != "refinery"]
        print("    " + ", ".join(f"{k} {sum(r['type'] == k for r in sites)}" for k in KINDS[1:]))
        return {"vintage": "Compiled 2026-12-22", "_files": [POSITIONS], "sites": sites}
