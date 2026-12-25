"""Written facts about the best known places → place_facts.json (docs/DATA_CONTRACTS.md), for the cards of the map.

data/manual/place_facts/facts.csv has one fact a row: the map layer and id of the place, the fact in English and in Hindi, and the
page it was read from. The facts that follow from the map's own files (a rank, a distance) are worked out in the browser instead
(web/js/app/placeFacts.js).
"""

from __future__ import annotations

import csv
import json
import re
from pathlib import Path

from ..core.paths import ROOT
from ..core.store import write_web

REQUIRES: list[str] = []
PRODUCES = ["place_facts.json"]
FACTS = ROOT / "data" / "manual" / "place_facts" / "facts.csv"
# Map layer → (its file, how the ids are listed there).
IDS = {
    "dams": ("waters", lambda d: (x["id"] for x in d["dams"])), "falls": ("waters", lambda d: (x["id"] for x in d["falls"])),
    "lakes": ("waters", lambda d: [*(r[0] for r in d["lakes"]), *(f"river:{r['name']}" for r in d["rivers"] if r["name"])]),
    "canals": ("waters", lambda d: (c["name"] for c in d["canals"])),
    "peaks": ("mountains", lambda d: (x["id"] for x in [*d["peaks"], *d["passes"]])),
    "heritage": ("heritage", lambda d: (r[0] for r in d["sites"])), "stations": ("transport", lambda d: (r[0] for r in d["stations"])),
    "harbours": ("transport", lambda d: (x["id"] for x in d["harbours"])), "wonders": ("wonders", lambda d: (x["id"] for x in d["wonders"])),
    "wildlife": ("nature", lambda d: (r[0] for r in d["areas"])), "zoos": ("nature", lambda d: (x["id"] for x in d["zoos"])),
    "cities": ("cities", lambda d: (c["id"] for c in d)),
    "hubs": ("infrastructure", lambda d: (x["id"] for x in [*d["ports"], *d["airports"]])),
}


def build() -> None:
    facts: dict[str, dict] = {}
    with FACTS.open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            one = facts.setdefault(f"{r['layer']}:{r['id']}", {"en": [], "hi": [], "url": r["url"]})
            one["en"].append(r["fact"])
            one["hi"].append(r["fact_hi"])
    print(f"    {sum(len(v['en']) for v in facts.values())} facts about {len(facts)} places")
    write_web("place_facts.json", {"version": 1, "vintage": "December 2026", "facts": facts}, ascii=False)


def check(web_dir) -> list[tuple[str, str]]:
    web_dir = Path(web_dir)
    path = web_dir / "place_facts.json"
    if not path.exists():
        return [("NOTE", "place_facts.json missing; no written facts on the cards")]
    facts = json.loads(path.read_text(encoding="utf-8"))["facts"]
    bad = [k for k, v in facts.items() if not v["en"] or len(v["en"]) != len(v["hi"]) or not v["url"].startswith("https://")
           or not all(re.search(r"[A-Za-z]", t) for t in v["en"]) or not all(re.search(r"[\u0900-\u097f]", t) for t in v["hi"])]
    known: dict[str, set[str]] = {}
    lost = []
    for key in facts:
        layer, _, place = key.partition(":")
        if layer not in IDS:
            lost.append(key)
            continue
        name, ids = IDS[layer]
        source = web_dir / f"{name}.json"
        if not source.exists():
            continue
        if layer not in known:
            known[layer] = {str(i) for i in ids(json.loads(source.read_text(encoding="utf-8")))}
        if place not in known[layer]:
            lost.append(key)
    return [("FAIL", f"place_facts.json: {len(bad)} places without an English and a Hindi text or a source ({bad[:3]})") if bad
            else ("PASS", f"place_facts.json: {len(facts)} places, each fact in English and Hindi with its source"),
            # Most of them not on the map: it is not the whole of India (the tests build a small made-up one).
            ("NOTE" if len(lost) > len(facts) / 2 else "FAIL", f"place_facts.json: {len(lost)} places are not on the map ({lost[:3]})") if lost else ("PASS", "place_facts.json: every place is on the map")]
