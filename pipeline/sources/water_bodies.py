"""Lakes (HydroLAKES), rivers, canals and waterfalls (OpenStreetMap) of India, from the extracts in data/manual/water_bodies/.

The originals are about 1 GB of downloads for two small tables, so make_water_bodies.py next to them made the extracts
once and they are committed; see data/manual/README.md. HydroRIVERS is not used: its licence agreement
(HydroSHEDS Technical Documentation v1.4, https://www.hydrosheds.org/products/hydrorivers) forbids distributing the data
as a stand-alone product, which a JSON file on a public site would be.
"""

from __future__ import annotations

import csv
import re
import sys

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "water_bodies"
HYDROLAKES_URL = "https://data.hydrosheds.org/file/hydrolakes/HydroLAKES_polys_v10_shp.zip"
OSM_URL = "https://download.geofabrik.de/asia/india/india-210101-free.shp.zip"
SCALE = 1e-4  # degrees per step in the extracts
OSM_2026_URL = "https://download.geofabrik.de/asia/india/india-261221.osm.pbf"
# A waterfall's name that is only a description ("10m falls", "small Waterfall", "5 No. Pond"): not drawn.
# Works beside the water that OpenStreetMap's name was taken from, not the name of a lake.
WORKS = re.compile(r"pump ?house|water plant|purified water", re.I)
NOT_A_NAME = re.compile(r"^\d|\bpond\b|^(small|big|mini|seasonal|the)?\s*(water ?falls?|falls?)$", re.I)


def decode(text: str) -> list[list[float]]:
    """ "745000 212000 10 -5" → [[74.5, 21.2], [74.501, 21.1995]]: a position, then steps, in 1/10,000 degrees."""
    n = [int(v) for v in text.split()]
    out, x, y = [], 0, 0
    for dx, dy in zip(n[::2], n[1::2]):
        x, y = x + dx, y + dy
        out.append([round(x * SCALE, 4), round(y * SCALE, 4)])
    return out


def number(text: str) -> float | None:
    return float(text) if text else None


class HydroLakes(Source):
    info = SourceInfo(
        id="hydrolakes",
        title="HydroLAKES v1.0: lakes and reservoirs of 10 hectares or more",
        publisher="HydroSHEDS (Messager, Lehner et al., McGill University)",
        homepage="https://www.hydrosheds.org/products/hydrolakes",
        license="Creative Commons Attribution 4.0 (CC BY 4.0)",
        description="The outline, area, volume, mean depth and height of every lake, tank and reservoir of 10 hectares or "
        "more inside India's official boundary. Most outlines are from satellite images of about 2000, so newer reservoirs "
        "can be missing and shrunken lakes too large; most volumes and depths are modelled from the land around the lake. "
        "HydroLAKES knows large dams only, so many smaller reservoirs are not told apart from lakes. Names are mostly "
        "from OpenStreetMap and Wikidata (CC0). Cite Messager et al. (2016), doi:10.1038/ncomms13603.",
        used_for=["Lakes, tanks and reservoirs (Water bodies)"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"lakes.csv": HYDROLAKES_URL}, force, transcribed_from="extract (make_water_bodies.py)")

    def process(self):
        csv.field_size_limit(sys.maxsize)
        with open(self.raw_dir / "lakes.csv", encoding="utf-8", newline="") as f:
            lakes = [{"id": int(r["id"]), "name": None if WORKS.search(r["name"]) else r["name"] or None, "name_source": r["name_source"] or None, "kind": r["kind"],
                      "area_km2": float(r["area_km2"]), "volume_mcm": number(r["volume_mcm"]), "depth_m": number(r["depth_m"]),
                      "elev_m": number(r["elev_m"]), "rings": [decode(t) for t in r["rings"].split("|")]} for r in csv.DictReader(f)]
        print(f"    {len(lakes)} lakes, {sum(1 for x in lakes if x['name'])} with a name")
        return {"vintage": "HydroLAKES v1.0 (2016)", "_files": ["lakes.csv"], "lakes": lakes}


class OsmRivers(Source):
    info = SourceInfo(
        id="osm_rivers",
        title="Rivers in OpenStreetMap, India",
        publisher="© OpenStreetMap contributors",
        homepage="https://www.openstreetmap.org/copyright",
        license="Open Database License (ODbL) 1.0; attribution: © OpenStreetMap contributors",
        description="The course and name of every river mapped as a river (not as a stream or canal) in OpenStreetMap, from "
        "Geofabrik's India snapshot of 1 January 2021, simplified to about 200 m. Mapped by volunteers: small rivers can be "
        "missing, unnamed or in pieces, and a length is that of the mapped course. Also names many lakes.",
        used_for=["Rivers (Water bodies)", "Names of lakes"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"rivers.csv": OSM_URL}, force, transcribed_from="extract (make_water_bodies.py)")

    def process(self):
        csv.field_size_limit(sys.maxsize)
        with open(self.raw_dir / "rivers.csv", encoding="utf-8", newline="") as f:
            rivers = [{"name": r["name"] or None, "length_km": float(r["length_km"]), "lines": [decode(t) for t in r["lines"].split("|")]}
                      for r in csv.DictReader(f)]
        print(f"    {len(rivers)} rivers, {sum(1 for x in rivers if x['name'])} with a name")
        return {"vintage": "OpenStreetMap, 1 January 2021 (Geofabrik)", "_files": ["rivers.csv"], "rivers": rivers}


