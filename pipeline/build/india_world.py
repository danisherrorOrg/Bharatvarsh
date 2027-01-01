"""India among the countries of the world: ten measures, every country's figure → india_world.json.

All countries are compared in one and the same year, chosen for each measure by year_of(): the newest figures come in over months, and
a year in which the United States is still missing would lift India by a place.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.store import load_interim_payload, write_web

REQUIRES = ["world_bank"]
PRODUCES = ["india_world.json"]

MIN_SHARE = 0.9  # of the countries of the fullest of the three years before
TOP = 10
RULE = (f"Each measure is of the newest year with a figure for India and for the world, in which at least {round(100 * MIN_SHARE)}% as many countries "
        f"have a figure as in the fullest of the three years before. For a total, such as the GDP, none of the {TOP} highest countries of the year before may be missing.")

# key, unit, kind ("total": India's share of the world can be given; "each": a figure for one person, which has no share)
MEASURES = [
    ("population", "people", "total"), ("life", "years", "each"), ("gdp", "usd", "total"), ("gdp_person", "usd", "each"),
    ("exports", "usd", "total"), ("imports", "usd", "total"), ("articles", "count", "total"), ("internet", "share", "each"),
    ("area", "km2", "total"), ("cereals", "tonnes", "total"),
]


def year_of(years: dict[str, dict[str, float]], kind: str) -> str:
    """The year to compare all countries in (RULE)."""
    for y in sorted(years, reverse=True):
        now, before = years[y], years.get(str(int(y) - 1), {})
        full = max([len(years.get(str(int(y) - k), {})) for k in (1, 2, 3)])
        top = sorted((c for c in before if c != "WLD"), key=lambda c: -before[c])[:TOP]
        if {"IND", "WLD"} <= now.keys() and len(now) >= MIN_SHARE * full and (kind == "each" or all(c in now for c in top)):
            return y
    raise ValueError("no year with enough countries")


def tidy(v: float | None, unit: str) -> float | int | None:
    """Six figures are enough to rank by, but people are counted in full; per cents become shares."""
    if v is None:
        return None
    if unit == "people":
        return round(v)
    x = float(f"{v / 100 if unit == 'share' else v:.6g}")
    return int(x) if x == int(x) else x


def build() -> None:
    payload = load_interim_payload("world_bank")
    wb = payload["data"]
    ids = sorted(wb["countries"], key=lambda c: wb["countries"][c]["name"])
    measures = []
    for key, unit, kind in MEASURES:
        year = year_of(wb["indicators"][key], kind)
        have = wb["indicators"][key][year]
        measures.append({"key": key, "unit": unit, "kind": kind, "year": int(year), "world": tidy(have["WLD"], unit),
                         "values": [tidy(have.get(c), unit) for c in ids]})
        rank = 1 + sum(v > have["IND"] for c, v in have.items() if c != "WLD")
        print(f"    {key} {year}: India {rank} of {len(have) - 1}")
    write_web("india_world.json", {
        "version": 1, "vintage": payload["vintage"], "sources": ["world_bank"], "rule": RULE,
        "countries": [[wb["countries"][c]["code"], wb["countries"][c]["name"]] for c in ids], "measures": measures})


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "india_world.json"
    if not path.exists():
        return [("NOTE", "india_world.json missing; not checked")]
    d = json.loads(path.read_text(encoding="utf-8"))
    codes = [c[0] for c in d.get("countries", [])]
    if d.get("version") != 1 or "IN" not in codes or len(set(codes)) != len(codes):
        return [("FAIL", "india_world.json: version, or a country twice, or no India")]
    bad, by = [], {m.get("key"): m for m in d["measures"]}
    if list(by) != [k for k, _, _ in MEASURES]:
        bad.append("the measures are not the contract's")
    for key, m in by.items():
        have = [v for v in m["values"] if v is not None]
        if len(m["values"]) != len(codes) or m["values"][codes.index("IN")] is None:
            bad.append(f"{key}: a figure is missing")
        elif min(have) < 0 or (m["unit"] == "share" and max(have) > 1):
            bad.append(f"{key}: a figure out of range")
        elif m["kind"] == "total" and not 0.5 <= sum(have) / m["world"] <= 1.1:  # the World Bank's world also holds its estimates for missing countries
            bad.append(f"{key}: the countries add up to {sum(have) / m['world']:.0%} of the world")
        elif m["kind"] == "each" and not min(have) <= m["world"] <= max(have):
            bad.append(f"{key}: the world is outside its countries")
    return [("FAIL", f"india_world.json: {b}") for b in bad] or [
        ("PASS", f"india_world.json: {len(by)} measures of {len(codes)} countries, {min(m['year'] for m in by.values())} to {max(m['year'] for m in by.values())}")]
