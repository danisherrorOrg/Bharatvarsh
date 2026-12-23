"""Census 2011 figures on today's districts: the crosswalk from the 640 districts of 2011 to the map's 735
(736 records: the polygon over Gilgit-Baltistan and PoK is split between Ladakh and Jammu and Kashmir).

India has made about a hundred districts since 2011, and Census 2011 is still the newest count. The map's outlines
(geoBoundaries 2021) are 2011's everywhere except where a district was made since; land that only moved from one old
district to another (Ponda, Ambattur, Harapanahalli) is still in the old one there. Outlines are not compared: two
sources draw the same border kilometres apart, which moves lakhs of people between districts that never changed.

Rules:

* A 2011 district is the map district with its name (`district_names`), unless a district was made from it.
* The people of a district made since 2011 are the sum of the census's sub-districts (tehsils, taluks, mandals …) that
  went into it (`census2011_subdistricts`: the government directory, then placed.csv). Where a sub-district was itself
  divided, the published 2011 count of the new district decides how many people went (published.csv).
* `method` is "exact" when the district is one 2011 district: every number is the census's own. Otherwise "estimate": all
  counts but the people (workers, households, literates …) are apportioned, the rural ones by the share of the 2011
  district's rural people and the urban ones by the share of its urban people. Rates (literacy, sex ratio …) are taken
  of those sums, so a new district keeps its parent's rural and urban rates.
* `people_match` says how good the number of people is: "census" (one 2011 district), "counted" (the census's sub-districts
  add up to it) or "estimate" (sub-districts were divided and the published count is another, or there is none).
* A-02 gives only totals (2001 and 2011 people on the 2011 district's borders): each part of a 2011 district gets the same
  fraction of its 2001 people as of its 2011 people (so a part keeps its parent's 2001–2011 growth).
* Every person of 2011 is counted exactly once, so the districts of a state add up to it.
"""

from __future__ import annotations

import math
from collections import Counter

from ..core.geo import MapProjection, Shape
from ..core.store import load_interim, save_interim
from . import district_names

REQUIRES = ["_world", "india_boundaries", "census2011_pca", "census2011_b04", "census2011_c01", "census2011_hl",
            "census2011_a02", "census2011_c16", "census2011_subdistricts", "lgd"]
PRODUCES = ["_census_districts"]

TARGET_POINTS = 600  # sample points of an outline split between two states (step 0.7..4 km)
COUNTED = 0.001      # a sum this near the published count is the same count

# Today's districts that get no census figures: the geoBoundaries polygon over Gilgit-Baltistan and Pakistan-occupied
# Kashmir, where the Census of India could not count, in its two parts (india_boundaries.SPLIT_BY_STATE).
NO_DATA = {"76128533B2782141712775", "76128533B2782141712775-JK"}

# Census 2011 state code → today's state/UT codes (ISO 3166-2:IN).
STATES_2011 = {
    "01": ["IN-JK", "IN-LA"], "02": ["IN-HP"], "03": ["IN-PB"], "04": ["IN-CH"], "05": ["IN-UK"], "06": ["IN-HR"],
    "07": ["IN-DL"], "08": ["IN-RJ"], "09": ["IN-UP"], "10": ["IN-BR"], "11": ["IN-SK"], "12": ["IN-AR"],
    "13": ["IN-NL"], "14": ["IN-MN"], "15": ["IN-MZ"], "16": ["IN-TR"], "17": ["IN-ML"], "18": ["IN-AS"],
    "19": ["IN-WB"], "20": ["IN-JH"], "21": ["IN-OD"], "22": ["IN-CG"], "23": ["IN-MP"], "24": ["IN-GJ"],
    "25": ["IN-DH"], "26": ["IN-DH"], "27": ["IN-MH"], "28": ["IN-AP", "IN-TS"], "29": ["IN-KA"], "30": ["IN-GA"],
    "31": ["IN-LD"], "32": ["IN-KL"], "33": ["IN-TN"], "34": ["IN-PY"], "35": ["IN-AN"],
}

# Jammu & Kashmir (2011 state 01) split by district: Ladakh UT (2019) is the 2011 districts Leh (003) and Kargil
# (004), every other 2011 district stayed in Jammu and Kashmir (Jammu and Kashmir Reorganisation Act 2019;
# https://en.wikipedia.org/wiki/Ladakh: "divided into the Kargil and Leh districts in 1979").
LADAKH_2011 = {"003", "004"}

