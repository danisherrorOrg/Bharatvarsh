"""WRI Global Power Plant Database v1.3: India's power plants (replaces EIA-860M).

The database is one CSV inside a zip on WRI's data portal. v1.3 (June 2021) is the last release: WRI stopped
updating it, so Indian capacities are as of 2019 (the CEA rows) and plants built since are missing. The builder
says so in every power-plant type's description.
https://datasets.wri.org/dataset/globalpowerplantdatabase
"""

from __future__ import annotations

import csv
import io
import zipfile

from ..core.source import Source, SourceInfo

URL = "https://wri-dataportal-prod.s3.amazonaws.com/manual/global_power_plant_database_v_1_3.zip"
ZIP = "global_power_plant_database_v_1_3.zip"
CSV = "global_power_plant_database.csv"
FUELS = {"Coal": "coal", "Gas": "gas", "Oil": "oil", "Nuclear": "nuclear", "Hydro": "hydro", "Solar": "solar",
         "Wind": "wind", "Biomass": "biomass", "Waste": "waste", "Storage": "storage", "Other": "other"}
# Positions wrong in the source, by gppd_idnr: (lat, lon, where the right one comes from).
COORD_FIX = {
    # Solapur STPP (NTPC, 1,320 MW) is at Fatatewadi, Solapur district, Maharashtra; v1.3 puts it in Himachal
    # Pradesh (31.7537N, 77.246E).
    "IND0000536": (17.55444, 75.98306, "https://en.wikipedia.org/wiki/Solapur_Super_Thermal_Power_Station"),
}


def _num(v: str) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


class WriGppd(Source):
    info = SourceInfo(
        id="wri_gppd",
        title="Global Power Plant Database v1.3 (India)",
        publisher="World Resources Institute",
        homepage="https://datasets.wri.org/dataset/globalpowerplantdatabase",
        license="CC BY 4.0",
        description="Every Indian power plant in WRI's database: 1,589 plants with capacity, fuel, position and "
        "owner. Coal, gas, hydro and nuclear plants come from the Central Electricity Authority (capacity as of 2019); "
        "solar from Wiki-Solar and wind from CDM project filings, both incomplete. v1.3 (2021) is the final release, "
        "so plants built after 2019 are missing.",
        used_for=["Power plants on the map (Resources)", "Energy by state"],
    )

    def fetch(self, force=False):
        self.download(URL, ZIP, force=force, expect_binary=True)

    def process(self):
        with zipfile.ZipFile(self.raw_dir / ZIP) as z:
            text = z.read(CSV).decode("utf-8")
        plants = []
        for r in csv.DictReader(io.StringIO(text)):
            if r["country"] != "IND":
                continue
            others = [FUELS.get(r[k], r[k].lower()) for k in ("other_fuel1", "other_fuel2", "other_fuel3") if r[k]]
            gen = next(((y, _num(r[f"generation_gwh_{y}"])) for y in range(2019, 2012, -1)
                        if _num(r.get(f"generation_gwh_{y}"))), (None, None))
            lat, lon = _num(r["latitude"]), _num(r["longitude"])
            if r["gppd_idnr"] in COORD_FIX:
                lat, lon, _ = COORD_FIX[r["gppd_idnr"]]
            plants.append({
                "id": r["gppd_idnr"], "name": " ".join(r["name"].split()), "mw": _num(r["capacity_mw"]),
                "lat": lat, "lon": lon,
                "fuel": FUELS.get(r["primary_fuel"], r["primary_fuel"].lower()), "other_fuels": others,
                "year": int(float(r["commissioning_year"])) if _num(r["commissioning_year"]) else None,
                "owner": r["owner"] or None, "source": r["source"] or None,
                "capacity_year": int(float(r["year_of_capacity_data"])) if _num(r["year_of_capacity_data"]) else None,
                "generation_gwh": gen[1], "generation_year": gen[0],
            })
        print(f"    {len(plants)} Indian plants")
        return {"vintage": "WRI Global Power Plant Database v1.3 (June 2021; Indian capacities as of 2019)",
                "_files": [ZIP], "plants": plants}
