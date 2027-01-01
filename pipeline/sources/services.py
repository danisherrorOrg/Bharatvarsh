"""Where the nearest hospital, station and airport are: every railway station of India, every airport with passenger flights
and the hospitals, from the extracts in data/manual/services/ (the scripts next to them give the rules). pipeline/build/nearest.py measures the distances."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "services"
WIKIDATA_URL = "https://query.wikidata.org/"
HOSPITALS_URL = "https://production-raw-data-api.s3.amazonaws.com/ISO3/IND/health_facilities/hotosm_ind_health_facilities_osm_geojson.zip"


def rows_of(path) -> list[dict]:
    with open(path, encoding="utf-8", newline="") as f:
        return [{**r, "lon": float(r["lon"]), "lat": float(r["lat"])} for r in csv.DictReader(f)]


class AllStations(Source):
    info = SourceInfo(
        id="wikidata_all_stations",
        title="Every railway station of India in Wikidata",
        publisher="Wikidata contributors",
        homepage="https://www.wikidata.org/wiki/Property:P5696",
        license="CC0 1.0 (public domain)",
        description="The 9,432 places with an Indian Railways station code and a position inside India's official boundary, small halts "
        "included, whether or not a Wikipedia has an article on them; those closed or still being built are left out. Queried on "
        "1 January 2027.",
        used_for=["Distance to the nearest railway station"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"stations.csv": WIKIDATA_URL}, force, transcribed_from="extract (make_stations.py)")

    def process(self):
        rows = rows_of(self.raw_dir / "stations.csv")
        print(f"    {len(rows)} stations")
        return {"vintage": "Wikidata, 1 January 2027", "_files": ["stations.csv"], "stations": rows}


class FlightAirports(Source):
    info = SourceInfo(
        id="flight_airports",
        title="Airports of India with passenger flights",
        publisher="Airports Authority of India; positions: Wikidata contributors",
        homepage="https://www.aai.aero/",
        license="AAI figures: Government of India publication (GODL-India), attribution Airports Authority of India. Positions: Wikidata, CC0 1.0",
        description="The airports with 1,000 passengers or more in AAI's table for April 2024 to March 2025, without those that have no "
        "scheduled flights any more or only charter, private or helicopter flights, and with the seven that opened or took up flights "
        "since: Hisar, Amravati, Purnea, Navi Mumbai, Noida, Halwara and Bhogapuram (in place of Visakhapatnam's old airport).",
        used_for=["Distance to the nearest airport"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"airports.csv": WIKIDATA_URL}, force, transcribed_from="extract (make_airports.py)")

    def process(self):
        rows = rows_of(self.raw_dir / "airports.csv")
        print(f"    {len(rows)} airports")
        return {"vintage": "AAI, April 2024–March 2025, with the changes up to December 2026", "_files": ["airports.csv"], "airports": rows}


class MoreSeaports(Source):
    info = SourceInfo(
        id="more_seaports",
        title="Four seaports that OpenStreetMap's ports do not name",
        publisher="Wikidata contributors",
        homepage="https://www.wikidata.org/wiki/Q20650238",
        license="CC0 1.0 (public domain)",
        description="Mundra, India's largest private port, Kattupalli, and the ports of Sri Vijaya Puram (Port Blair) and Kavaratti, where the "
        "ships of the islands call. For Kattupalli it is the position of its shipyard, for Kavaratti that of the town.",
        used_for=["Distance to the nearest seaport"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"seaports.csv": WIKIDATA_URL}, force, transcribed_from="hand-made list, positions from Wikidata")

    def process(self):
        return {"vintage": "Wikidata, 1 January 2027", "_files": ["seaports.csv"], "ports": rows_of(self.raw_dir / "seaports.csv")}


class Hospitals(Source):
    info = SourceInfo(
        id="osm_hospitals",
        title="Hospitals of India in OpenStreetMap",
        publisher="OpenStreetMap contributors, Humanitarian OpenStreetMap Team",
        homepage="https://data.humdata.org/dataset/hotosm_ind_health_facilities",
        license="ODbL 1.0",
        description=(
            'The 42,823 places tagged as a hospital, private and public, and the Community Health Centres, in the Humanitarian '
            "OpenStreetMap Team's \"Health Facilities of India\" of 9 October 2026. Left out, by name: hospitals for animals, primary "
            'health centres, sub-centres, dispensaries and clinics, and hospitals for eyes, teeth or skin only or for another '
            'system of medicine. Volunteers draw the map, so the list is not complete: of 1,185 hospitals that Wikidata knows, 92% '
            'have one of this list within 5 km. Eight hospitals of the Andaman and Nicobar Islands and Lakshadweep are added from the '
            "lists of their administrations, at their towns' positions."
        ),
        used_for=["Distance to the nearest hospital"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"hospitals.csv": HOSPITALS_URL}, force, transcribed_from="extract (make_hospitals.py)")

    def process(self):
        rows = rows_of(self.raw_dir / "hospitals.csv")
        print(f"    {len(rows)} hospitals")
        return {"vintage": "OpenStreetMap, 9 October 2026", "_files": ["hospitals.csv"], "hospitals": rows}
