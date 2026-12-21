"""India's coalfields: geological coal resources by field (Coal Directory of India 2024-25, Table 2.3).

The Coal Controller's Organisation (Ministry of Coal) publishes the directory as a PDF only, so Table 2.3 (field-wise
inventory of geological resources as on 1 April 2025, from the Geological Survey of India) was transcribed once into
data/manual/coal_directory_2025/ with its parse script, and checked against the table's state and all-India totals.
Coalfield positions are hand positions from Wikidata (CC0) or, for two, Wikipedia (CC BY-SA 4.0), one per field (see data/manual/README.md).
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "coal_directory_2025"
PDF = "https://www.coalcontroller.gov.in/files/annual_coal_directories_document/28-11-2025a-stc.pdf"
TABLE = "table2_3_coal_resources_mt.csv"
POSITIONS = "coalfield_positions.csv"


class CoalDirectory(Source):
    info = SourceInfo(
        id="coal_directory",
        title="Coal Directory of India 2024-25: field-wise geological resources of coal (Table 2.3)",
        publisher="Coal Controller's Organisation, Ministry of Coal, Government of India (figures from the "
        "Geological Survey of India)",
        homepage="https://coalcontroller.gov.in/coal-directory-india",
        license="Government of India publication (GODL-India); attribution: Coal Controller's Organisation, "
        "Ministry of Coal. Coalfield positions: Wikidata (CC0); two from Wikipedia (CC BY-SA 4.0)",
        description="Proved, indicated and inferred coal resources (million tonnes, 0-1,200 m depth) of every Indian "
        "coalfield as on 1 April 2025: 400,715 Mt in all. Transcribed from the PDF table (data/manual/README.md); "
        "the map shows the largest coalfields at a Wikidata or Wikipedia position for each.",
        used_for=["Coalfields on the map (Resources)"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {TABLE: PDF}, force)
        copy_manual(self, FOLDER, {POSITIONS: "https://www.wikidata.org/"}, force,
                    transcribed_from="hand positions (Wikidata / Wikipedia; the URL of each is in the file)")

    def process(self):
        with open(self.raw_dir / TABLE, newline="") as f:
            rows = [{"state": r["state"], "field": r["field"],
                     **{k: float(r[k]) for k in ("proved_mt", "indicated_mt", "inferred_mt", "total_mt")}}
                    for r in csv.DictReader(f)]
        with open(self.raw_dir / POSITIONS, newline="") as f:
            positions = {r["field"]: {"lat": float(r["lat"]), "lon": float(r["lon"]), "from": r["position_source"]}
                         for r in csv.DictReader(f)}
        unknown = set(positions) - {r["field"] for r in rows}
        if unknown:
            raise ValueError(f"coalfield positions for fields not in Table 2.3: {sorted(unknown)}")
        return {"vintage": "Coal Directory of India 2024-25, Table 2.3 (resources as on 1 April 2025)",
                "_files": [TABLE, POSITIONS], "as_of": "2025-04-01", "fields": rows, "positions": positions}
