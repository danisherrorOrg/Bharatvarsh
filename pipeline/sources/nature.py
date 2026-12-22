"""Forests, protected areas, zoos and gardens (OpenStreetMap), and where India's best-known wild animals have been seen (GBIF),
from the extracts in data/manual/nature/.

make_nature.py next to the extracts read a Geofabrik India snapshot (1.7 GB) and queried the GBIF API once (December 2026)
and kept what lies inside India's official outline; see its docstring for the rules.
"""

from __future__ import annotations

import csv
import sys

from ..core.source import Source, SourceInfo
from ._manual import copy_manual
from .water_bodies import decode

FOLDER = "nature"
OSM_URL = "https://download.geofabrik.de/asia/india/india-261221.osm.pbf"
GBIF_URL = "https://api.gbif.org/v1/occurrence/search"
OSM_FILES = ["protected_areas.csv", "forests.csv", "zoos.csv"]
GBIF_FILES = ["wildlife.csv", "datasets.csv"]
# id → (English name, scientific name, sign), in make_nature.py's SPECIES order (the order of importance on the map).
# Kept here too so the pipeline does not import the one-off tool.
SPECIES = {
    "tiger": ("Tiger", "Panthera tigris", "🐅"),
    "lion": ("Asiatic lion", "Panthera leo", "🦁"),
    "rhino": ("Indian rhinoceros", "Rhinoceros unicornis", "🦏"),
    "elephant": ("Asian elephant", "Elephas maximus", "🐘"),
    "snow_leopard": ("Snow leopard", "Panthera uncia", "🐆"),
    "red_panda": ("Red panda", "Ailurus fulgens", "🐾"),
    "wild_ass": ("Indian wild ass", "Equus hemionus", "🫏"),
    "hangul": ("Kashmir stag (hangul)", "Cervus hanglu", "🦌"),
    "nilgiri_tahr": ("Nilgiri tahr", "Nilgiritragus hylocrius", "🐐"),
    "lion_tailed_macaque": ("Lion-tailed macaque", "Macaca silenus", "🐒"),
    "hoolock": ("Western hoolock gibbon", "Hoolock hoolock", "🐒"),
    "clouded_leopard": ("Clouded leopard", "Neofelis nebulosa", "🐆"),
    "wild_buffalo": ("Wild water buffalo", "Bubalus arnee", "🐃"),
    "barasingha": ("Swamp deer (barasingha)", "Rucervus duvaucelii", "🦌"),
    "gharial": ("Gharial", "Gavialis gangeticus", "🐊"),
    "dolphin": ("Ganges river dolphin", "Platanista gangetica", "🐬"),
    "bustard": ("Great Indian bustard", "Ardeotis nigriceps", "🐦"),
    "leopard": ("Leopard", "Panthera pardus", "🐆"),
    "sloth_bear": ("Sloth bear", "Melursus ursinus", "🐻"),
    "dhole": ("Dhole (Indian wild dog)", "Cuon alpinus", "🐺"),
    "gaur": ("Gaur (Indian bison)", "Bos gaurus", "🐃"),
    "blackbuck": ("Blackbuck", "Antilope cervicapra", "🦌"),
    "king_cobra": ("King cobra", "Ophiophagus hannah", "🐍"),
}


def _read(path) -> list[dict]:
    csv.field_size_limit(sys.maxsize)
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def _rings(text: str) -> list[list[list[float]]]:
    return [decode(t) for t in text.split("|") if t]


