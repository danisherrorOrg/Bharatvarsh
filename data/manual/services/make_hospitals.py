"""One-off: where India's hospitals are → hospitals.csv. Not part of the pipeline.

  uv run python data/manual/services/make_hospitals.py [hotosm_ind_health_facilities_osm_geojson.zip]

Needs data/interim/india_boundaries.json, because "in India" means inside India's official outline, never a country tag.

Reads "Health Facilities of India" (https://data.humdata.org/dataset/hotosm_ind_health_facilities): OpenStreetMap's places for
health, taken out for the Humanitarian OpenStreetMap Team, ODbL 1.0. Kept: what is tagged as a hospital (amenity or healthcare),
and the Community Health Centres (the government's 30-bed hospitals), however they are tagged. Left out, by name: hospitals for
animals, smaller centres (sub-centres, primary health centres, dispensaries, clinics, laboratories, pharmacies), and those for
eyes, teeth or skin only or for another system of medicine, because they do not treat an accident or a birth.
Eight hospitals of the islands that OpenStreetMap lacks are added from ISLANDS, each with the page that names it, at its town's
position in Wikidata (CC0): without them the nearest hospital of the Nicobars would be 465 km away.
Hospitals closer than about 100 m to each other become one row; only the distance is used, so no names are kept.
"""

from __future__ import annotations

import csv
import io
import json
import re
import sys
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
from pipeline.core.geo import Shape  # noqa: E402
from pipeline.core.store import load_interim  # noqa: E402

URL = "https://production-raw-data-api.s3.amazonaws.com/ISO3/IND/health_facilities/hotosm_ind_health_facilities_osm_geojson.zip"
ANDAMAN = "https://ecostat.andamannicobar.gov.in/basicstatPDF2018_19/10.Health.pdf"
LAKSHADWEEP = "https://lakshadweep.gov.in/public-utilities/"
ISLANDS = [  # hospital, where, lon, lat, the page that names it
    ("BJR Hospital", "Car Nicobar", 92.8, 9.117, ANDAMAN), ("CHC Nancowry", "Kamorta", 93.5, 8.133, ANDAMAN),
    ("Dr. R.P. Hospital", "Mayabunder", 92.933, 12.933, ANDAMAN), ("CHC Rangat", "Rangat", 92.913, 12.503, ANDAMAN),
    ("Government Hospital", "Minicoy", 73.062, 8.289, LAKSHADWEEP), ("CHC Agatti", "Agatti", 72.197, 10.867, LAKSHADWEEP),
    ("CHC Amini", "Amini", 72.725, 11.123, LAKSHADWEEP), ("CHC Andrott", "Andrott", 73.68, 10.814, LAKSHADWEEP)]
COMMUNITY = re.compile(r"\bc\.?\s?h\.?\s?c\b|community h", re.I)
NOT_HOSPITAL = re.compile(
    r"veterin|vet[ie]n|animal|pashu c|sub.?cent|^\s*s\.?c\.? |\bp\.?h\.?c\b|primary h|public health c|family welfare|wellness|dispen|pharma|medical store|"
    r"medicals\b|diagnos|patholog|\blabs?\b|laborator|optic|dent(al|ist)|\beye\b|netra|nethra|skin|\bhair|cosmet|a+yur|homo?eo|homeo|homio|unani|siddha\b|physio|"
    r"\bivf\b|fertil|nursing college|blood bank|scan|x.?ray|polyclinic|\bclinic\b", re.I)


def is_hospital(p: dict) -> bool:
    name = p.get("name") or ""
    if COMMUNITY.search(name):
        return not re.search(r"veterin|sub.?cent", name, re.I)
    return "hospital" in (p.get("amenity"), p.get("healthcare")) and not NOT_HOSPITAL.search(name)


def middle(geometry: dict) -> tuple[float, float]:
    """A point, or the middle of an outline's first ring."""
    c = geometry["coordinates"]
    if geometry["type"] == "Point":
        return c[0], c[1]
    while isinstance(c[0][0], list):
        c = c[0]
    return sum(p[0] for p in c) / len(c), sum(p[1] for p in c) / len(c)


def main() -> None:
    raw = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urllib.request.urlopen(
        urllib.request.Request(URL, headers={"User-Agent": "map-data-script/1.0"}), timeout=120).read()
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        features = json.loads(z.read(next(n for n in z.namelist() if n.endswith(".geojson"))))["features"]
    india = [(s["name"], Shape([[tuple(p) for p in ring] for ring in s["rings"]])) for s in load_interim("india_boundaries")["states"]]
    spots, states = set(), Counter()
    for f in features:
        if is_hospital(f["properties"]):
            lon, lat = (round(v, 3) for v in middle(f["geometry"]))
            state = next((n for n, s in india if s.contains(lon, lat)), None)
            states[state] += (lon, lat) not in spots
            if state:
                spots.add((lon, lat))
    spots |= {(lon, lat) for _, _, lon, lat, _ in ISLANDS}
    with open(HERE / "hospitals.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["lon", "lat"])
        w.writerows(sorted(spots))
    print(f"{len(spots)} hospitals; {states.pop(None, 0)} outside India's outline")
    print(states.most_common())


if __name__ == "__main__":
    main()
