"""Railway stations (Wikidata), metro lines and stations, and smaller ports and fishing harbours (OpenStreetMap and Wikidata),
from the extracts in data/manual/transport/.

make_transport.py next to the extracts read Geofabrik's India snapshot of 21 December 2026 and queried the Wikidata Query
Service once (December 2026), and kept what lies inside India's official outline; see its docstring for the rules.
"""

from __future__ import annotations

import csv
import re
import sys

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .water_bodies import decode

FOLDER = "transport"
OSM_URL = "https://download.geofabrik.de/asia/india/india-261221.osm.pbf"
WIKIDATA_URL = "https://query.wikidata.org/"
# OpenStreetMap network tags that name an operator rather than the system the riders know.
NETWORKS = {"MMMOCL": "Mumbai Metro", "MMRC": "Mumbai Metro", "Namma Metro": "Namma Metro (Bengaluru)",
            "Bhoj Metro": "Bhoj Metro (Bhopal)", "RapidX": "Namo Bharat (Delhi–Meerut RRTS)"}


def _read(path) -> list[dict]:
    csv.field_size_limit(sys.maxsize)
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


class WikidataStations(Source):
    info = SourceInfo(
        id="wikidata_stations",
        title="Railway stations of India with an Indian Railways station code (Wikidata)",
        publisher="Wikidata contributors",
        homepage="https://www.wikidata.org/wiki/Property:P5696",
        license="CC0 1.0 (public domain)",
        description="Every railway station that has an Indian Railways station code (NDLS, HWH, CSMT …), a position and an "
        "article in the English Wikipedia, inside India's official boundary; queried in December 2026. The map shows first "
        "the stations that the most Wikipedias (in any language) have an article on, as a stand-in for how important a "
        "station is: Indian Railways' own station categories (NSG-1 to NSG-6) are published only zone by zone, as PDFs.",
        used_for=["Railway stations on the map"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"stations.csv": WIKIDATA_URL}, force, transcribed_from="extract (make_transport.py)")

    def process(self):
        rows = [{"id": r["id"], "name": station_name(r["name"]), "code": r["code"], "sitelinks": int(r["sitelinks"]), "lon": float(r["lon"]),
                 "lat": float(r["lat"])} for r in _read(self.raw_dir / "stations.csv")]
        print(f"    {len(rows)} stations, {sum(r['sitelinks'] >= 5 for r in rows)} in 5 or more Wikipedias")
        return {"vintage": "Wikidata, December 2026", "_files": ["stations.csv"], "stations": rows}


def station_name(name: str) -> str:
    """A Wikidata label without "railway station" and what follows it, which some labels keep: "Tuni railway station, Andhra
    Pradesh", "Godavari railway station ([[Rajamahendravaram]]) Rajahmundry)"."""
    return re.sub(r"\s+railway station\b.*$", "", name)


class OsmTransport(Source):
    info = SourceInfo(
        id="osm_transport",
        title="Metro lines and stations, ports and fishing harbours in OpenStreetMap (and Wikidata), India",
        publisher="© OpenStreetMap contributors; Wikidata contributors",
        homepage="https://www.openstreetmap.org/copyright",
        license="Open Database License (ODbL) 1.0; attribution: © OpenStreetMap contributors. Ports added from Wikidata: "
        "CC0 1.0",
        description="The lines of every metro, monorail and regional rapid transit system mapped as a route in Geofabrik's "
        "India snapshot of 21 December 2026, and their stations; and India's named ports and harbours: those tagged so, or "
        "whose name ends in Port, Harbour or Bunder, with fishing harbours and fish landing centres told apart by name. "
        "Ports in Wikidata that OpenStreetMap lacks are added. Mapped by volunteers: some harbours are missing, and lines "
        "under construction are not drawn.",
        used_for=["Metro systems, ports and fishing harbours on the map"],
    )
    FILES = ["metro_lines.csv", "metro_stations.csv", "harbours.csv"]

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {name: OSM_URL for name in self.FILES}, force, transcribed_from="extract (make_transport.py)")

    def process(self):
        lines = []
        for r in _read(self.raw_dir / "metro_lines.csv"):
            network = NETWORKS.get(r["network"], r["network"])
            lines.append({"network": network, "ref": r["ref"] or None, "name": r["name"], "kind": r["kind"],
                          "colour": r["colour"] or None, "length_km": float(r["length_km"]),
                          "parts": [decode(t) for t in r["parts"].split("|") if t]})
        stations = [{"id": r["id"], "name": r["name"], "network": NETWORKS.get(r["network"], r["network"]) or None,
                     "lon": float(r["lon"]), "lat": float(r["lat"])} for r in _read(self.raw_dir / "metro_stations.csv")]
        harbours = [{"id": r["id"], "name": r["name"], "kind": r["kind"], "wikidata": r["wikidata"] or None,
                     "lon": float(r["lon"]), "lat": float(r["lat"]), "from": r["source"]}
                    for r in _read(self.raw_dir / "harbours.csv")]
        print(f"    {len(lines)} metro lines, {len(stations)} metro stations, {len(harbours)} ports and harbours")
        return {"vintage": "OpenStreetMap, 21 December 2026 (Geofabrik); Wikidata, December 2026", "_files": self.FILES,
                "lines": lines, "stations": stations, "harbours": harbours}
