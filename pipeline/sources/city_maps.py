"""The ground of the illustrated city maps, and the landmarks on them (data/manual/city_maps/).

Streets, water, city walls and buildings come from Overture Maps, which is mostly OpenStreetMap; the heights from the Terrain
Tiles. Overture's files are hundreds of GB in a format that Python's standard library cannot read, so the extract is made once by
make_city_maps.py next to the files and committed; see data/manual/README.md. landmarks.json, the first sixteen cities, is written by
hand; more_places.json, all the others, is chosen by rule (choose_places.py), and their ground is packed by state (more_<state>.json.gz).
"""

from __future__ import annotations

import gzip
import json

from ..core.paths import MANUAL
from ..core.source import Source, SourceInfo
from ._manual import copy_manual

FOLDER = "city_maps"
LANDMARKS, MORE = "landmarks.json", "more_places.json"
CORRECTIONS = "corrections.json"  # already applied to more_places.json by correct_places.py


class CityMaps(Source):
    info = SourceInfo(
        id="city_maps",
        title="The ground of the illustrated city maps",
        publisher="© OpenStreetMap contributors, Overture Maps Foundation; heights: Terrain Tiles",
        homepage="https://docs.overturemaps.org/attribution/",
        license="Open Database License (ODbL) 1.0; attribution: © OpenStreetMap contributors, Overture Maps Foundation. "
        "Some buildings: Microsoft (ODbL) and Google Open Buildings (CC BY 4.0). Some places: Overture Maps places from Meta and Microsoft (CDLA Permissive 2.0) and Foursquare (Apache 2.0), and Wikidata (CC0). The facts about landmarks: Wikipedia, CC BY-SA 4.0",
        description="Streets, railways, water, city walls and buildings of all the site's cities from Overture Maps' release of December 2026, "
        "thinned to what a picture can show, with the ground's height every 100 m. The landmarks of sixteen cities were placed by hand, those of the others chosen by rule and then corrected by hand.",
        used_for=["Illustrated city maps"],
    )

    def fetch(self, force=False):
        names = sorted(p.name for p in (MANUAL / FOLDER).iterdir() if p.name.endswith((".json", ".json.gz")) and p.name != CORRECTIONS)
        copy_manual(self, FOLDER, {n: "https://docs.overturemaps.org/" for n in names}, force,
                    transcribed_from="Overture Maps extract (make_city_maps.py)")

    def process(self):
        read = lambda name: json.loads((self.raw_dir / name).read_text(encoding="utf-8"))
        marks, more, packed = read(LANDMARKS), {}, sorted(self.raw_dir.glob("more_*.json.gz"))
        if (self.raw_dir / MORE).exists():
            more = read(MORE)
        ground = {slug: read(f"{slug}.json") for slug in marks}
        for f in packed:
            ground.update(json.loads(gzip.decompress(f.read_bytes())))
        cities = [{"slug": s, **m, "own": True, "ground": ground[s]} for s, m in marks.items()]
        for slug, m in more.items():
            places = [{**{k: p[k] for k in ("id", "en", "hi", "kind", "art", "lat", "lon", "size")}, **told(p)} for p in m["places"]]
            cities.append({"slug": slug, **{k: m[k] for k in ("city", "en", "hi", "state")}, "about_en": None, "about_hi": None, "own": False, "places": places, "ground": ground[slug]})
        return {"vintage": "Overture Maps 2026-12-16; OpenStreetMap, December 2026",
                "_files": [LANDMARKS, *(f"{s}.json" for s in marks), *([MORE] if more else []), *(f.name for f in packed)], "cities": cities}


HAPPENED = {
    "founded": ("It was founded in {}.", "इसकी स्थापना {} में हुई।"),
    "opened": ("It opened in {}.", "इसका उद्घाटन {} में हुआ।"),
    "built": ("It was built in {}.", "इसका निर्माण {} में हुआ।"),
}


def told(p: dict) -> dict:
    """What we can say of a place in more_places.json, with its Wikipedia article as the source: the fact written for it in
    corrections.json, or its year, if that article confirms it (`how` says what happened then). Else only the article, to read on.
    """
    if p.get("fact_en"):
        return {"fact_en": p["fact_en"], "fact_hi": p["fact_hi"], "source": p["wiki"]}
    if p["year"] and p.get("how") and p["wiki"]:
        en, hi = HAPPENED[p["how"]]
        return {"fact_en": en.format(p["year"]), "fact_hi": hi.format(p["year"]), "source": p["wiki"]}
    return {"fact_en": None, "fact_hi": None, "source": p["wiki"]}
