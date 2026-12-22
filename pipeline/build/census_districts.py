"""Census 2011 figures on today's districts: the crosswalk from the 640 districts of 2011 to the map's 735
(736 records: the polygon over Gilgit-Baltistan and PoK is split between Ladakh and Jammu and Kashmir).

India has split, merged and redrawn districts since 2011, and Census 2011 is still the newest count. So each 2011
district (DataMeet outline, keyed by its Census code) is sampled on an equal-area grid (map km, ~600 points) and every
sample point is looked up in today's districts (geoBoundaries ADM2, the map's own).

Rules:

* A point counts only in a current district of a state/UT that the 2011 state became (Andhra Pradesh → Andhra
  Pradesh or Telangana, Dadra & Nagar Haveli and Daman & Diu → their merged UT, every other state → itself; Jammu &
  Kashmir by district, as Ladakh is exactly its 2011 districts Leh and Kargil and the rest stayed Jammu and Kashmir),
  and never in the polygon over Gilgit-Baltistan and PoK, where the Census
  could not count (NO_DATA).
* Two shares of each 2011 district in each current one: **rural** = the share of its sample points (area), **urban**
  = the share of its built-up land (each point weighted by the ESA WorldCover built-up share of the 3 × 3 arc-minute
  block around it; area where the district has none). Shares under MIN_SHARE are dropped as outline slivers and the
  rest rescaled to 1, so every person of 2011 is counted exactly once.
* A current district gets, for every count of the PCA, B-04, C-01 (religion) and the houselisting tables (people,
  workers, literates, households with electricity …), Σ rural share ×
  the 2011 district's rural count + Σ urban share × its urban count. Rates (literacy, sex ratio …) are then taken
  of those sums, so a district cut from one 2011 district keeps its parent's rural and urban rates. A-02 gives
  only totals (2001 and 2011 people on the 2011 district's borders): each part of a 2011 district gets the same
  fraction of its 2001 people as of its 2011 people (so a part keeps its parent's 2001–2011 growth).
* `method` is "exact" when one 2011 district lies wholly in the current district (after slivers, both ways) and
  covers at least EXACT of its area: its numbers are the census's own totals. Otherwise "estimate": a split or
  redrawn district, whose counts are apportioned as above, an estimate (≈). The two outline sets are drawn from
  different sources, so a few unchanged districts land here too (their estimate is then close to the census figure).

The plan (TODO.md 4.3) first suggested giving every part of a split district its parent's full figures; that counts
the same people two or three times (a state's districts would add up to more than the state), so counts are
apportioned instead and every such district is marked.
"""

from __future__ import annotations

import math

from ..core.geo import MapProjection, Shape, ShapeIndex
from ..core.store import load_interim, save_interim

REQUIRES = ["_world", "india_boundaries", "datameet_districts_2011", "census2011_pca", "census2011_b04", "census2011_c01",
            "census2011_hl", "census2011_a02", "census2011_c16", "worldcover"]
PRODUCES = ["_census_districts"]

MIN_SHARE = 0.02    # smaller pieces of a 2011 district are outline slivers, not real transfers
EXACT = 0.95        # mutual coverage for a 1:1 district
TARGET_POINTS = 600  # sample points per 2011 district (step 0.7..4 km)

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

# 2011 districts whose borders have not changed since 2011, by (state, today's geoBoundaries name). The DataMeet and
# geoBoundaries outlines disagree enough here (8% of DataMeet's Kargil falls in geoBoundaries' Leh) that the
# sampled crosswalk would move people between them, so each is pinned 1:1 to its 2011 district. Leh and Kargil were
# Ladakh's only two districts from 1979 until new ones were carved out (eight by 2026, none of them in geoBoundaries
# 2021); https://en.wikipedia.org/wiki/Ladakh.
UNCHANGED_2011 = {"003": ("IN-LA", "Leh(Ladakh)"), "004": ("IN-LA", "Kargil")}


