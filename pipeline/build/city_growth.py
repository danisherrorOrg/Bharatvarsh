"""How many people each city had in 2001 → city_growth.json (docs/DATA_CONTRACTS.md), for the growth arrows on the city plates.

An arrow must not tell of new borders. City Population says that the urban agglomerations of Kerala were drawn anew for 2011 and cannot be
compared with 2001 (https://www.citypopulation.de/en/india/cities/), and a city that more than doubled in ten years mostly took in other towns
(Gurugram's agglomeration, Dankuni's): both are left out.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web

REQUIRES = ["city_growth", "cities.json"]
PRODUCES = ["city_growth.json"]
MOST = 2  # times as many people as in 2001


def build() -> None:
    payload = load_interim_payload("city_growth")
    counted = payload["data"]["cities"]
    out = {}
    for c in json.loads((WEB_DATA / "cities.json").read_text(encoding="utf-8")):
        r = counted.get(c["id"])
        if not r or r["p2011"] != c["population"]:  # another count of 2011 would be another area
            continue
        if not (c["kind"] == "ua" and "KL" in c["states"]) and c["population"] <= MOST * r["p2001"]:
            out[c["id"]] = r["p2001"]
    print(f"    {len(out)} cities with their people of 2001")
    write_web("city_growth.json", {"version": 1, "vintage": payload["vintage"], "sources": ["city_growth"], "years": [2001, 2011], "people": out})


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "city_growth.json"
    if not path.exists():
        return [("NOTE", "city_growth.json missing; no growth arrows on the cities")]
    people = json.loads(path.read_text(encoding="utf-8"))["people"]
    now = {c["id"]: c["population"] for c in json.loads((Path(web_dir) / "cities.json").read_text(encoding="utf-8"))}
    bad = [i for i, n in people.items() if i not in now or not 0.8 <= now[i] / n <= MOST]
    return [("FAIL", f"city_growth.json: cities not on the map, or a change that cannot be: {bad[:5]}") if bad
            else ("PASS", f"city_growth.json: the people of {len(people)} cities in 2001")]
