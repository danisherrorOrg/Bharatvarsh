"""What each district grows (a helper of counties.py and lenses.py, not a builder).

The crop table (`des_apy`, DES district crop statistics) names districts its own way, so map districts find their row
by name (district_names.py): own name, else the merged rows (Bhiwani with Charkhi Dadri), else the district it was
carved from (≈: its shares, not its hectares). Every share is of the area the district reports for the crops in the
table (see pipeline/sources/crops.py: tea, coffee and rubber are missing), not of its sown area.

Crops are put in KINDS for the map; the district panel names the single crops.
"""

from __future__ import annotations

from collections import Counter

from . import district_names

# Kind id → (name, colour, the crop table's groups and crop ids it holds). Order = the legend's order.
KINDS: dict[str, tuple[str, str, set[str]]] = {
    "rice": ("Rice", "#5fae4e", {"rice"}),
    "wheat": ("Wheat", "#e8c547", {"wheat"}),
    "maize": ("Maize", "#f08c2e", {"maize"}),
    "millets": ("Millets", "#9c6b3e", {"millet"}),
    "pulses": ("Pulses", "#d55e7a", {"pulse"}),
    "oilseeds": ("Oilseeds", "#8e7cc3", {"oilseed"}),
    "cotton": ("Cotton", "#f4f1e8", {"cotton"}),
    "sugarcane": ("Sugarcane", "#3fa7a0", {"sugar"}),
    "jute": ("Jute and other fibres", "#c7b37f", {"fibre"}),
    "plantation": ("Coconut, arecanut and cashew", "#1e6b45", {"plantation"}),
    "spices": ("Spices", "#c0392b", {"spice"}),
    "horticulture": ("Fruit and vegetables", "#e377c2", {"horticulture"}),
    "other": ("Other crops", "#8a8a96", {"cereal", "other"}),  # barley, other cereals, tobacco, guar
}
KIND_IDS = list(KINDS)
# Single crops with a share column (and lens) of their own: kind id → counties.json column.
SHARE_COLUMNS = {"rice": "crop_rice", "wheat": "crop_wheat", "millets": "crop_millets", "pulses": "crop_pulses",
                 "oilseeds": "crop_oilseeds", "cotton": "crop_cotton", "sugarcane": "crop_sugarcane"}
TOP = 3  # crops named in top_crops


def kind_of(crop_id: str, group: str) -> str:
    """The KINDS id of a crop: its own id where a kind is that crop, else its group's kind."""
    for kid, (_, _, members) in KINDS.items():
        if crop_id in members:
            return kid
    for kid, (_, _, members) in KINDS.items():
        if group in members:
            return kid
    raise ValueError(f"crop {crop_id} (group {group}) has no kind")


def percent(f: float) -> str:
    """0.004 → "<1%", 0.513 → "51%"."""
    return f"{round(100 * f)}%" if f >= 0.005 else "<1%"


def district_crops(apy: dict, districts: list[dict], parent_name: dict) -> dict[str, dict]:
    """Map district code → {main_crop, top_crops, crops_area, crops_year, crops_match, crop_* shares}; every value
    None where no row is found. `districts`: [{code, name, state_code}] (india_boundaries)."""
    crops = apy["crops"]
    m = district_names.match(apy["districts"], districts, parent_name)
    print(f"    des_apy match: {dict(Counter(kind for _, kind in m.values()))}")
    out = {}
    for d in districts:
        recs, how = m[d["code"]]
        area: Counter = Counter()
        for r in recs:
            area.update(r["area_ha"])
        total = sum(area.values())
        if not recs or not total:
            out[d["code"]] = {"main_crop": None, "top_crops": None, "crops_area": None, "crops_year": None,
                              "crops_match": None, **{c: None for c in SHARE_COLUMNS.values()}}
            continue
        by_kind: Counter = Counter()
        for cid, ha in area.items():
            by_kind[kind_of(cid, crops[cid]["group"])] += ha
        main = max(KIND_IDS, key=lambda k: (by_kind[k], -KIND_IDS.index(k)))
        out[d["code"]] = {
            "main_crop": main,
            "top_crops": "; ".join(f"{crops[c]['name']} {percent(ha / total)}" for c, ha in area.most_common(TOP)),
            "crops_area": total if how != "parent" else None,
            "crops_year": "; ".join(sorted({r["year"].replace("-20", "-") for r in recs})),
            "crops_match": how,
            **{col: by_kind[k] / total for k, col in SHARE_COLUMNS.items()},
        }
    return out