# 2011 districts whose DataMeet outline is wrong, so sampling it would misplace their people: 2011 code → {(state, today's
# name): (share of its rural people, share of its urban people)}. DataMeet labels the Jiribam exclave "Imphal West" (277)
# and draws both Imphals as "Imphal East" (278); all other 638 outlines were checked by name on 2026-12-21. Jiribam was a
# subdivision of Imphal East until December 2016, with 42,838 people in 2011, 16.75% of them urban
# (https://en.wikipedia.org/wiki/Jiribam_district): 35,663 of Imphal East's 272,906 rural people and 7,175 of its
# 183,207 urban ones.
OUTLINE_WRONG = {
    "277": {("IN-MN", "Imphal West"): (1.0, 1.0)},
    "278": {("IN-MN", "Imphal East"): (1 - 35663 / 272906, 1 - 7175 / 183207),
            ("IN-MN", "Jiribam"): (35663 / 272906, 7175 / 183207)},
}


def replace_wrong_outlines(shares: dict, from_parent: dict, codes: list[str], by_code: dict) -> None:
    """Give each OUTLINE_WRONG district its written-down shares instead of the sampled ones (in place)."""
    where = {(by_code[c]["state_code"], by_code[c]["name"]): k for k, c in enumerate(codes)}
    for oc, parts in OUTLINE_WRONG.items():
        shares[oc] = {"rural": {where[p]: r for p, (r, _) in parts.items()},
                      "urban": {where[p]: u for p, (_, u) in parts.items()}}
        for parents in from_parent.values():
            parents.pop(oc, None)


def pin_unchanged(shares: dict, from_parent: dict, codes: list[str], by_code: dict) -> None:
    """Make each UNCHANGED_2011 district map 1:1 onto its current district (in place)."""
    where = {(by_code[c]["state_code"], by_code[c]["name"]): k for k, c in enumerate(codes)}
    for oc, key in UNCHANGED_2011.items():
        if key not in where:
            raise ValueError(f"UNCHANGED_2011: no current district {key} for 2011 district {oc}")
        k = where[key]
        shares[oc] = {"rural": {k: 1.0}, "urban": {k: 1.0}}
        for parents in from_parent.values():
            parents.pop(oc, None)
        from_parent[k] = {oc: 1.0}


def districts_2011(old: list[dict]) -> dict[str, list[str]]:
    """2011 district code → the states it may count in, where narrower than STATES_2011 (J&K's districts)."""
    return {d["code"]: ["IN-LA"] if d["code"] in LADAKH_2011 else ["IN-JK"] for d in old if d["state"] == "01"}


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


def _normalise(w: dict[int, float]) -> dict[int, float]:
    """Shares of a weight dict, pieces under MIN_SHARE dropped and the rest rescaled to 1."""
    n = sum(w.values())
    if n <= 0:
        return {}
    kept = {k: v / n for k, v in w.items() if v / n >= MIN_SHARE}
    t = sum(kept.values())
    return {k: v / t for k, v in kept.items()}


