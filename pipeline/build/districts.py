"""Districts: a city's industry specialisation (Census 2011, table B-04) as strategy-game districts.

B-04 counts main workers by industrial category (NIC 2008 sections, grouped; household industry apart) for each
2011 district, rural and urban; it is not tabulated for urban agglomerations. So a city's mix is the **urban** B-04
mix of the 2011 district(s) it lies in, weighted by the city's people in each (as cities.json `jobs`), applied to
the city's own main workers other than cultivators and agricultural labourers (PCA). Its workers per group are
therefore estimates (≈), and two cities in the same district share one mix.

Location quotient (LQ) = (the city's share of main workers in the district's groups) ÷ (India's urban share). For a
map district (world.json `counties`, today's 735) it is its rural + urban B-04 workers (carried onto today's districts
by pipeline/build/census_districts.py) against India's total.

The rule (published in the file as `rule.text`):
* A district's score is the LQ of the sum of its groups.
* It **appears** when that LQ is at least MIN_LQ and it has at least MIN_JOBS workers or MIN_SHARE of the city's,
  or when one of its listed specialities (`sub`) has an LQ of at least SPECIALTY_LQ with at least SPECIALTY_JOBS
  workers or SPECIALTY_SHARE of the city's, never under MIN_JOBS.
* Districts are ranked by strength = workers above the national norm (emp - emp / LQ), taking the larger of the
  district's and its qualifying speciality's; up to MAX_PER_CITY are kept.
* The city type `badge` comes from the strongest district, unless another is extreme (LQ >= BADGE_LQ and >=
  BADGE_SHARE of the city's workers). That district must stand out clearly: an LQ of at least BADGE_MIN_LQ, or a
  speciality at SPECIALTY_LQ, with at least MIN_JOBS workers. Its label is the speciality's nickname when one has LQ >= SPECIALTY_LQ, else
  the district's. A Government plaza in the national capital is "Capital city". No such district → no badge (the UI says "Diversified").
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web

REQUIRES = ["census2011_b04", "census2011_pca", "_census_districts", "_world", "cities.json", "world.json"]
PRODUCES = ["districts.json"]

MIN_LQ = 1.25
MIN_JOBS = 1000
MIN_SHARE = 0.01
SPECIALTY_LQ = 3.0
SPECIALTY_JOBS = 5000
SPECIALTY_SHARE = 0.005
MAX_PER_CITY = 5
TOP_INDUSTRIES = 8
BADGE_MIN_LQ = 1.5  # the City View marks a share as high from 1.5× too
BADGE_LQ = 6.0
BADGE_SHARE = 0.03
FARM = ("cultivators", "agri_labourers")  # a city's own PCA counts; B-04's urban farm workers are not used

# B-04 group labels (pipeline/sources/census2011.py B04_GROUPS; NIC 2008 sections).
GROUPS = {
    "cultivators": "Cultivators", "agri_labourers": "Agricultural labourers",
    "plantation": "Plantation, livestock, forestry and fishing", "mining": "Mining and quarrying",
    "manufacturing_hhi": "Manufacturing, household industry", "manufacturing": "Manufacturing, other than household industry",
    "utilities": "Electricity, gas, water and waste", "construction": "Construction",
    "trade_hhi": "Trade and repair, household industry", "trade": "Wholesale and retail trade, repair",
    "transport": "Transport and storage", "accommodation": "Hotels and restaurants",
    "information_hhi": "Information and communication, household industry", "information": "Information and communication",
    "finance_professional": "Finance, real estate, professional and scientific services",
    "admin_public": "Administrative services and public administration (incl. defence)",
    "education_health": "Education, health and social work",
    "other_services_hhi": "Arts, recreation and other services, household industry",
    "other_services": "Arts, recreation, other services and domestic work",
}


def _d(id, name, color, groups, sub, badge, labels, description, caveat=None):
    return {"id": id, "name": name, "icon": "d-" + id.replace("_", "-"), "color": color, "groups": groups,
            "sub": sub, "badge": {"id": badge[0], "label": badge[1], "labels": labels},
            "description": description, "caveat": caveat}


CATALOG = [
    _d("campus", "Campus", "#4a7bd0", ["information", "information_hhi", "education_health"],
       {"information": "IT & communication", "education_health": "Education & health"},
       ("scientific", "Knowledge city"), {"information": "Tech city", "education_health": "Knowledge city"},
       "Knowledge work: information and communication (software, IT services, telecoms, publishing, broadcasting) "
       "and education, health and social work.", "B-04 counts education and health together."),
    _d("commercial_hub", "Commercial hub", "#d0a23a", ["trade", "trade_hhi", "finance_professional"],
       {"trade": "Wholesale & retail trade", "finance_professional": "Finance & professional services"},
       ("commercial", "Trading city"), {"trade": "Market town", "finance_professional": "Finance city"},
       "Commerce: wholesale and retail trade, banking, insurance, real estate and professional services."),
    _d("industrial_zone", "Industrial zone", "#c2643a", ["manufacturing", "manufacturing_hhi", "mining"],
       {"manufacturing": "Factories", "manufacturing_hhi": "Household industry", "mining": "Mining & quarrying"},
       ("industrial", "Factory town"),
       {"manufacturing": "Factory town", "manufacturing_hhi": "Craft town", "mining": "Mining town"},
       "Manufacturing (factories and household industry such as handloom weaving) and mining and quarrying."),
    _d("entertainment_complex", "Entertainment complex", "#d0508a", ["accommodation"], {},
       ("entertainment", "Tourist town"), {},
       "Hotels and restaurants (NIC section I).", "Restaurants are everywhere, so only a high share counts."),
    _d("government_plaza", "Government plaza", "#8a9a5b", ["admin_public"], {},
       ("governmental", "Government town"), {},
       "Public administration and defence, with administrative and support services (NIC sections N and O).",
       "B-04 groups the two sections together; armed forces count where they are posted."),
    _d("aqueduct", "Aqueduct & dam", "#3f8fa8", ["utilities"], {},
       ("utility", "Utility town"), {},
       "Electricity, gas, water supply and waste (NIC sections D and E): power stations, dams and waterworks."),
]
BY_ID = {d["id"]: d for d in CATALOG}

RULE_TEXT = (
    f"A district appears when the city's workers in its industries have a location quotient (the city's share of "
    f"main workers in them divided by India's urban share) of at least {MIN_LQ:g} and number at least {MIN_JOBS:,} "
    f"or {MIN_SHARE:.0%} of the city's, or when one of its listed specialities has a quotient of at least "
    f"{SPECIALTY_LQ:g} with at least {SPECIALTY_JOBS:,} workers or {SPECIALTY_SHARE:.1%} of the city's (and never "
    f"fewer than {MIN_JOBS:,}). Districts are ranked by how many workers they have above the national norm (workers "
    f"minus workers divided by the quotient); up to {MAX_PER_CITY} per city. Census 2011 table B-04 is not tabulated "
    f"for cities, so a city's mix is the urban mix of its 2011 district(s), applied to its own main workers: an "
    f"estimate. The city type is named after the strongest district, or after one with a quotient of at least "
    f"{BADGE_LQ:g} and {BADGE_SHARE:.0%} of the city's workers when there is one, and by its speciality when that "
    f"passes; a Government plaza in Delhi is 'Capital city'. That district needs a quotient of at least "
    f"{BADGE_MIN_LQ:g} (or a passing speciality) and {MIN_JOBS:,} workers; otherwise the city is 'Diversified'."
)
COUNTY_NOTE = ("A map district's quotients compare its rural and urban main workers (Census 2011 B-04, carried onto "
               "today's districts) with India's total; the same rule, without the city's urban basis.")


def _r(x, nd=3):
    return None if x is None else round(x, nd)


def lq(emp, total, nat_emp, nat_total) -> float | None:
    if not total or not nat_total or not nat_emp or emp is None:
        return None
    return (emp / total) / (nat_emp / nat_total)


def excess(emp: float, q: float | None) -> float:
    """Workers above the national norm: emp - emp / LQ (0 when LQ <= 1)."""
    return emp - emp / q if q and q > 1 else 0.0


def evaluate(emp: dict[str, float], total: float, nat: dict[str, float], nat_total: float) -> list[dict]:
    """Every district that passes the rule for this group mix, strongest first (max MAX_PER_CITY)."""
    out = []
    for d in CATALOG:
        e = sum(emp.get(g) or 0 for g in d["groups"])
        if e <= 0:
            continue
        dlq = lq(e, total, sum(nat[g] for g in d["groups"]), nat_total)
        share = e / total
        broad = dlq is not None and dlq >= MIN_LQ and (e >= MIN_JOBS or share >= MIN_SHARE)
        subs = []
        for g in d["sub"]:
            s = emp.get(g) or 0
            if s < MIN_JOBS:
                continue
            slq = lq(s, total, nat[g], nat_total)
            if slq is not None and slq > 1:
                subs.append((g, slq, s, excess(s, slq)))
        special = [x for x in subs if x[1] >= SPECIALTY_LQ and (x[2] >= SPECIALTY_JOBS or x[2] >= SPECIALTY_SHARE * total)]
        best_sub = max(special or subs, key=lambda x: x[3], default=None)
        if not (broad or special):
            continue
        strength = max(excess(e, dlq) if broad else 0, best_sub[3] if special else 0)
        out.append({
            "id": d["id"], "lq": _r(dlq, 2), "emp": round(e), "share": _r(share, 4), "avg_pay": None,
            "sub": best_sub[0] if best_sub else None, "sub_lq": _r(best_sub[1], 2) if best_sub else None,
            "sub_emp": round(best_sub[2]) if best_sub else None, "sub_lower_bound": False if best_sub else None,
            "via": "broad" if broad else "specialty", "strength": round(strength),
            "suppressed": 0, "lower_bound": False,
        })
    out.sort(key=lambda r: -r["strength"])
    return out[:MAX_PER_CITY]


def badge_district(dists: list[dict]) -> dict | None:
    """The district the city type is named after: the strongest, unless a listed district is extreme. None when that
    one does not stand out clearly or has few workers: no weaker district takes its place."""
    if not dists:
        return None
    extreme = [d for d in dists if d["lq"] is not None and d["lq"] >= BADGE_LQ and (d["share"] or 0) >= BADGE_SHARE]
    best = max(extreme, key=lambda d: d["strength"]) if extreme else dists[0]
    clear = (best["lq"] or 0) >= BADGE_MIN_LQ or (best.get("sub_lq") or 0) >= SPECIALTY_LQ
    return best if clear and best["emp"] >= MIN_JOBS else None


def badge_for(best: dict | None, capital: bool = False) -> dict | None:
    if not best:
        return None
    d = BY_ID[best["id"]]
    sub = best["sub"]
    use_sub = sub is not None and best["sub_lq"] is not None and best["sub_lq"] >= SPECIALTY_LQ
    label = d["badge"]["labels"].get(sub, d["badge"]["label"]) if use_sub else d["badge"]["label"]
    if capital and d["id"] == "government_plaza":
        label = "Capital city"
    if use_sub:
        text = f"{d['sub'][sub]}: {best['sub_lq']:.1f}× India's urban share of workers"
    else:
        text = f"{d['name']}: {best['lq']:.1f}× India's urban share of workers"
    return {"id": d["badge"]["id"], "label": label, "district": d["id"], "text": text, "basis": "census2011_b04"}


def city_mix(ua: dict, b04: dict) -> dict[str, float] | None:
    """≈ main workers per B-04 group: the city's own farm workers, and its other main workers split like the urban
    B-04 workers (farm groups left out) of its 2011 districts, weighted by its people in each."""
    rest = (ua["MAINWORK_P"] or 0) - (ua["MAIN_CL_P"] or 0) - (ua["MAIN_AL_P"] or 0)
    total_pop = sum(ua["district_pop"].values()) or 1
    mix: dict[str, float] = {}
    for dt, pop in ua["district_pop"].items():
        urban = (b04.get(dt) or {}).get("urban")
        if not urban:
            continue
        other = {g: urban.get(g) or 0 for g in GROUPS if g not in FARM}
        n = sum(other.values())
        for g, v in other.items():
            mix[g] = mix.get(g, 0.0) + (pop / total_pop) * (v / n if n else 0)
    w = sum(mix.values())
    if not w or not ua["MAINWORK_P"]:
        return None
    out = {g: rest * v / w for g, v in mix.items()}
    out.update(cultivators=ua["MAIN_CL_P"] or 0, agri_labourers=ua["MAIN_AL_P"] or 0)
    return out


def top_groups(emp: dict[str, float], total: float, nat: dict[str, float], nat_total: float) -> list[dict]:
    rows = []
    for g in GROUPS:
        if g in FARM or (emp.get(g) or 0) < MIN_JOBS:
            continue
        q = lq(emp[g], total, nat[g], nat_total)
        if q is not None:
            rows.append({"group": g, "emp": round(emp[g]), "lq": _r(q, 2), "avg_pay": None, "oty_pct": None,
                         "suppressed": 0, "lower_bound": False})
    rows.sort(key=lambda r: -r["lq"])
    return rows[:TOP_INDUSTRIES]


def build() -> None:
    b04_payload = load_interim_payload("census2011_b04")
    b04 = b04_payload["data"]
    uas = {u["id"]: u for u in load_interim("census2011_pca")["uas"]}
    cities = json.loads((WEB_DATA / "cities.json").read_text())

    nat_urban = {g: sum((s.get("urban") or {}).get(g) or 0 for s in b04["states"].values()) for g in GROUPS}
    nat_urban_main = sum(nat_urban.values())
    nat_total = {g: sum((s.get("total") or {}).get(g) or 0 for s in b04["states"].values()) for g in GROUPS}
    nat_total_main = sum(nat_total.values())

    out_cities: dict[str, dict | None] = {}
    for c in cities:
        ua = uas.get(c["id"])
        emp = city_mix(ua, b04["districts"]) if ua else None
        if not emp:
            out_cities[c["id"]] = None
            continue
        total = sum(emp.values())
        dists = evaluate(emp, total, nat_urban, nat_urban_main)
        out_cities[c["id"]] = {
            "emp": round(total), "avg_pay": None, "counties": None,
            "top": top_groups(emp, total, nat_urban, nat_urban_main), "districts": dists,
            "badge": badge_for(badge_district(dists), bool(c.get("capital"))),
        }

    out_counties = {}
    for d in load_interim("_census_districts")["districts"]:
        rec = d.get("b04") or {}
        emp = {g: (rec.get("rural") or {}).get(g, 0) + (rec.get("urban") or {}).get(g, 0) for g in GROUPS}
        total = sum(emp.values())
        if total <= 0:
            continue
        dists = evaluate(emp, total, nat_total, nat_total_main)
        out_counties[d["code"]] = {"emp": round(total), "districts": [[x["id"], x["lq"], x["emp"]] for x in dists]}

    doc = {
        "version": 1, "vintage": b04_payload.get("vintage") or "Census of India 2011, table B-04", "year": 2011,
        "sources": ["census2011_b04", "census2011_pca"],
        "rule": {"min_lq": MIN_LQ, "min_jobs": MIN_JOBS, "min_share": MIN_SHARE, "specialty_lq": SPECIALTY_LQ,
                 "specialty_jobs": SPECIALTY_JOBS, "specialty_share": SPECIALTY_SHARE, "max_per_city": MAX_PER_CITY,
                 "badge_min_lq": BADGE_MIN_LQ, "badge_lq": BADGE_LQ, "badge_share": BADGE_SHARE, "text": RULE_TEXT, "county_note": COUNTY_NOTE},
        "catalog": CATALOG,
        "industries": {g: {"title": t, "nat_emp": nat_urban[g]} for g, t in GROUPS.items()},
        "national": {"emp": nat_urban_main, "emp_total": nat_total_main, "avg_pay": None},
        "cities": out_cities,
        "counties": out_counties,
    }
    write_web("districts.json", doc)
    have = [v for v in out_cities.values() if v]
    badges: dict[str, int] = {}
    for v in have:
        lab = v["badge"]["label"] if v["badge"] else "(diversified)"
        badges[lab] = badges.get(lab, 0) + 1
    print(f"    {len(have)}/{len(out_cities)} cities, {len(out_counties)} map districts; badges: {badges}")


# ------------------------------------------------------------------ check


def check(web_dir: Path) -> list[tuple[str, str]]:
    p = Path(web_dir) / "districts.json"
    if not p.exists():
        return [("NOTE", "districts.json not built (optional; run: build districts --deps)")]
    try:
        doc = json.loads(p.read_text())
    except ValueError as e:
        return [("FAIL", f"districts.json does not parse: {e}")]
    missing = [k for k in ("version", "vintage", "year", "sources", "rule", "catalog", "industries", "national",
                           "cities", "counties") if k not in doc]
    if missing:
        return [("FAIL", f"districts.json lacks {missing}")]
    probs = []
    ids = [d.get("id") for d in doc["catalog"]]
    if len(set(ids)) != len(ids):
        probs.append("catalog ids repeat")
    for d in doc["catalog"]:
        bad = [g for g in d.get("groups", []) if g not in doc["industries"]]
        if bad or not d.get("groups"):
            probs.append(f"catalog {d.get('id')}: unknown groups {bad}")
        if set(d.get("sub") or {}) - set(d.get("groups") or []):
            probs.append(f"catalog {d.get('id')}: a speciality outside its groups")
    if not isinstance(doc["rule"], dict) or not isinstance(doc["rule"].get("text"), str):
        probs.append("rule.text missing")
    cpath = Path(web_dir) / "cities.json"
    city_ids = {c["id"] for c in json.loads(cpath.read_text())} if cpath.exists() else None
    cities = doc["cities"] if isinstance(doc["cities"], dict) else {}
    if city_ids is not None and set(cities) != city_ids:
        probs.append(f"cities keys differ from cities.json ({len(set(cities) ^ city_ids)} ids)")
    known = set(ids)
    for cid, row in cities.items():
        if row is None:
            continue
        ds = row.get("districts") or []
        if len(ds) > doc["rule"].get("max_per_city", MAX_PER_CITY):
            probs.append(f"city {cid}: too many districts")
        for d in ds:
            if d.get("id") not in known:
                probs.append(f"city {cid}: unknown district {d.get('id')}")
            elif d.get("emp") is None or d["emp"] <= 0 or (d.get("lq") is not None and d["lq"] <= 0):
                probs.append(f"city {cid}: district {d['id']} has no workers")
        if [d.get("strength") for d in ds] != sorted((d.get("strength") for d in ds), reverse=True):
            probs.append(f"city {cid}: districts not strongest first")
        b = row.get("badge")
        if b is not None and b.get("district") not in {d.get("id") for d in ds}:
            probs.append(f"city {cid}: badge district not among its districts")
        for t in row.get("top") or []:
            if t.get("group") not in doc["industries"]:
                probs.append(f"city {cid}: unknown group {t.get('group')}")
    wpath = Path(web_dir) / "world.json"
    codes = {c.get("code") for c in json.loads(wpath.read_text()).get("counties", [])} if wpath.exists() else None
    if codes is not None and set(doc["counties"]) - codes:
        probs.append(f"{len(set(doc['counties']) - codes)} unknown district codes")
    if probs:
        return [("FAIL", f"districts.json: {len(probs)} problems, e.g. {probs[:3]}")]
    have = sum(1 for v in cities.values() if v)
    badged = sum(1 for v in cities.values() if v and v.get("badge"))
    return [("PASS", f"districts.json: {have}/{len(cities)} cities with a mix, {badged} with a city type; "
                     f"{len(doc['counties'])} map districts")]