# Delhi's districts were redrawn in 2012 from whole tehsils, so there a tehsil goes where the directory has it, old district
# or new. Its "North" of 2011 is today's Central.
# 2011 districts whose name the map does not have → the map district that got what no other rule places.
HOME = {("07", "North"): ("IN-DL", "Central"), ("17", "Jaintia Hills"): ("IN-ML", "West Jaintia Hills"),
        ("28", "Warangal"): ("IN-TS", "Warangal (U)")}


def homes(pca: dict, districts: list[dict]) -> dict[str, str]:
    """2011 district code → the code of the map district with its name (HOME where that is not the answer)."""
    where = {(d["state_code"], d["name"]): d["code"] for d in districts}
    states = {oc: (["IN-LA"] if oc in LADAKH_2011 else ["IN-JK"]) if d["state"] == "01" else STATES_2011[d["state"]]
              for oc, d in pca.items()}
    out = {}
    for oc, d in pca.items():
        if (d["state"], d["name"]) in HOME and HOME[d["state"], d["name"]] in where:
            out[oc] = where[HOME[d["state"], d["name"]]]
    rows = [{"state": st, "name": d["name"], "oc": oc} for oc, d in pca.items() if oc not in out for st in states[oc]]
    for code, (recs, kind) in district_names.match(rows, [d for d in districts if d["code"] not in NO_DATA], {}).items():
        for r in recs if kind in ("district", "merged") else []:
            if r["oc"] in out:
                raise ValueError(f"two map districts are {r['name']} of 2011")
            out[r["oc"]] = code
    lost = [d["name"] for oc, d in pca.items() if oc not in out]
    if lost:
        raise ValueError(f"2011 districts without a map district of their name: {lost}")
    return out


def place_people(subs: dict, home: dict[str, str], districts: list[dict], lgd: dict[int, str]) -> tuple[dict, dict]:
    """({2011 district: {"rural" | "urban": {map district: share}}}, {map district: "census" | "counted" | "estimate"}).

    `subs` is the census2011_subdistricts interim, `lgd` the directory's district code → map district."""
    where = {(d["state_code"], d["name"]): d["code"] for d in districts}
    placed = {(r["district_2011"], r["subdistrict_2011"]): where[r["state"], r["district"]] for r in subs["placed"]}
    old = set(home.values())
    state_of = {d["code"]: d["state_code"] for d in districts}
    people: dict[str, dict[str, dict[str, float]]] = {}
    loose = {}  # 2011 district → urban people under no sub-district (towns): they are what a new district lacks first
    for a in subs["areas"]:
        oc = a["district"]
        to = placed.get((oc, a["code"])) or lgd.get(a["lgd"]) or home[oc]
        if (oc, a["code"]) not in placed and (to in old and state_of[home[oc]] != "IN-DL" or state_of[to] not in _states(oc, home, state_of)):
            to = home[oc]
        if a["code"] == "99999":
            loose[oc] = a["urban"]
        for kind in ("rural", "urban"):
            got = people.setdefault(oc, {}).setdefault(kind, {})
            got[to] = got.get(to, 0) + a[kind]
    total = lambda k: sum(sh[kind].get(k, 0) for sh in people.values() for kind in sh)  # noqa: E731
    doubt = set()
    for r in subs["published"]:
        k, oc = where[r["state"], r["district"]], r["exchange_with_2011"]
        if r["people"] and oc:  # people of the parent district, or back to it: its towns first, else rural and urban alike
            n, h = r["people"] - total(k), home[oc]
            frm, to = (h, k) if n > 0 else (k, h)
            sh = people[oc]
            if n > 0 and loose.get(oc, 0) >= n:
                parts = {"urban": n}
                loose[oc] -= n
            else:
                have = {kind: sh[kind].get(frm, 0) for kind in sh}
                parts = {kind: abs(n) * v / sum(have.values()) for kind, v in have.items()}
            for kind, m in parts.items():
                sh[kind][frm] -= m
                sh[kind][to] = sh[kind].get(to, 0) + m
        if not r["people"] or abs(total(k) - r["people"]) > COUNTED * r["people"]:
            doubt.add(k)
    # A district is as sure as those it shares a 2011 district with: what one has too many, another lacks.
    sure = {where[r["state"], r["district"]] for r in subs["published"]} - doubt
    parents: dict[str, set[str]] = {}
    for oc, sh in people.items():
        for kind in sh:
            sh[kind] = {k: n for k, n in sh[kind].items() if n > 0}
        for k in {*sh["rural"], *sh["urban"]}:
            parents.setdefault(k, set()).add(oc)
    match = {}
    for k, ocs in parents.items():
        kin = {o for oc in ocs for kind in people[oc] for o in people[oc][kind]}
        match[k] = "census" if kin == {k} and len(ocs) == 1 else "estimate" if k in doubt or (kin & doubt and k not in sure) else "counted"
    shares = {oc: {kind: {k: n / sum(v.values()) for k, n in v.items()} for kind, v in sh.items()} for oc, sh in people.items()}
    return shares, match


