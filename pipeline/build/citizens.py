"""Citizens: each city's mix of people for the City View's person icons, from Census 2011.

Three rows per city:

* **workforce**: main workers by industry: the city's own cultivators and agricultural labourers (PCA), and its
  other main workers split like the urban B-04 workers of its 2011 district(s) (districts.city_mix: an estimate, ≈).
* **age**: people in age bands, from C-14 City (five-year groups), with a median age interpolated within its group.
* **education**: people aged 25 and above by their highest level, from C-08 City (those "unclassified" left out).

C-14 City and C-08 City cover the 505 Class I cities (statutory towns of 1 lakh or more). A UA's row adds up all its
member towns that are Class I cities; a city with none (a UA of smaller towns) gets null age and education rows,
never zeros. The Census has no commuting table, and where people were born (D-series migration) is not yet fetched,
so the US version's commute and nativity rows are gone.

The national row: India's urban main workers (B-04) for the workforce, and all 505 Class I cities together for age
and education (the city tables have no all-India row), so cities are compared with urban India.

Icon counts (`figures`) use largest-remainder rounding, so each row's figures add up exactly to its icon count.
`specialists` lists categories at least SPECIALIST_HIGH or at most SPECIALIST_LOW times the national share (up to
MAX_HIGH over-represented, then MAX_LOW under-represented; categories under MIN_SHARE in both are skipped).
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .districts import city_mix

REQUIRES = ["census2011_cities", "census2011_b04", "census2011_pca", "cities.json"]
PRODUCES = ["citizens.json"]

FIGURES = {"workforce": 20, "age": 10, "education": 10}
SPECIALIST_HIGH = 1.5
SPECIALIST_LOW = 0.67
MIN_SHARE = 0.01
MAX_HIGH, MAX_LOW = 4, 2


def _g(key, label, icon, parts):
    return {"key": key, "label": label, "icon": icon, "parts": parts}


GROUPS = {
    "workforce": [
        _g("farmer", "Farming, plantation, forestry and fishing", "c-farmer", ["cultivators", "agri_labourers", "plantation"]),
        _g("maker", "Manufacturing (household industry too) and mining", "c-maker", ["manufacturing", "manufacturing_hhi", "mining"]),
        _g("builder", "Construction, power and water", "c-builder", ["construction", "utilities"]),
        _g("trader", "Trade and repair", "c-trader", ["trade", "trade_hhi"]),
        _g("mover", "Transport and storage", "c-mover", ["transport"]),
        _g("service", "Hotels, restaurants, domestic work and other services", "c-service",
           ["accommodation", "other_services", "other_services_hhi"]),
        _g("office", "IT, finance, real estate and professional services", "c-office",
           ["information", "information_hhi", "finance_professional"]),
        _g("official", "Public administration, defence and support services", "c-official", ["admin_public"]),
        _g("teacher", "Education and health", "c-teacher", ["education_health"]),
    ],
    "age": [
        _g("child", "Children (0–14)", "c-child", ["0-4", "5-9", "10-14"]),
        _g("young", "Young adults (15–29)", "c-young", ["15-19", "20-24", "25-29"]),
        _g("midlife", "Middle-aged (30–59)", "c-midlife", ["30-34", "35-39", "40-44", "45-49", "50-54", "55-59"]),
        _g("elder", "60 and older", "c-elder", ["60-64", "65-69", "70-74", "75-79", "80+"]),
    ],
    "education": [
        _g("no_schooling", "Cannot read and write", "c-edu0", ["illiterate"]),
        _g("below_secondary", "Literate, up to middle school", "c-edu1",
           ["literate_no_level", "below_primary", "primary", "middle"]),
        _g("secondary", "Matric or higher secondary", "c-edu2", ["matric", "higher_secondary"]),
        _g("diploma", "Diploma or certificate (not a degree)", "c-edu3", ["diploma_non_technical", "diploma_technical"]),
        _g("graduate", "Graduate and above", "c-edu4", ["graduate"]),
    ],
}
ROW_LABELS = {
    "workforce": "Main workers by industry (Census 2011 B-04 mix of the city's district(s), ≈)",
    "age": "People by age (Census 2011 C-14 City)",
    "education": "People aged 25 and above by highest level (Census 2011 C-08 City; unclassified left out)",
}
AGE_BOUNDS = {"0-4": (0, 5), "5-9": (5, 10), "10-14": (10, 15), "15-19": (15, 20), "20-24": (20, 25), "25-29": (25, 30),
              "30-34": (30, 35), "35-39": (35, 40), "40-44": (40, 45), "45-49": (45, 50), "50-54": (50, 55),
              "55-59": (55, 60), "60-64": (60, 65), "65-69": (65, 70), "70-74": (70, 75), "75-79": (75, 80),
              "80+": (80, 90)}


def largest_remainder(values: dict[str, float], n: int) -> dict[str, int]:
    """Integer counts summing exactly to n, proportional to `values` (Hamilton's method). Ties in the remainders go
    to the larger value, then to the earlier key. Negative values count as 0; all-zero input gives all zeros."""
    keys = list(values)
    vals = [max(0.0, float(values[k] or 0)) for k in keys]
    total = sum(vals)
    if total <= 0 or n <= 0:
        return {k: 0 for k in keys}
    quotas = [v * n / total for v in vals]
    base = [math.floor(q) for q in quotas]
    order = sorted(range(len(keys)), key=lambda i: (-(quotas[i] - base[i]), -vals[i], i))
    for i in order[: n - sum(base)]:
        base[i] += 1
    return dict(zip(keys, base))


def median_age(ages: dict[str, float]) -> float | None:
    """The median age, interpolated linearly within its five-year group ("Age not stated" left out)."""
    known = [(AGE_BOUNDS[k], ages.get(k) or 0) for k in AGE_BOUNDS]
    total = sum(n for _, n in known)
    if total <= 0:
        return None
    half, seen = total / 2, 0.0
    for (lo, hi), n in known:
        if n and seen + n >= half:
            return round(lo + (half - seen) / n * (hi - lo), 1)
        seen += n
    return None


def row(source: dict | None, name: str) -> dict | None:
    """A citizens row from a {part: count} record, or None."""
    if not source:
        return None
    counts = {g["key"]: round(sum(source.get(p) or 0 for p in g["parts"])) for g in GROUPS[name]}
    total = sum(counts.values())
    if total <= 0:
        return None
    out = {"total": total, "counts": counts, "shares": {k: round(v / total, 3) for k, v in counts.items()}}
    if name in FIGURES:
        out["figures"] = largest_remainder(counts, FIGURES[name])
    if name == "age":
        out["median"] = median_age(source)
    if name == "education":
        out["graduates"] = round(counts["graduate"] / total, 3)
    return out


def specialists(r: dict, nat: dict) -> list[dict]:
    hi, lo = [], []
    for name in GROUPS:
        a, b = r.get(name), nat.get(name)
        if not a or not b:
            continue
        for k, n in a["counts"].items():
            s, ns = n / a["total"], b["counts"][k] / b["total"]
            if not ns or (s < MIN_SHARE and ns < MIN_SHARE):
                continue
            ratio = s / ns
            item = {"row": name, "key": k, "share": round(s, 3), "national": round(ns, 3), "ratio": round(ratio, 2)}
            if ratio >= SPECIALIST_HIGH:
                hi.append(item)
            elif ratio <= SPECIALIST_LOW:
                lo.append(item)
    hi.sort(key=lambda x: -x["ratio"])
    lo.sort(key=lambda x: x["ratio"])
    return hi[:MAX_HIGH] + lo[:MAX_LOW]


def _clean(name: str) -> str:
    """'Greater Mumbai (M Corp.)' / '(g) Kalol (M+OG)' → 'greater mumbai' / 'kalol'."""
    name = re.sub(r"^\([a-z]\)\s*", "", name.strip())
    return re.sub(r"\s*\(.*$", "", name).strip().lower()


def city_tables(city: dict, ua: dict | None, tables: dict, by_name: dict) -> list[dict]:
    """The C-14/C-08 City records of a city: a town's own (by its code), or a UA's member towns (by name)."""
    st, code = city["id"].split("-", 1)
    if city.get("kind") != "ua":
        rec = tables.get(f"{st}-{code}")
        return [rec] if rec else []
    names = [_clean(t) for t in (city.get("towns") or [])] or [_clean(re.sub(r" UA$", "", city.get("full", "")))]
    keys = []
    for n in dict.fromkeys(names):
        found = by_name.get((st, n), [])
        if len(found) == 1 and found[0] not in keys:
            keys.append(found[0])
    return [tables[k] for k in keys]


def _sum(recs: list[dict], field: str) -> dict | None:
    if not recs:
        return None
    out: dict[str, float] = {}
    for r in recs:
        for k, v in (r.get(field) or {}).items():
            out[k] = out.get(k, 0) + (v or 0)
    return out


def build() -> None:
    cp = load_interim_payload("census2011_cities")
    tables = cp["data"]["cities"]
    by_name: dict[tuple[str, str], list[str]] = {}
    for key, t in tables.items():
        by_name.setdefault((key.split("-")[0], _clean(t["name"])), []).append(key)
    b04 = load_interim("census2011_b04")
    uas = {u["id"]: u for u in load_interim("census2011_pca")["uas"]}
    cities = json.loads((WEB_DATA / "cities.json").read_text())

    nat_work = {g: sum((s.get("urban") or {}).get(g) or 0 for s in b04["states"].values()) for g in b04["groups"]}
    all_tables = list(tables.values())
    national = {"workforce": row(nat_work, "workforce"), "age": row(_sum(all_tables, "age"), "age"),
                "education": row(_sum(all_tables, "education"), "education"), "specialists": []}

    out: dict[str, dict | None] = {}
    used: set[int] = set()
    for c in cities:
        ua = uas.get(c["id"])
        recs = city_tables(c, ua, tables, by_name)
        used.update(id(r) for r in recs)
        parts = {"workforce": row(city_mix(ua, b04["districts"]) if ua else None, "workforce"),
                 "age": row(_sum(recs, "age"), "age"), "education": row(_sum(recs, "education"), "education")}
        if all(v is None for v in parts.values()):
            out[c["id"]] = None
            continue
        parts["specialists"] = specialists(parts, national)
        parts["reliable"] = True
        parts["towns_counted"] = [r["name"] for r in recs]
        out[c["id"]] = parts

    groups = {name: [{k: g[k] for k in ("key", "label", "icon")} | {"lines": " + ".join(g["parts"])} for g in gs]
              for name, gs in GROUPS.items()}
    doc = {
        "version": 1, "vintage": "Census of India 2011 (B-04, C-14 City, C-08 City)", "year": 2011,
        "sources": ["census2011_b04", "census2011_pca", "census2011_cities"],
        "figures": FIGURES, "rows": ROW_LABELS, "groups": groups,
        "rule": {"specialist_high": SPECIALIST_HIGH, "specialist_low": SPECIALIST_LOW, "min_share": MIN_SHARE,
                 "max_high": MAX_HIGH, "max_low": MAX_LOW,
                 "text": f"Specialists: categories whose share is at least {SPECIALIST_HIGH:g}× or at most "
                         f"{SPECIALIST_LOW:g}× urban India's (workers: India's urban main workers; age and education: "
                         f"all {len(tables)} Class I cities together)."},
        "national": national,
        "cities": out,
    }
    write_web("citizens.json", doc)
    n_age = sum(1 for v in out.values() if v and v["age"])
    print(f"    {sum(1 for v in out.values() if v)}/{len(out)} cities; age and education for {n_age}; "
          f"{len(tables) - len(used)} of {len(tables)} Class I cities are in no city's row")


# ------------------------------------------------------------------ check


def _check_row(cid: str, name: str, r: dict, bad: list) -> None:
    keys = [g["key"] for g in GROUPS[name]]
    if list(r.get("counts", {})) != keys:
        bad.append(f"{cid} {name}: categories {list(r.get('counts', {}))}")
        return
    if sum(r["counts"].values()) != r.get("total") or r["total"] <= 0:
        bad.append(f"{cid} {name}: counts do not add up to the total")
    if any(v < 0 for v in r["counts"].values()):
        bad.append(f"{cid} {name}: a negative count")
    if name in FIGURES and sum((r.get("figures") or {}).values()) != FIGURES[name]:
        bad.append(f"{cid} {name}: figures do not add up to {FIGURES[name]}")


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "citizens.json"
    if not path.exists():
        return [("NOTE", "citizens.json not built (optional; run: build citizens --deps)")]
    doc = json.loads(path.read_text())
    missing = [k for k in ("version", "vintage", "sources", "figures", "rows", "groups", "national", "cities") if k not in doc]
    if missing:
        return [("FAIL", f"citizens.json lacks {missing}")]
    bad: list[str] = []
    cpath = Path(web_dir) / "cities.json"
    if cpath.exists():
        ids = {c["id"] for c in json.loads(cpath.read_text())}
        if set(doc["cities"]) != ids:
            bad.append(f"cities differ from cities.json ({len(set(doc['cities']) ^ ids)} ids)")
    for name in GROUPS:
        if doc["national"].get(name):
            _check_row("national", name, doc["national"][name], bad)
        else:
            bad.append(f"national {name} row missing")
    for cid, r in doc["cities"].items():
        if r is None:
            continue
        for name in GROUPS:
            if r.get(name) is not None:
                _check_row(cid, name, r[name], bad)
        for s in r.get("specialists") or []:
            if s.get("row") not in GROUPS or s.get("key") not in {g["key"] for g in GROUPS[s["row"]]}:
                bad.append(f"{cid}: unknown specialist {s}")
    if bad:
        return [("FAIL", f"citizens.json: {len(bad)} problems, e.g. {bad[:3]}")]
    have = sum(1 for r in doc["cities"].values() if r)
    ages = sum(1 for r in doc["cities"].values() if r and r.get("age"))
    return [("PASS", f"citizens.json: {have}/{len(doc['cities'])} cities, {ages} with age and education rows")]