def corrected_dams(dams: list[dict], fixes: list[dict]) -> list[dict]:
    """dam_fixes.csv onto the dams: by hand from each dam's own Wikipedia article (`source`), January 2027. An empty field leaves what is
    there, "-" empties it; a dam that is not in the list yet is added (well-known ones that Wikidata has without a position); `leave_out`
    drops a second entry of the same dam. `state` and `district` are for a dam on a border, whose point lies on the wrong bank."""
    out = {d["id"]: dict(d) for d in dams}
    for f in fixes:
        if f["leave_out"]:
            del out[f["id"]]
            continue
        d = out.setdefault(f["id"], {"id": f["id"], "length_m": None, "height_m": None, "opened": None, "river": None, "building": False, "lake": None})
        for k, kind in (("name", str), ("lon", float), ("lat", float), ("height_m", float), ("opened", int), ("river", str), ("state", str), ("district", str)):
            if f[k]:
                d[k] = None if f[k] == "-" else kind(f[k])
        if f["building"]:
            d["building"] = f["building"] == "1"
    return list(out.values())


class Dams(Source):
    info = SourceInfo(
        id="dams",
        title="Dams and barrages of India in Wikidata and OpenStreetMap",
        publisher="Wikidata; © OpenStreetMap contributors",
        homepage="https://www.wikidata.org/wiki/Q12323",
        license="Wikidata: CC0 1.0. OpenStreetMap: Open Database License (ODbL) 1.0; attribution: © OpenStreetMap contributors",
        description="Position, name, height and length of dams and barrages, extracted in December 2026, with those only "
        "OpenStreetMap has (snapshot of 1 January 2021). Kept by volunteers and far from complete: India's National Register "
        "of Large Dams lists several thousand. Most heights and nearly all opening years are missing.",
        used_for=["Dams (Water bodies)"],
    )

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {"dams.csv": "https://query.wikidata.org/sparql", "dam_fixes.csv": "https://en.wikipedia.org/"}, force,
                    transcribed_from="extract (make_water_bodies.py); corrections by hand from Wikipedia")

    def process(self):
        read = lambda name: csv.DictReader(open(self.raw_dir / name, encoding="utf-8", newline=""))  # noqa: E731
        dams = [{"id": r["id"], "name": r["name"] or None, "lon": float(r["lon"]), "lat": float(r["lat"]), "height_m": number(r["height_m"]),
                 "length_m": number(r["length_m"]), "opened": int(r["opened"]) if r["opened"] else None, "river": r["river"] or None,
                 "building": r["building"] == "1", "lake": int(r["lake"]) if r["lake"] else None} for r in read("dams.csv")]
        dams = corrected_dams(dams, list(read("dam_fixes.csv")))
        print(f"    {len(dams)} dams")
        return {"vintage": "Wikidata, December 2026; OpenStreetMap, 1 January 2021", "_files": ["dams.csv", "dam_fixes.csv"], "dams": dams}


class OsmCanalsFalls(Source):
    info = SourceInfo(
        id="osm_canals_falls",
        title="Canals and waterfalls in OpenStreetMap, India",
        publisher="© OpenStreetMap contributors; Wikidata contributors",
        homepage="https://www.openstreetmap.org/copyright",
        license="Open Database License (ODbL) 1.0; attribution: © OpenStreetMap contributors. Some waterfall heights from "
        "Wikidata: CC0 1.0",
        description="Every named canal of 20 km or more (its mapped pieces joined by name) and every named waterfall in "
        "Geofabrik's India snapshot of 21 December 2026, inside India's official outline. A waterfall's height is "
        "OpenStreetMap's, else Wikidata's; most have none. Distributaries and small channels are left out.",
        used_for=["Canals and waterfalls (Water bodies)"],
    )
    FILES = ["canals.csv", "waterfalls.csv"]

    def fetch(self, force=False):
        copy_manual(self, FOLDER, {name: OSM_2026_URL for name in self.FILES}, force,
                    transcribed_from="extract (make_canals.py)")

    def process(self):
        csv.field_size_limit(sys.maxsize)
        with open(self.raw_dir / "canals.csv", encoding="utf-8", newline="") as f:
            canals = [{"name": r["name"], "length_km": float(r["length_km"]), "lines": [decode(t) for t in r["parts"].split("|") if t]}
                      for r in csv.DictReader(f)]
        with open(self.raw_dir / "waterfalls.csv", encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        falls = [{"id": r["id"], "name": r["name"], "height_m": number(r["height_m"]), "height_from": r["height_from"] or None,
                  "wikidata": r["wikidata"] or None, "lon": float(r["lon"]), "lat": float(r["lat"])}
                 for r in rows if not NOT_A_NAME.search(r["name"].strip())]
        print(f"    {len(canals)} canals, {len(falls)} waterfalls ({len(rows) - len(falls)} names that only describe one left "
              f"out, {sum(f['height_m'] is not None for f in falls)} with a height)")
        return {"vintage": "OpenStreetMap, 21 December 2026 (Geofabrik)", "_files": self.FILES, "canals": canals, "falls": falls}