def _states(oc: str, home: dict, state_of: dict) -> list[str]:
    """The states a 2011 district may have people in: its own today's, and for Andhra Pradesh's also Telangana."""
    st = state_of[home[oc]]
    return ["IN-AP", "IN-TS"] if st in ("IN-AP", "IN-TS") else [st]


def ring_area(ring) -> float:
    return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]))) / 2


def shape_area(shape: Shape) -> float:
    """Area of a shape (km²); rings inside another ring are holes, approximated by the even-odd sum sign."""
    rings = sorted(shape.rings, key=ring_area, reverse=True)
    total = 0.0
    for k, r in enumerate(rings):
        x, y = r[0]
        depth = sum(1 for o in rings[:k] if Shape([o]).contains(x, y))
        total += ring_area(r) * (-1 if depth % 2 else 1)
    return max(total, 0.0)


def sample_points(shape: Shape, area: float):
    """Points on a square grid inside `shape`, ~TARGET_POINTS of them (at least the centre of the bbox)."""
    step = min(4.0, max(0.7, math.sqrt(max(area, 1.0) / TARGET_POINTS)))
    x0, y0, x1, y1 = shape.bbox
    pts = []
    y = y0 + step / 2
    while y < y1:
        x = x0 + step / 2
        while x < x1:
            if shape.contains(x, y):
                pts.append((x, y))
            x += step
        y += step
    return pts


TABLES = ("pca", "b04", "c01", "hl", "a02", "c16")


def carry_a02(a02: dict, pca: dict, parents: dict[str, dict[str, float]], exact: str | None) -> dict | None:
    """{"p2001", "p2011"} of a current district from its 2011 parents (A-02 counts on 2011 borders).

    Each parent contributes the fraction of its 2011 people that the crosswalk gives this district (rural share ×
    rural people + urban share × urban people, ÷ all its people) of both its 2001 and its 2011 count."""
    if exact:
        a = a02.get(exact)
        return None if not a or a.get("p2001") is None or a.get("p2011") is None else {
            "p2001": a["p2001"], "p2011": a["p2011"]}
    out = {"p2001": 0.0, "p2011": 0.0}
    for oc, w in parents.items():
        a, p = a02.get(oc), pca.get(oc)
        if not a or not p or a.get("p2001") is None or a.get("p2011") is None:
            return None
        tot = (p.get("total") or {}).get("TOT_P")
        r, u = (p.get("rural") or {}).get("TOT_P"), (p.get("urban") or {}).get("TOT_P")
        if not tot or r is None or u is None:
            return None
        frac = (w["rural"] * r + w["urban"] * u) / tot
        out["p2001"] += frac * a["p2001"]
        out["p2011"] += frac * a["p2011"]
    return {k: round(v) for k, v in out.items()}


def _mix(parts: list[tuple[dict | None, float]]) -> dict | None:
    """Σ weight × record over records with the same int keys; None if any part is missing."""
    if not parts or any(p is None for p, _ in parts):
        return None
    keys = [k for k, v in parts[0][0].items() if isinstance(v, (int, float)) or v is None]
    out = {}
    for k in keys:
        vals = [(p.get(k), w) for p, w in parts]
        out[k] = None if any(v is None for v, _ in vals) else round(sum(v * w for v, w in vals))
    return out


def _mix_sparse(parts: list[tuple[dict | None, float]]) -> dict | None:
    """Σ weight × record over records whose missing keys are zeros (C-16: a mother tongue nobody speaks is not
    listed); None if any part is missing."""
    if not parts or any(p is None for p, _ in parts):
        return None
    out: dict[str, float] = {}
    for p, w in parts:
        for k, v in p.items():
            out[k] = out.get(k, 0) + v * w
    return {k: round(v) for k, v in out.items() if round(v)}


