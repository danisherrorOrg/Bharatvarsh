"""The people of India, its states and districts in the twelve censuses from 1901 to 2011 → people_1901.json (docs/DATA_CONTRACTS.md).
Shown by web/js/ext/moving/people.js.

The Census worked the older counts out again on the borders of 2011, so a district is the same land in every year. Where it has no count for a
district but one for the state (Delhi, Manipur, Mizoram, Sikkim, parts of Punjab and Haryana in the early censuses, Assam in 1981), what the
state's other districts leave is divided among those without one, as their people were divided in the first census after it. That is our estimate,
and "estimated" names it. Where the state has no count either (Arunachal Pradesh before 1961), or its count covers only the other districts (the
hills of Nagaland), there is none: null.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web

REQUIRES = ["people_1901", "world.json", "counties.json"]
PRODUCES = ["people_1901.json"]


def fill(districts: dict[str, dict], states: dict[str, list]) -> dict[str, list[int]]:
    """Put an estimate where a district has no count but its state has one that is not used up. → {code: [indexes of the years estimated]}"""
    by_state: dict[str, list[dict]] = {}
    for code, d in districts.items():
        by_state.setdefault(d["state"], []).append({"code": code, "people": d["people"]})
    out: dict[str, list[int]] = {}
    for state, all_of in by_state.items():
        counts = [list(d["people"]) for d in all_of]  # as counted: an estimate is never made from an estimate
        for i, total in enumerate(states[state]):
            without = [k for k, c in enumerate(counts) if c[i] is None]
            rest = (total or 0) - sum(c[i] or 0 for c in counts)
            if not without or rest <= 0:
                continue
            later = next(j for j in range(i + 1, len(counts[0])) if all(counts[k][j] for k in without))
            base = sum(counts[k][later] for k in without)
            for k in without:
                all_of[k]["people"][i] = round(rest * counts[k][later] / base)
                out.setdefault(all_of[k]["code"], []).append(i)
    return out


def build() -> None:
    payload = load_interim_payload("people_1901")
    data = payload["data"]
    estimated = fill(data["districts"], data["states"])
    world = json.loads((WEB_DATA / "world.json").read_text(encoding="utf-8"))
    counties = json.loads((WEB_DATA / "counties.json").read_text(encoding="utf-8"))
    code, was, method = (counties["columns"].index(c) for c in ("code", "census_2011", "method"))
    if [r[code] for r in counties["rows"]] != [c["code"] for c in world["counties"]]:
        raise ValueError("counties.json rows are not in world.json county order: rebuild counties")
    abbr = {s["abbr"] for s in world["states"]}
    print(f"    {len(data['districts'])} districts, {len(estimated)} with an estimate in some census")
    write_web("people_1901.json", {
        "version": 1, "vintage": payload["vintage"], "sources": ["people_1901"], "years": data["years"],
        "india": data["states"]["IN"], "states": {k: v for k, v in data["states"].items() if k in abbr},
        "districts": {k: d["people"] for k, d in data["districts"].items()}, "estimated": estimated,
        # the district of 2011 that each district of the map was ("255;249": made from two), and whether it still is that one
        "was": [r[was] or None for r in counties["rows"]], "same": [int(r[method] == "exact") for r in counties["rows"]],
    })


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "people_1901.json"
    if not path.exists():
        return [("NOTE", "people_1901.json missing; 'People since 1901' cannot open")]
    d = json.loads(path.read_text(encoding="utf-8"))
    counties = json.loads((Path(web_dir) / "counties.json").read_text(encoding="utf-8"))
    rows = [dict(zip(counties["columns"], r)) for r in counties["rows"]]
    n, bad = len(d["years"]), []
    if d["years"] != list(range(1901, 2012, 10)) or len(d["was"]) != len(rows) or len(d["same"]) != len(rows):
        bad.append("years or the list of districts")
    for k, v in [("IN", d["india"]), *d["states"].items(), *d["districts"].items()]:
        if len(v) != n or v[-1] is None or any(x is not None and (not isinstance(x, int) or x <= 0) for x in v):
            bad.append(f"the row of {k}")
    for r, was, same in zip(rows, d["was"], d["same"]):
        parts = [d["districts"].get(c) for c in was.split(";")] if was else []
        if None in parts:
            bad.append(f"{r['name']} was {was}, which has no row")
        elif same:  # the table against the Census tables A-02 and PCA that the map has
            p2001, p2011 = parts[0][-2:]
            if p2011 != r["population"] or abs(p2011 / p2001 - 1 - r["decadal_growth"]) > 1e-4:
                bad.append(f"{r['name']}: another count than counties.json")
    if sum(v[-1] for v in d["states"].values()) != sum(r["population"] or 0 for r in rows):
        bad.append("the states of 2011 do not add up to the districts of the map")
    return [("FAIL", f"people_1901.json: {bad[:5]}") if bad else
            ("PASS", f"people_1901.json: {len(d['districts'])} districts in {n} censuses; 2001 and 2011 agree with counties.json")]