class OsmNature(Source):
    info = SourceInfo(
        id="osm_nature",
        title="Forests, protected areas, zoos and gardens in OpenStreetMap, India",
        publisher="© OpenStreetMap contributors",
        homepage="https://www.openstreetmap.org/copyright",
        license="Open Database License (ODbL) 1.0; attribution: © OpenStreetMap contributors",
        description="The outline of every named national park, wildlife sanctuary, tiger, elephant and biosphere reserve and "
        "conservation or community reserve of 1 km² or more, and of every named forest of 2 km² or more, inside India's "
        "official boundary; and zoos, safari parks, botanical gardens and named city parks. From Geofabrik's India "
        "snapshot of 21 December 2026, simplified to about 60 m. Mapped by volunteers: some areas are missing or drawn "
        "roughly, and the kind of an area is read from its name and tags.",
        used_for=["Forests, protected areas, zoos and gardens (Nature)"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {name: OSM_URL for name in OSM_FILES}, force, transcribed_from="extract (make_nature.py)")

    def process(self):
        num = lambda v: float(v) if v else None  # noqa: E731
        areas = [{"id": r["id"], "name": r["name"], "kind": r["kind"], "designation": r["designation"] or None,
                  "wikidata": r["wikidata"] or None, "area_km2": float(r["area_km2"]), "rings": _rings(r["rings"])}
                 for r in _read(self.raw_dir / "protected_areas.csv")]
        forests = [{"id": r["id"], "name": r["name"], "reserved": r["reserved"] == "1", "wikidata": r["wikidata"] or None,
                    "area_km2": float(r["area_km2"]), "rings": _rings(r["rings"])} for r in _read(self.raw_dir / "forests.csv")]
        zoos = [{"id": r["id"], "name": r["name"], "kind": r["kind"], "zoo": r["zoo"] or None, "wikidata": r["wikidata"] or None,
                 "area_km2": num(r["area_km2"]), "lon": float(r["lon"]), "lat": float(r["lat"])} for r in _read(self.raw_dir / "zoos.csv")]
        print(f"    {len(areas)} protected areas, {len(forests)} forests, {len(zoos)} zoos, gardens and parks")
        return {"vintage": "OpenStreetMap, 21 December 2026 (Geofabrik)", "_files": OSM_FILES, "areas": areas,
                "forests": forests, "zoos": zoos}


class GbifWildlife(Source):
    info = SourceInfo(
        id="gbif_wildlife",
        title="Where India's best-known wild animals have been seen (GBIF occurrences)",
        publisher="GBIF.org (Global Biodiversity Information Facility) and the datasets that publish there",
        homepage="https://www.gbif.org/",
        license="CC0 1.0 and CC BY 4.0 records only (CC BY: credit to each dataset, listed in datasets.csv and "
        "DATA-LICENCES.txt)",
        description="Sightings since 2000 of 23 animals (tiger, Asiatic lion, rhinoceros, elephant, snow leopard and others; "
        "22 have records) "
        "inside India's official boundary: observations only, placed to within 10 km, with no zoo animals; queried in "
        "December 2026. Records under CC BY-NC (most of iNaturalist's) are left out so the data can be handed on, so an "
        "animal can live where no record is shown, and most records come from surveys in the Anamalai Hills (Western Ghats). "
        "Many tiger sightings are placed only to 20-40 km and are left out.",
        used_for=["Wildlife (Nature): which animals have been seen in each protected area"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {name: GBIF_URL for name in GBIF_FILES}, force, transcribed_from="extract (make_nature.py)")

    def process(self):
        sightings = [{"species": r["species"], "lon": float(r["lon"]), "lat": float(r["lat"]), "dataset": r["dataset"],
                      "records": int(r["records"]), "last_year": int(r["last_year"]) or None}
                     for r in _read(self.raw_dir / "wildlife.csv")]
        unknown = {s["species"] for s in sightings} - set(SPECIES)
        if unknown:
            raise ValueError(f"wildlife.csv names animals the pipeline does not know: {sorted(unknown)}")
        datasets = [{"key": r["dataset"], "title": r["title"], "publisher": r["publisher"], "license": r["license"],
                     "records": int(r["records"])} for r in _read(self.raw_dir / "datasets.csv")]
        print(f"    {sum(s['records'] for s in sightings)} records of {len({s['species'] for s in sightings})} animals "
              f"from {len(datasets)} datasets")
        species = [{"id": k, "name": n, "scientific": sci, "sign": sign} for k, (n, sci, sign) in SPECIES.items()]
        return {"vintage": "GBIF.org, December 2026", "_files": GBIF_FILES, "species": species, "sightings": sightings,
                "datasets": datasets}
