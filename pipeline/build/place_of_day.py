"""The places that take turns as "Place of the day" → place_of_day.json (docs/DATA_CONTRACTS.md).

Big cities, peaks and monuments with a written fact (place_facts.json), each with the names and the one fact the welcome card shows, so that a
first visit does not load the files of every place. Which one has its day is worked out in the browser (web/js/ext/explore/placeOfDay.js).
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import write_web

REQUIRES = ["place_facts.json", "cities.json", "mountains.json", "heritage.json", "wonders.json", "names_hi.json"]
PRODUCES = ["place_of_day.json"]
CITIES = 150  # the biggest
NEAR = 3  # km: a World Heritage Site this close to one of the heritage sites is most likely the same place, which has its day once


def build() -> None:
    read = lambda name: json.loads((WEB_DATA / f"{name}.json").read_text(encoding="utf-8"))  # noqa: E731
    facts, hindi = read("place_facts")["facts"], read("names_hi")
    heritage = read("heritage")
    at = {c: i for i, c in enumerate(heritage["columns"])}
    old = [(x, y) for r in heritage["sites"] if f"heritage:{r[at['id']]}" in facts for x, y in [(r[at["x"]], r[at["y"]])]]
    alone = lambda x: all(math.hypot(x["x"] - a, x["y"] - b) > NEAR for a, b in old)  # noqa: E731
    pools = {
        "city": [("cities", c["id"], c["name"], c["states"][0], hindi["cities"].get(c["id"])) for c in read("cities")[:CITIES]],
        "peak": [("peaks", p["id"], p["name"], p["state"], hindi["places"].get(p["id"])) for p in read("mountains")["peaks"]],
        "monument": [*(("heritage", r[at["id"]], r[at["name"]], r[at["state"]], hindi["places"].get(r[at["id"]])) for r in heritage["sites"]),
                     *(("wonders", x["id"], x["short"], x["state"], hindi["places"].get(x["id"])) for x in read("wonders")["wonders"]
                       if x["kind"] == "landmark" and alone(x))],
    }
    places = {}
    for kind, pool in pools.items():
        named: dict[str, dict] = {}
        for layer, i, name, state, hi in pool:
            f = facts.get(f"{layer}:{i}")
            if f:
                named.setdefault(name, {"layer": layer, "id": i, "en": name, "hi": hi, "state": state, "fact": f["en"][0], "fact_hi": f["hi"][0]})
        places[kind] = sorted(named.values(), key=lambda p: (p["layer"], p["id"]))
    print("    " + ", ".join(f"{len(v)} of kind {k}" for k, v in places.items()))
    write_web("place_of_day.json", {"version": 1, "vintage": "December 2026", "places": places}, ascii=False)


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "place_of_day.json"
    if not path.exists():
        return [("NOTE", "place_of_day.json missing; no place of the day")]
    facts = json.loads((Path(web_dir) / "place_facts.json").read_text(encoding="utf-8"))["facts"]
    places = [p for pool in json.loads(path.read_text(encoding="utf-8"))["places"].values() for p in pool]
    bad = [p["id"] for p in places if (f := facts.get(f"{p['layer']}:{p['id']}")) is None or [p["fact"], p["fact_hi"]] != [f["en"][0], f["hi"][0]]]
    return [("FAIL", f"place_of_day.json: not the facts of place_facts.json: {bad[:3]}; build it again") if bad
            else ("PASS", f"place_of_day.json: {len(places)} places")]
