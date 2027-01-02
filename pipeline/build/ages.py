"""Age pyramids (issue 25): people by age and sex of India, each state and each district of 2011 (Census table C-14) → ages.json.

A district of today is drawn from the districts of 2011 it was made from (`census_2011` in counties.json): the same people where it has not changed,
otherwise the whole of its older district or districts, and the page says so. A state of today is the sum of the districts of 2011 that are in it now,
each counted where most of its people are: so Telangana and Ladakh have a pyramid, though the census had neither."""

from __future__ import annotations

import json
from collections import Counter, defaultdict

from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web
from ..sources.census_ages import GROUPS

REQUIRES = ["census_ages", "counties.json"]
PRODUCES = ["ages.json"]


def state_now(rows: list[dict]) -> dict[str, str]:
    """District of 2011 → the state that most of its people are in today."""
    people: dict[str, Counter] = defaultdict(Counter)
    for r in rows:
        parents = r["census_2011"].split(";") if r["census_2011"] else []
        for p in parents:
            people[p][r["state"]] += (r["population"] or 0) / len(parents)
    return {p: c.most_common(1)[0][0] for p, c in people.items()}


def build() -> None:
    doc = json.loads((WEB_DATA / "counties.json").read_text())
    rows = [dict(zip(doc["columns"], r)) for r in doc["rows"]]
    payload = load_interim_payload("census_ages")
    ages = payload["data"]["districts"]
    off = [r["name"] for r in rows if r["method"] == "exact" and r["population"] != sum(ages[r["census_2011"]]["male"] + ages[r["census_2011"]]["female"]) + ages[r["census_2011"]]["unknown"]]
    if off:
        raise ValueError(f"ages: other people than counties.json has in {off[:5]}")
    now = state_now(rows)
    if set(now) != set(ages):
        raise ValueError(f"ages: no place today for {sorted(set(ages) ^ set(now))[:5]}")
    states: dict[str, list[int]] = {}
    for code, d in ages.items():
        for place in ("IN", now[code]):
            states[place] = [a + b for a, b in zip(states.get(place, [0] * 2 * len(GROUPS)), d["male"] + d["female"])]
    write_web("ages.json", {
        "vintage": payload["vintage"], "license": "Government of India open data (GODL-India): Census of India 2011",
        "groups": [g.replace("-", "–") for g in GROUPS], "unknown": sum(d["unknown"] for d in ages.values()),
        "states": dict(sorted(states.items())), "districts": {c: d["male"] + d["female"] for c, d in sorted(ages.items())},
    })
    print(f"    {len(states) - 1} states, {len(ages)} districts of 2011")
