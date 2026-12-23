"""Hindi names of places → names_hi.json (docs/DATA_CONTRACTS.md). The browser loads it in the Hindi interface, or when
somebody types Hindi in the search box.

Names are Wikidata's Hindi labels: a district's by its name and state (district_names.py: old and new names are the same
district), a city's or town's by its GeoNames place, everything else by its Wikidata id. A place without a label is left out.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from ..core.geo import MapProjection
from ..core.paths import WEB_DATA
from ..core.store import load_interim, load_interim_payload, write_web
from .district_names import match
from .official_names import DISTRICTS as RENAMED
from .health import norm

REQUIRES = ["_world", "wikidata_hindi_names", "geonames_cities", "osm_nature", "osm_canals_falls", "cities.json", "search.json"]
PRODUCES = ["names_hi.json"]

# Districts Wikidata names in another way, or not in Hindi: (name on the map, state) → its Hindi name, written by hand.
BY_HAND = {
    ("Anantapur", "IN-AP"): "अनंतपुर", ("Nagaon", "IN-AS"): "नगांव", ("Central", "IN-DL"): "मध्य दिल्ली", ("East", "IN-DL"): "पूर्वी दिल्ली",
    ("North", "IN-DL"): "उत्तरी दिल्ली", ("North East", "IN-DL"): "उत्तर पूर्वी दिल्ली", ("North West", "IN-DL"): "उत्तर पश्चिमी दिल्ली",
    ("South", "IN-DL"): "दक्षिणी दिल्ली", ("South East", "IN-DL"): "दक्षिण पूर्वी दिल्ली", ("South West", "IN-DL"): "दक्षिण पश्चिमी दिल्ली",
    ("West", "IN-DL"): "पश्चिमी दिल्ली", ("Bhiwani", "IN-HR"): "भिवानी", ("Palwal", "IN-HR"): "पलवल",
    ("Mumbai", "IN-MH"): "मुंबई शहर", ("Hnahthial", "IN-MZ"): "ह्नाथियाल",
    ("Khawzawl", "IN-MZ"): "खॉज़ॉल", ("Saitual", "IN-MZ"): "सैतुअल", ("Mahe", "IN-PY"): "माहे", ("Yanam", "IN-PY"): "यानम",
    ("Ganganagar", "IN-RJ"): "श्रीगंगानगर", ("Jayashankar", "IN-TS"): "जयशंकर भूपालपल्ली", ("Komaram Bheem", "IN-TS"): "कोमरम भीम आसिफ़ाबाद",
}
BY_HAND.update({(name, state): hi for (state, _), (name, hi) in RENAMED.items()})
# Wikidata gives the caves near Vidisha the Hindi name of the caves near Bhubaneswar, and those only half of theirs.
PLACES_BY_HAND = {
    "Q4250472": "उदयगिरि गुफाएं, विदिशा",  # https://en.wikipedia.org/wiki/Udayagiri_Caves
    "Q3536413": "उदयगिरि और खंडगिरि गुफाएं",  # https://en.wikipedia.org/wiki/Udayagiri_and_Khandagiri_Caves
}
CITY_KM = 15.0  # a GeoNames place of the city's name this near it is the city
# Known names: `check` fails when one is lost or wrong. (list, key: a district and its state, else the id or the name)
KNOWN = [("districts", ("Vidisha", "IN-MP"), "विदिशा"), ("rivers", "Betwa", "बेतवा"), ("places", "Q9141", "ताजमहल")]


def of_the_place(label: str) -> str:
    """Wikidata's item of a town is now and then that of its district: "विजयपुर जिला" is the town of विजयपुर."""
    return re.sub(r"\s+(?:जिला|ज़िला)$", "", label)


def district_labels(rows: list[dict], counties: list[dict]) -> list[str | None]:
    """Per district of world.json: its Hindi name, or None. Two items of one name (an old district and a new one) are the
    same name; when their Hindi differs the first is kept."""
    first: dict[tuple, dict] = {}
    for r in rows:
        first.setdefault((r["state"], norm(r["name"]) + "".join(re.findall(r"\d", r["name"]))), r)
    found = match(list(first.values()), [{"code": c["code"], "name": c["name"], "state_code": c["state"]} for c in counties], {})
    return [BY_HAND.get((c["name"], c["state"])) or (recs[0]["hi"] if recs and how == "district" else None)
            for c, (recs, how) in ((c, found[c["code"]]) for c in counties)]