def build() -> None:
    world = load_interim("_world")
    bounds = load_interim("india_boundaries")
    pca = load_interim("census2011_pca")["districts"]
    b04 = load_interim("census2011_b04")["districts"]
    c01 = load_interim("census2011_c01")["districts"]
    hl = load_interim("census2011_hl")["districts"]
    a02 = load_interim("census2011_a02")["districts"]
    c16 = load_interim("census2011_c16")["districts"]
    proj = MapProjection(**world["projection"])

    def shape(rings):
        return Shape([[proj(lon, lat) for lon, lat in r] for r in rings])

    by_code = {d["code"]: d for d in bounds["districts"]}
    codes = world["counties"]
    new_shapes = [shape(by_code[c]["rings"]) for c in codes]
    lgd = {r["lgd"]: c for c, (recs, _) in district_names.match(load_interim("lgd")["districts"], bounds["districts"], {}).items() for r in recs}
    by_home, match = place_people(load_interim("census2011_subdistricts"), homes(pca, bounds["districts"]), bounds["districts"], lgd)
    at = {c: k for k, c in enumerate(codes)}
    shares = {oc: {kind: {at[c]: v for c, v in sh[kind].items()} for kind in sh} for oc, sh in by_home.items()}

    # A district split by state keeps the whole outline in each part: its area is the share of the outline's
    # sample points inside that state's ADM1 polygon.
    part_share: dict[int, float] = {}
    st_shape = {st["code"]: shape(st["rings"]) for st in bounds["states"]}
    for k, c in enumerate(codes):
        b = by_code[c]
        if b.get("split_of"):
            pts = sample_points(new_shapes[k], shape_area(new_shapes[k]))
            sibs = [by_code[o]["state_code"] for o in codes if by_code[o].get("split_of") == b["split_of"]]
            hits = {st: sum(1 for x, y in pts if st_shape[st].contains(x, y)) for st in sibs}
            part_share[k] = hits[b["state_code"]] / (sum(hits.values()) or 1)

    parents: dict[int, dict[str, dict[str, float]]] = {}
    for oc, sh in shares.items():
        for kind in ("rural", "urban"):
            for k, s in sh[kind].items():
                parents.setdefault(k, {}).setdefault(oc, {"rural": 0.0, "urban": 0.0})[kind] = s

    rows, counts = [], {"exact": 0, "estimate": 0, "none": 0}
    for k, code in enumerate(codes):
        ps = parents.get(k, {})
        area = round(shape_area(new_shapes[k]) * part_share.get(k, 1.0), 1)
        if not ps:
            rows.append({"code": code, "area_km2": area, "method": None, "people_match": None, "parents": [], **{t: None for t in TABLES}})
            counts["none"] += 1
            continue
        top = max(ps, key=lambda oc: ps[oc]["rural"])
        exact = match[code] == "census"
        method = "exact" if exact else "estimate"
        counts[method] += 1
        rec = {"code": code, "area_km2": area, "method": method, "people_match": match[code],
               "parents": sorted(([oc, round(w["rural"], 4), round(w["urban"], 4)] for oc, w in ps.items()),
                                 key=lambda p: -p[1] - p[2]),
               **{t: {} for t in TABLES if t not in ("a02", "c16")}}
        for src, table in (("pca", pca), ("b04", b04), ("c01", c01), ("hl", hl)):
            for tru in ("rural", "urban"):
                rec[src][tru] = _mix([(table.get(oc, {}).get(tru), 1.0 if exact else w[tru]) for oc, w in ps.items()])
            r, u = rec[src]["rural"], rec[src]["urban"]
            if exact:
                rec[src]["total"] = table[top].get("total")
            else:
                rec[src]["total"] = None if r is None or u is None else {
                    key: None if r[key] is None or u[key] is None else r[key] + u[key] for key in r}
        rec["a02"] = carry_a02(a02, pca, ps, top if exact else None)
        if exact:
            rec["c16"] = (c16.get(top) or {}).get("total")
        else:  # rural and urban speakers follow rural and urban people, like every other count
            r = _mix_sparse([((c16.get(oc) or {}).get("rural"), w["rural"]) for oc, w in ps.items()])
            u = _mix_sparse([((c16.get(oc) or {}).get("urban"), w["urban"]) for oc, w in ps.items()])
            rec["c16"] = None if r is None or u is None else {k: r.get(k, 0) + u.get(k, 0) for k in {*r, *u}}
        rows.append(rec)

    how = Counter(match.values())
    print(f"    {counts['exact']} districts are one 2011 district, {counts['estimate']} were made or changed since "
          f"({how['counted']} with their people counted, {how['estimate']} estimated), {counts['none']} without census data")
    save_interim("_census_districts", {
        "districts": rows,
        "shares": {oc: {kind: {codes[k]: round(s, 4) for k, s in sh[kind].items()} for kind in sh}
                   for oc, sh in shares.items()},
        "method": " ".join(__doc__.split("Rules:")[1].split()),
    })
