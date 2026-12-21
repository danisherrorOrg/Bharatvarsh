"""Crude oil and natural gas production by state and offshore area (PPAC Ready Reckoner FY 2025-26).

PPAC (Ministry of Petroleum and Natural Gas) gives state-wise production only in its Ready Reckoner PDF (the Excel
download needs a login), so Tables 2.5A (crude oil incl. condensate, thousand tonnes) and 3.5A (natural gas, gross
production, million standard cubic metres) were copied once into data/manual/ppac_rr_2026/ and checked against the
tables' totals. Each producing area is placed at its main field or the town its fields are run from; those hand
positions (Wikipedia / Wikidata, URL per row) are in the same folder (see data/manual/README.md).
"""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "ppac_rr_2026"
PDF = ("https://ppac.gov.in/download.php?file=rep_studies/"
       "1784899305_The_PPAC_Ready_Reckoner_FY_2025%E2%80%9326_Final.pdf")
CRUDE = "table2_5a_crude_oil_tmt.csv"
GAS = "table3_5a_natural_gas_mmscm.csv"
POSITIONS = "field_positions.csv"


def _read(path) -> list[dict]:
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


class PpacOilGas(Source):
    info = SourceInfo(
        id="ppac_oil_gas",
        title="PPAC Ready Reckoner FY 2025-26: state-wise crude oil and natural gas production (Tables 2.5A, 3.5A)",
        publisher="Petroleum Planning & Analysis Cell, Ministry of Petroleum and Natural Gas, Government of India "
        "(figures from ONGC, Oil India and DGH)",
        homepage="https://ppac.gov.in/",
        license="Government of India publication (GODL-India); attribution: PPAC, MoPNG. Field positions: "
        "Wikipedia (CC BY-SA 4.0) / Wikidata (CC0)",
        description="Crude oil and condensate (thousand tonnes) and gross natural gas production (million standard "
        "cubic metres) for 2019-20 to 2025-26, by onshore state, coal-bed methane state and offshore area. Copied "
        "from the PDF tables (data/manual/README.md); each producing area is shown at its main field.",
        used_for=["Oil and gas fields on the map (Resources)"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {CRUDE: PDF, GAS: PDF}, force)
        copy_manual(self, FOLDER, {POSITIONS: "https://en.wikipedia.org/"}, force,
                    transcribed_from="hand positions (Wikipedia / Wikidata; the URL of each is in the file)")

    def process(self):
        crude, gas, pos = (_read(self.raw_dir / n) for n in (CRUDE, GAS, POSITIONS))
        years = [k for k in crude[0] if k != "area"]

        def series(r):
            return {y: float(r[y]) for y in years}

        positions = {}
        for r in pos:
            positions[r["area"]] = {"name": r["name"], "state": r["state"], "lat": float(r["lat"]),
                                    "lon": float(r["lon"]), "offshore": r["offshore"] == "1",
                                    "from": r["position_source"], "note": r["note"] or None}
        areas = {r["area"] for r in crude} | {r["area"] for r in gas}
        if set(positions) - areas:
            raise ValueError(f"positions for areas not in the tables: {sorted(set(positions) - areas)}")
        return {
            "vintage": "PPAC Ready Reckoner FY 2025-26, Tables 2.5A and 3.5A",
            "_files": [CRUDE, GAS, POSITIONS],
            "years": years,
            "crude_tmt": {r["area"]: series(r) for r in crude},
            "gas_mmscm": {r["area"]: {"kind": r["kind"], **series(r)} for r in gas},
            "positions": positions,
        }