def crosswalk(old: list[dict], new_shapes: list[Shape], new_states: list[str], allowed: dict[str, list[str]],
              built=None, allowed_districts: dict[str, list[str]] | None = None):
    """Shares of each old district in the new ones, two ways: {"rural": by area, "urban": by built-up land}.

    `built(x, y)` is the built-up weight of a point (0..1; WorldCover developed share of its hex). Where a district
    has no built-up sample, its urban share falls back to area. Also {new index: {old code: covered fraction of the
    new district's area}} for the exactness test. `allowed_districts` (2011 code → states) overrides `allowed`
    (2011 state code → states) for single districts."""
    index = ShapeIndex(new_shapes, cell_km=60)
    new_area = [shape_area(s) for s in new_shapes]
    shares: dict[str, dict[str, dict[int, float]]] = {}
    from_parent: dict[int, dict[str, float]] = {}
    for d in old:
        shape = d["shape"]
        area = shape_area(shape)
        pts = sample_points(shape, area)
        by_area: dict[int, float] = {}
        by_built: dict[int, float] = {}
        ok = set((allowed_districts or {}).get(d["code"]) or allowed.get(d["state"], []))
        for x, y in pts:
            k = index.locate(x, y)
            if k >= 0 and new_states[k] in ok:
                by_area[k] = by_area.get(k, 0) + 1
                b = built(x, y) if built else 0.0
                if b > 0:
                    by_built[k] = by_built.get(k, 0) + b
        rural = _normalise(by_area)
        shares[d["code"]] = {"rural": rural, "urban": _normalise(by_built) or rural}
        cell = area / max(len(pts), 1)  # km² per sample
        for k, c in by_area.items():
            from_parent.setdefault(k, {})[d["code"]] = c * cell / new_area[k] if new_area[k] else 0.0
    return shares, from_parent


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
    dm = load_interim("datameet_districts_2011")["districts"]
    pca = load_interim("census2011_pca")["districts"]
    b04 = load_interim("census2011_b04")["districts"]
    c01 = load_interim("census2011_c01")["districts"]
    hl = load_interim("census2011_hl")["districts"]
    a02 = load_interim("census2011_a02")["districts"]
    c16 = load_interim("census2011_c16")["districts"]
    proj = MapProjection(**world["projection"])

    def shape(rings):
        return Shape([[proj(lon, lat) for lon, lat in r] for r in rings])

    # DataMeet has one district as two features in a few cases: merge by Census code.
    old: dict[str, dict] = {}
    for d in dm:
        o = old.setdefault(d["code"], {"code": d["code"], "state": d["state"], "name": d["name"], "rings": []})
        o["rings"] += d["rings"]
    for o in old.values():
        o["shape"] = shape(o["rings"])
    missing = sorted(set(pca) - set(old))
    if missing:
        raise ValueError(f"2011 districts without an outline: {missing}")

    by_code = {d["code"]: d for d in bounds["districts"]}
    codes = world["counties"]
    new_shapes = [shape(by_code[c]["rings"]) for c in codes]
    new_states = [by_code[c]["state_code"] for c in codes]
    wc = load_interim("worldcover")
    wrows, west, north, res = wc["rows"], wc["west"], wc["north"], wc["res"]
    built_ch = next(ch for ch, code in wc["legend"].items() if code == 50)

    def built(x, y):
        """Share of built-up WorldCover pixels (1 arc-minute) in the 3 × 3 block around the point."""
        lon, lat = proj.inverse(x, y)
        c0, r0 = math.floor((lon - west) * res), math.floor((north - lat) * res)
        n = sum(1 for r in range(r0 - 1, r0 + 2) if 0 <= r < len(wrows)
                for c in range(c0 - 1, c0 + 2) if 0 <= c < len(wrows[r]) and wrows[r][c] == built_ch)
        return n / 9

    allowed = {st: list(v) for st, v in STATES_2011.items()}
    new_states = [c if codes[k] not in NO_DATA else None for k, c in enumerate(new_states)]
    shares, from_parent = crosswalk(list(old.values()), new_shapes, new_states, allowed, built,
                                    districts_2011(list(old.values())))
    pin_unchanged(shares, from_parent, codes, by_code)
    replace_wrong_outlines(shares, from_parent, codes, by_code)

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
            rows.append({"code": code, "area_km2": area, "method": None, "parents": [], **{t: None for t in TABLES}})
            counts["none"] += 1
            continue
        top = max(ps, key=lambda oc: ps[oc]["rural"])
        # 1:1 when one 2011 district lies wholly here (after slivers, both ways of sharing) and covers this one too.
        exact = (len(ps) == 1 and shares[top]["rural"] == {k: 1.0} and shares[top]["urban"] == {k: 1.0}
                 and from_parent.get(k, {}).get(top, 0) >= EXACT)
        method = "exact" if exact else "estimate"
        counts[method] += 1
        rec = {"code": code, "area_km2": area, "method": method,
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

    lost = sorted(oc for oc, sh in shares.items() if not sh["rural"])
    print(f"    {counts['exact']} districts exact (one 2011 district), {counts['estimate']} apportioned, "
          f"{counts['none']} without census data" + (f"; 2011 districts unplaced: {lost}" if lost else ""))
    save_interim("_census_districts", {
        "districts": rows,
        "shares": {oc: {kind: {codes[k]: round(s, 4) for k, s in sh[kind].items()} for kind in sh}
                   for oc, sh in shares.items()},
        "method": " ".join(__doc__.split("Rules:")[1].split("The plan")[0].split()),
    })