def city_labels(cities: list[dict], geo: list[dict], places: dict[str, str], proj) -> dict[str, str]:
    by_name: dict[str, list] = {}
    for p in geo:
        if str(p["id"]) in places:
            for n in {p["name"], p["ascii"], *p["alt"]}:
                by_name.setdefault(norm(n), []).append((p, proj(p["lon"], p["lat"])))
    out = {}
    for c in cities:
        near = [p for p, (x, y) in by_name.get(norm(c["name"]), []) if (x - c["x"]) ** 2 + (y - c["y"]) ** 2 <= CITY_KM ** 2]
        if near:
            out[c["id"]] = of_the_place(places[str(max(near, key=lambda p: p["population"])["id"])])
    return out


def build() -> None:
    payload = load_interim_payload("wikidata_hindi_names")
    data, world = payload["data"], load_interim("_world")
    counties = json.loads((WEB_DATA / "world.json").read_text())["counties"]
    cities = json.loads((WEB_DATA / "cities.json").read_text())
    search = json.loads((WEB_DATA / "search.json").read_text())
    places = data["places"]
    nature, falls = load_interim("osm_nature"), load_interim("osm_canals_falls")["falls"]
    wikidata = {r["id"]: r["wikidata"] for rows in (*(v for v in nature.values() if isinstance(v, list)), falls)
                for r in rows if isinstance(r, dict) and r.get("wikidata")}
    col = {c: k for k, c in enumerate(search["columns"])}
    ids, rivers = {}, {}
    for r in search["rows"]:
        i, name = r[col["id"]], r[col["name"]]
        if r[col["kind"]] in ("river", "canal") and name in data["rivers"]:
            rivers[name] = data["rivers"][name]
        elif i is not None and not r[col["kind"]].startswith("r:"):
            hi = PLACES_BY_HAND.get(str(i)) or places.get(str(i)) or places.get(wikidata.get(i))
            if hi:
                ids[str(i)] = of_the_place(hi)
    out = {"version": 1, "vintage": payload["vintage"], "sources": ["wikidata_hindi_names"], "districts": district_labels(data["districts"], counties),
           "cities": city_labels(cities, load_interim("geonames_cities")["places"], places, MapProjection(**world["projection"])),
           "rivers": dict(sorted(rivers.items())), "places": dict(sorted(ids.items()))}
    print(f"    {sum(1 for d in out['districts'] if d)} of {len(counties)} districts, {len(out['cities'])} of {len(cities)} cities, "
          f"{len(rivers)} rivers, {len(ids)} other places")
    write_web("names_hi.json", out, ascii=False)


def check(web_dir) -> list[tuple[str, str]]:
    path = Path(web_dir) / "names_hi.json"
    if not path.exists():
        return [("NOTE", "names_hi.json missing; Hindi names not checked")]
    doc = json.loads(path.read_text(encoding="utf-8"))
    counties = json.loads((Path(web_dir) / "world.json").read_text())["counties"]
    labels = [*(d for d in doc["districts"] if d), *(v for k in ("cities", "rivers", "places") for v in doc[k].values())]
    bad = [v for v in labels if not re.search(r"[\u0900-\u097F]", v) or re.search(r"[A-Za-z]", v)]
    out = [("FAIL", f"names_hi.json: {len(bad)} names not in Hindi ({bad[:3]})") if bad or len(doc["districts"]) != len(counties)
           else ("PASS", f"names_hi.json: {len(labels)} Hindi names well formed")]
    at = {(c["name"], c["state"]): k for k, c in enumerate(counties)}
    wrong = [hi for kind, key, hi in KNOWN if len(labels) > 1000  # the whole map, not the tests' small one
             and (doc["districts"][at[key]] if kind == "districts" and key in at else doc[kind].get(key) if kind != "districts" else hi) != hi]
    out.append(("FAIL", f"names_hi.json: known names lost: {wrong}") if wrong else ("PASS", "names_hi.json: the known names are right"))
    return out
