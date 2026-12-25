"""One-off: corrections.json → more_places.json. What a reading of all the maps found wrong in the choice by rule.

  python correct_places.py            writes more_places.json; the answer is the same however often it is run

choose_places.py takes a name, a kind and a position from OpenStreetMap, Overture's places and Wikidata, and some of those
are wrong: spelling, a theatre called Mandir drawn as a temple, a fort that stands in another town. corrections.json has,
for each city:

  frame   a moved or larger picture, where the most famous sight stood just outside
  drop    ids of places that are not there, are there twice, or are nobody's landmark
  fix     id → the fields that change. `year` is kept only where the place's Wikipedia article says the same, and `how` is
          what happened in it (founded, opened or built); see told() in pipeline/sources/city_maps.py
  add     known sights that the rule left out, with the position of Wikidata or OpenStreetMap and a fact from a Wikipedia article

The drawing of an added place needs room: a place chosen by rule that stands under it goes, and an added one further down
the list gives way to the ones before it. After this, fetch the cities with a new frame again, and `make` and `bundle` them
all (make_city_maps.py), because the houses leave room for the drawings.
"""

import json
import math
import re
from pathlib import Path

from name_places import BIGGER, NO_DRAWING, known_words, hindi

HERE = Path(__file__).parent
PLACES, CORRECTIONS = HERE / "more_places.json", HERE / "corrections.json"
MOST = 15
SIZE = {"fort": 1.45, "palace": 1.2, "clocktower": 0.75, "lighthouse": 0.75, "station": 1.15, "dargah": 0.9, "port": 1.2, "church": 0.95, "monument": 0.85, "gate": 0.8, "airport": 1.2,
        "dam": 1.2, "lake": 0.9, "stadium": 1.1, "park": 0.85, "market": 0.95, "college": 1.05, "theatre": 0.95, "factory": 1.1, "school": 0.95, "bus": 0.95}  # as KINDS of choose_places.py


def drawn(kind, frame):
    """The drawing of a kind, and its size in this picture."""
    if kind in NO_DRAWING:
        return {"art": None, "size": 0}
    return {"art": "station" if kind == "station" else f"any:{kind}", "size": round(round(frame["w"] * 0.068 * SIZE.get(kind, 1) / 10) * 10 * BIGGER / 10) * 10}


def name_id(name, taken):
    base = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "")).strip("-")[:40].strip("-")
    return next(s for s in [base] + [f"{base}-{n}" for n in range(2, 20)] if s not in taken)


def correct(city, change):
    """Drops, fixes and adds; then only the places that have room, the added ones first."""
    frame = city["frame"]
    frame.update(change.get("frame", {}))
    added = {p["item"] for p in change.get("add", [])}
    places = [p for p in city["places"] if p["id"] not in change.get("drop", []) and p["item"] not in added]
    for p in places:
        fix = change.get("fix", {}).get(p["id"])
        if fix:
            p.update(fix)
            if "kind" in fix:
                p.update(drawn(p["kind"], frame))
    taken = {p["id"] for p in places}
    new = []
    for a in change.get("add", []):
        i = name_id(a["en"], taken)
        taken.add(i)
        new.append({"id": i, "en": a["en"], "hi": a["hi"], "kind": a["kind"], **drawn(a["kind"], frame), "lat": a["lat"], "lon": a["lon"], "year": None, **{k: a.get(k) for k in ("item", "wiki", "fact_en", "fact_hi")}})

    def spot(p):
        x = (p["lon"] - frame["lon"]) * 111_320 * math.cos(math.radians(frame["lat"])) + frame["w"] / 2
        return x, frame["h"] / 2 - (p["lat"] - frame["lat"]) * 110_700, max(p["size"], frame["w"] * 0.048)

    kept = []
    for p in new + places:
        x, y, r = spot(p)
        inside = frame["w"] * 0.03 < x < frame["w"] * 0.97 and frame["h"] * 0.04 < y < frame["h"] * 0.97
        # places of the rule stand free of each other already; only the added ones can take their room
        near = [q for q in kept if (p in new or q in new) and abs(x - q[1]) < (r + q[3]) * 0.38 and abs(y - q[2]) < (r + q[3]) * 0.34]
        if inside and not near:
            kept.append((p, x, y, r))
    while len(kept) > MOST:  # the least known go first: no article, then no item, the last chosen of them
        out = min((q for q in kept if q[0] not in new), key=lambda q: (bool(q[0]["wiki"]), bool(q[0]["item"]), -kept.index(q)), default=None)
        if out is None:
            break
        kept.remove(out)
    city["places"] = [q[0] for q in kept]
    return [p["en"] for p in new if p not in city["places"]]


def main():
    cities = json.loads(PLACES.read_text(encoding="utf-8"))
    words = known_words(cities.values())
    for slug, change in json.loads(CORRECTIONS.read_text(encoding="utf-8")).items():
        left = correct(cities[slug], change)
        if left:
            print(slug, "no room for", ", ".join(left))
    everyone = [p for c in cities.values() for p in c["places"]]
    for p in everyone:
        p["hi"] = p["hi"] or hindi(p["en"], words)
    PLACES.write_text(json.dumps(cities, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(len(cities), "cities,", len(everyone), "places,", sum(1 for p in everyone if p["hi"]), "with a Hindi name")


if __name__ == "__main__":
    main()
