"""Transport hubs as tile improvements: India's major ports (cargo tonnes) and airports (passengers).

Two sources:

* `mopsw_ports`  – cargo handled at the twelve Major Ports in 2024-25, from the Ministry of Ports, Shipping and
                   Waterways' monthly report for March 2025 (Table 1), transcribed into data/manual/mopsw_ports_2025/
                   with a hand position per port (shipmin.gov.in does not answer scripts; the copy read was the Internet
                   Archive's capture of the PDF).
* `aai_airports` – total passengers (domestic + international) per airport in 2024-25, from the Airports Authority of
                   India's traffic Annexure III-C (transcribed into data/manual/aai_traffic_2025/; aai.aero now serves
                   only a JavaScript app, so the copy read was the Internet Archive's capture of AAI's PDF), placed with
                   OurAirports (public domain) by IATA code.
"""

from __future__ import annotations

import csv
import io
import re

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

ARCHIVE = "http://web.archive.org/web/"
PORTS_PDF = ARCHIVE + "2025id_/https://shipmin.gov.in/sites/default/files/Report%20Monthly%20Major%20Port%20March%202025.pdf"
AAI_PDF = ARCHIVE + "20250428122509id_/https://www.aai.aero/sites/default/files/traffic-news/Mar2k25Annex3.pdf"
OURAIRPORTS = "https://davidmegginson.github.io/ourairports-data/airports.csv"

# AAI names that do not match an OurAirports municipality or airport name by themselves → OurAirports ident
# (ICAO) codes. Juhu has no IATA code.
AAI_IDENT = {
    "AYODHYA": "IN-0025", "KOZHIKODE": "VOCL", "RAJKOT (HIRASAR)": "VAHS", "RAJKOT": "VARK", "DELHI": "VIDP",
    "SAFDARJUNG": "VIDD", "HYDERABAD (GHIAL)": "VOHS", "HYDERABAD (BEGUMPET)": "VOHY", "MUMBAI (MIAL)": "VABB",
    "PATNA": "VEPT", "AGRA": "VIAG", "BARAPANI (SHILLONG)": "VEBI", "GAGGAL (KANGRA)": "VIGG", "HUBBALI": "VAHB",
    "JUHU": "VAJJ", "MOHANBARI (DIBRUGARH)": "VEMN", "AIZAWL(LENGPUI)": "VELP", "NASIK (HAL OZAR)": "VAOZ",
    "SHIVAMOGGA": "IN-0301", "BENGALURU (HAL)": "VOBG", "BENGALURU (BIAL)": "VOBL", "GOA": "VOGO", "GOA (MOPA)": "VOGA",
    "COOCHBEHER": "VECO", "CUDDAPAH": "VOCP", "KOTA": "VIKO", "MYSURU": "VOMY", "PUDUCHERRY": "VOPC",
    "SHOLAPUR": "VASL", "MUNDRA": "VAMA", "PITHORAGARH": "VIDF", "VIJAYANAGAR": "VOJV",
}


def _norm(s: str) -> str:
    return re.sub(r"[^A-Z]", "", s.upper())


