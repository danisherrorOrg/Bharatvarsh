"""The illustrated city maps: citymaps.json (the list) and citymaps/<slug>.json (one city: its ground and its landmarks).

The ground is the city_maps source's, unchanged: metres from the picture's top left corner, x to the right and y towards the reader.
`up` is the compass bearing that points to the top, because some cities look better turned. This adds where each landmark stands on
it. The browser fetches a city's file when its map is opened (web/js/ext/cityMap/), and draws everything itself.
"""

from __future__ import annotations

import csv
import json
import math
from pathlib import Path

from ..core.paths import MANUAL, WEB_DATA
from ..core.store import atomic_write_text, load_interim_payload, write_web

REQUIRES = ["city_maps"]
PRODUCES = ["citymaps.json"]
FOLDER = "citymaps"
METRES = (111_320, 110_700)  # to a degree of longitude at the equator, and of latitude in India; make_city_maps.py has the same


def place(ground: dict, lat: float, lon: float) -> tuple[int, int]:
    """Where a position is on a city's ground, in metres."""
    up = math.radians(ground["up"])
    east = (lon - ground["lon"]) * METRES[0] * math.cos(math.radians(ground["lat"]))
    north = (lat - ground["lat"]) * METRES[1]
    x = ground["w"] / 2 + east * math.cos(up) - north * math.sin(up)
    y = ground["h"] / 2 - east * math.sin(up) - north * math.cos(up)
    return round(x), round(y)


def city_facts() -> dict[str, dict]:
    """The written fact about each city: place_facts/facts.csv, by its id in cities.json."""
    with (MANUAL / "place_facts" / "facts.csv").open(encoding="utf-8", newline="") as f:
        return {r["id"]: {"fact_en": r["fact"], "fact_hi": r["fact_hi"], "source": r["url"]} for r in csv.DictReader(f) if r["layer"] == "cities"}


def make(city: dict, facts: dict[str, dict]) -> dict:
    ground = city["ground"]
    places = []
    for p in city["places"]:
        x, y = place(ground, p["lat"], p["lon"])
        places.append({"kind": None, **p, "x": x, "y": y})
    # a town too small for cities.json has its fact beside its landmarks
    fact = facts.get(city["city"]) or {k: city.get(k) for k in ("fact_en", "fact_hi", "source")}
    return {"version": 1, **{k: city[k] for k in ("city", "en", "hi", "state", "about_en", "about_hi")}, **fact, **ground, "places": places}


def build() -> None:
    payload = load_interim_payload("city_maps")
    cities = payload["data"]["cities"]
    folder = WEB_DATA / FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.json"):
        if old.stem not in {c["slug"] for c in cities}:
            old.unlink()
    size, facts = 0, city_facts()
    for c in cities:
        text = json.dumps(make(c, facts), ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        atomic_write_text(folder / f"{c['slug']}.json", text)
        size += len(text.encode())
    print(f"    → web/data/{FOLDER}/ ({len(cities)} files, {size / 1e6:.1f} MB)")
    write_web("citymaps.json", {
        "version": 1,
        "vintage": payload.get("vintage"),
        "sources": ["city_maps"],
        "rule": "Real streets, water, walls and heights; about one building in five to fifteen is drawn, larger than it is. Landmarks are our own "
                "drawings, much larger than they are; only the cities marked own have drawings of the buildings themselves, the others one drawing for every kind of place. Colours of houses, trees, people and boats are made up.",
        "cities": [{"slug": c["slug"], "city": c["city"], "en": c["en"], "hi": c["hi"], "state": c["state"], "places": len(c["places"]), "own": c["own"]} for c in cities],
    })


# ------------------------------------------------------------------ check


def check(web_dir: Path) -> list[tuple[str, str]]:
    web_dir = Path(web_dir)
    path = web_dir / "citymaps.json"
    if not path.exists():
        return [("NOTE", "citymaps.json not built (the illustrated city maps need it; run: build city_maps)")]
    doc = json.loads(path.read_text(encoding="utf-8"))
    cities = {c["id"] for c in json.loads((web_dir / "cities.json").read_text(encoding="utf-8"))}
    bad, places, facts = [], 0, 0
    for c in doc["cities"]:
        file = web_dir / FOLDER / f"{c['slug']}.json"
        if not file.exists():
            bad.append(f"{c['slug']}: file missing")
            continue
        d = json.loads(file.read_text(encoding="utf-8"))
        # null: a town with an illustrated map that is too small for cities.json
        if (c["city"] is not None and c["city"] not in cities) or d["city"] != c["city"]:
            bad.append(f"{c['slug']}: {c['city']} is not its city in cities.json")
        if len(d["places"]) != c["places"] or len({p["id"] for p in d["places"]}) != c["places"]:
            bad.append(f"{c['slug']}: not the {c['places']} places of the list")
        if not all(d[k] for k in ("fact_en", "fact_hi", "source")):
            bad.append(f"{c['slug']}: no fact about the city in English and Hindi with its source")
        if len(d["houses"]) % 7:
            bad.append(f"{c['slug']}: houses are not in sevens")
        for p in d["places"]:
            places += 1
            told = [p[k] for k in ("fact_en", "fact_hi", "source")]
            facts += told[0] is not None
            if not (0 < p["x"] < d["w"] and 0 < p["y"] < d["h"]):
                bad.append(f"{c['slug']}/{p['id']}: outside the picture")
            if any(told[:2]) and not all(told):  # a source alone is a page to read on
                bad.append(f"{c['slug']}/{p['id']}: a fact needs English, Hindi and a source")
            if bool(p["art"]) != bool(p["size"]):
                bad.append(f"{c['slug']}/{p['id']}: a drawing needs a size, and a size a drawing")
    without = cities - {c["city"] for c in doc["cities"]}
    if bad:
        return [("FAIL", f"citymaps: {len(bad)} fault(s): " + "; ".join(bad[:4]))]
    return [("PASS", f"citymaps.json: {len(doc['cities'])} cities, {places} places, {facts} with a sourced fact"),
            ("NOTE", f"citymaps.json: {len(without)} cities of cities.json have no map ({sorted(without)[:3]})") if without else ("PASS", "citymaps.json: every city of cities.json has a map")]