class MopswPorts(Source):
    info = SourceInfo(
        id="mopsw_ports",
        title="Cargo handled at Major Ports, April-March 2024-25 (MoPSW monthly report, March 2025, Table 1)",
        publisher="Ministry of Ports, Shipping and Waterways, Government of India",
        homepage="https://shipmin.gov.in/",
        license="Government of India publication (GODL-India); attribution: Ministry of Ports, Shipping and "
        "Waterways. Port positions: Wikipedia (CC BY-SA 4.0) / Wikidata (CC0)",
        description="Overseas, coastal and total cargo (tonnes) at the twelve Major Ports in 2024-25 and 2023-24, "
        "with Syama Prasad Mookerjee Port split into its Kolkata Dock System and Haldia Dock Complex: 853.6 million "
        "tonnes in all. Major Ports carry a little over half of India's sea cargo; the private and state ports "
        "(Mundra, Sikka, Krishnapatnam ...) are not in this table.",
        used_for=["Ports on the map"],
    )
    FOLDER = "mopsw_ports_2025"
    TABLE = "table1_major_ports_cargo_tonnes.csv"
    POSITIONS = "port_positions.csv"

    def fetch(self, force=False):
        copy_manual(self, self.FOLDER, {self.TABLE: PORTS_PDF}, force)
        copy_manual(self, self.FOLDER, {self.POSITIONS: "https://en.wikipedia.org/"}, force,
                    transcribed_from="hand positions (Wikipedia / Wikidata; the URL of each is in the file)")

    def process(self):
        with open(self.raw_dir / self.TABLE, newline="") as f:
            cargo = {r["port"]: {k: int(v) for k, v in r.items() if k != "port"} for r in csv.DictReader(f)}
        with open(self.raw_dir / self.POSITIONS, newline="") as f:
            pos = {r["port"]: r for r in csv.DictReader(f)}
        if set(cargo) != set(pos):
            raise ValueError(f"ports without a position or table row: {sorted(set(cargo) ^ set(pos))}")
        ports = [{"id": k, "name": pos[k]["name"], "state": pos[k]["state"], "lat": float(pos[k]["lat"]),
                  "lon": float(pos[k]["lon"]), "tons": v["total_2024_25"], "overseas": v["overseas_2024_25"],
                  "coastal": v["coastal_2024_25"], "tons_prev": v["total_2023_24"]} for k, v in cargo.items()]
        ports.sort(key=lambda p: -p["tons"])
        for rank, p in enumerate(ports, 1):
            p["rank"] = rank
        return {"vintage": "MoPSW, cargo handled at Major Ports, April-March 2024-25 (provisional)",
                "_files": [self.TABLE, self.POSITIONS], "year": "2024-25", "ports": ports}


class AaiAirports(Source):
    info = SourceInfo(
        id="aai_airports",
        title="AAI airport traffic 2024-25 (Annexure III-C, total passengers) placed with OurAirports",
        publisher="Airports Authority of India; positions: OurAirports",
        homepage="https://aai.aero/",
        license="AAI figures: Government of India publication (GODL-India), attribution Airports Authority of India. "
        "OurAirports: public domain",
        description="Passengers (domestic + international, arriving and departing) at each of the 140 airports AAI "
        "reports, April 2024 to March 2025 and the year before: 411.8 million in all. Positions and IATA codes from "
        "OurAirports' airports.csv.",
        used_for=["Airports on the map"],
    )
    FOLDER = "aai_traffic_2025"
    TABLE = "annex3c_total_passengers.csv"
    AIRPORTS = "airports.csv"

    def fetch(self, force=False):
        copy_manual(self, self.FOLDER, {self.TABLE: AAI_PDF}, force)
        self.download(OURAIRPORTS, self.AIRPORTS, force=force)

    def process(self):
        with open(self.raw_dir / self.TABLE, newline="") as f:
            traffic = list(csv.DictReader(f))
        text = (self.raw_dir / self.AIRPORTS).read_text(encoding="utf-8")
        india = [r for r in csv.DictReader(io.StringIO(text)) if r["iso_country"] == "IN"]
        by_ident = {r["ident"]: r for r in india}
        named = [r for r in india if r["iata_code"] and r["type"] in ("large_airport", "medium_airport", "small_airport")]
        airports, unmatched = [], []
        for t in traffic:
            name = t["airport"]
            if name in AAI_IDENT:
                hit = by_ident.get(AAI_IDENT[name])
            else:
                base = _norm(re.sub(r"\(.*?\)", "", name))
                cands = [r for r in named if _norm(r["municipality"]) == base or base in _norm(r["name"])]
                hit = cands[0] if len(cands) == 1 else None
            if hit is None:
                unmatched.append(name)
                continue
            airports.append({
                "id": hit["iata_code"] or hit["ident"], "aai_name": name, "name": hit["name"],
                "city": hit["municipality"] or None, "lat": float(hit["latitude_deg"]), "lon": float(hit["longitude_deg"]),
                "passengers": int(t["passengers_2024_25"]), "passengers_prev": int(t["passengers_2023_24"]),
            })
        print(f"    {len(airports)} of {len(traffic)} AAI airports placed; unmatched: {unmatched}")
        return {"vintage": "AAI traffic news, Annexure III-C, April 2024-March 2025; OurAirports",
                "_files": [self.TABLE, self.AIRPORTS], "year": "2024-25", "airports": airports,
                "unmatched": unmatched}
