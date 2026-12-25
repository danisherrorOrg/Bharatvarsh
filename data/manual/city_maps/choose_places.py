"""One-off: the frame, the old town and the landmarks of every other city of the site → chosen.json.

  uv run --no-project --with shapely python choose_places.py <folder of `fetch`> <folder of the Wikidata lists> [city ...]
  python name_places.py <chosen.json>      → more_places.json, with the names in Hindi

The first sixteen cities were framed and filled by hand (CITIES of make_city_maps.py, landmarks.json). This does it for the
453 others by rule: the named places of OpenStreetMap (in the Overture extract), of Wikidata and of our own heritage list
(data/manual/heritage/sites.csv) are put in kinds, scored, and the best twelve that have room beside each other are kept.
The frame moves by up to 600 m to take in the best of them. Every place is where its source has it; what is drawn there is
a drawing of its kind ("any:temple"), not of the building itself.

centres.json: the cities, with the middle and the size of their first frame. The Wikidata lists are one file a class
(wd_<class>.json), from https://query.wikidata.org/.
"""

import csv
import json
import math
import pickle
import re
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).parent
SOUTH = {"TN", "AP", "TS", "KA", "PY", "AN"}
SHIFT, MOST = 600, 12

# kind: (score, how many in one picture, size of the drawing to the usual one)
KINDS = {
    "fort": (9, 2, 1.45), "palace": (8, 2, 1.2), "clocktower": (8, 1, 0.75), "lighthouse": (8, 1, 0.75), "museum": (7.5, 2, 1), "tomb": (7, 2, 1),
    "station": (7, 2, 1.15), "zoo": (7, 1, 1), "gurdwara": (6, 2, 1), "dargah": (6, 1, 0.9), "port": (6, 1, 1.2), "temple": (5.4, 3, 1),
    "keralatemple": (5.4, 3, 1), "gopuram": (5.4, 3, 1), "jain": (5.4, 1, 1), "mosque": (5, 2, 1), "church": (5, 2, 0.95), "monument": (5, 2, 0.85), "gate": (5, 2, 0.8),
    "airport": (5, 1, 1.2), "dam": (5, 1, 1.2), "lake": (4.6, 2, 0.9), "stadium": (4.6, 1, 1.1), "park": (4.2, 2, 0.85), "market": (4.4, 2, 0.95),
    "civic": (3.6, 2, 1), "college": (3.4, 2, 1.05), "theatre": (3.2, 1, 0.95), "hospital": (2.6, 1, 1), "factory": (2.6, 1, 1.1),
    "school": (1.5, 2, 0.95), "bus": (1.8, 1, 0.95),
    "river": (4.5, 1, 0), "beach": (6, 1, 0), "hill": (4.5, 1, 0),
}
# By the words of a name, in this order.
WORDS = [
    ("clocktower", r"clock ?tower|ghanta ?ghar"), ("gurdwara", r"gur[ud]+dwara|gurdwara"), ("jain", r"\bjain\b.*(temple|mandir|derasar|basadi)|derasar|basadi|jinalaya"),
    ("dargah", r"dargah|dargha|mazar|\bshrine of"), ("mosque", r"masjid|mosque|musjid|idgah|eidgah"), ("church", r"church|cathedral|basilica"),
    ("theatre", r"smarak mandir|rang ?mandir|kala ?mandir|natya ?mandir"), ("temple", r"mandir|temple|kovil|\bkoil\b|devasthan|devalaya|kshetram|\bmath\b|\bmutt\b|shivalaya|devalayam|gudi$|ashram"),
    ("tomb", r"\btomb|maqbara|mausoleum|chh?atri"), ("museum", r"museum|sangrahalaya|planetarium|science cent"),
    ("fort", r"\bfort\b|\bqila\b|\bkila\b|\bkot\b$|\bdurg\b$"), ("palace", r"palace|\bmahal\b|haveli|rajbari|rajwada|\bwada\b|aranmanai"),
    ("lighthouse", r"light ?house"), ("gate", r"darwaz?ja|darwaza|\bgate$"), ("stadium", r"stadium|indoor stadium"), ("zoo", r"\bzoo\b|zoological"),
    ("market", r"\bmarket\b|bazaa?r\b|\bmandi$|\bmall$|shandy|rythu"), ("station", r"railway station|junction$"),
    ("school", r"high school|girls'? school|boys'? school"), ("college", r"college|university|institute of|vidyapith|vidyapeeth|polytechnic|\biit\b|\bnit\b"), ("hospital", r"hospital|medical cent"),
    ("theatre", r"theatre|theater|auditorium|kalakshetra|rangayana|natya"), ("civic", r"town hall|collectorate|collector|high court|district court|municipal|corporation|library|vidhana|zila parishad|zilla parishad"),
    ("park", r"\bpark\b|garden|udyan|\bvan\b$|\bbagh?\b$|maidan"), ("monument", r"memorial|statue|smarak|monument|stupa|column|pillar"),
]
CLASSES = {
    ("building", "temple"): "temple", ("building", "mosque"): "mosque", ("building", "church"): "church", ("building", "cathedral"): "church", ("building", "train_station"): "station",
    ("building", "college"): "college", ("building", "university"): "college", ("building", "hospital"): "hospital", ("building", "library"): "civic", ("building", "stadium"): "stadium",
    ("building", "government"): "civic", ("land_use", "stadium"): "stadium", ("land_use", "hospital"): "hospital", ("land_use", "college"): "college", ("land_use", "university"): "college",
    ("land_use", "park"): "park", ("land_use", "garden"): "park", ("land_use", "zoo"): "zoo", ("infrastructure", "railway_station"): "station", ("infrastructure", "airport"): "airport",
    ("water", "lake"): "lake", ("water", "reservoir"): "lake", ("water", "pond"): "lake", ("water", "water"): "lake", ("water", "river"): "river", ("land", "beach"): "beach", ("land", "peak"): "hill",
    ("land_use", "religious"): "?", ("building", None): "?", ("building", "public"): "?", ("building", "commercial"): "?", ("building", "retail"): "?", ("building", "civic"): "?",
    ("land_use", "retail"): "?", ("land_use", "school"): "school", ("building", "school"): "school", ("infrastructure", "bus_station"): "bus", ("land_use", "recreation_ground"): "?", ("infrastructure", "artwork"): "?",
}
WIKIDATA = {"station": "station", "museum": "museum", "university": "college", "college": "college", "stadium": "stadium", "park": "park", "lake": "lake", "hospital": "hospital", "market": "market",
            "theatre": "theatre", "zoo": "zoo", "beach": "beach", "library": "civic", "airport": "airport", "memorial": "monument", "monument": "monument", "dam": "dam", "port": "port",
            "courthouse": "civic", "government": "civic", "garden": "park", "mall": "market", "palace": "palace", "cityhall": "civic", "planetarium": "museum", "lighthouse": "lighthouse",
            "clocktower": "clocktower", "gate": "gate", "tomb": "tomb", "institute": "college"}
HERITAGE = {"fort": "fort", "palace": "palace", "temple": "temple", "mosque": "mosque", "church": "church", "gurdwara": "gurdwara", "dargah": "dargah", "jain": "jain", "tomb": "tomb",
            "buddhist": "monument", "monument": "monument", "synagogue": "monument"}
NOT = re.compile(r"apartment|residen|hostel|quarter|\bblock\b|\boffice\b|\bbank\b|petrol|\bclinic\b|hotel|lodge|restaurant|\bshop|store|\bflat|enclave|colony|nagar$|tower [a-z\d]|\bgate (no|\d)|\d{2,}|canteen|parking|toilet|"
                 r"dept|department|laborator|\blab\b|building$|\bwing\b|ward\b|hall \d|society|\bphase\b|\bsector\b|water tank|substation|police|\bcamp\b|\broom\b|bungalow|\bfarm\b|store|marriage|kalyana|mandapam$|function|convention|"
                 r"inscri|mound|\bsite\b|sati |image|ruin|remains|suburban|metro\b|cabin|yard\b|proposed|construction|abandon|closed|coaching|academy|tuition|play ?school|public school|junior college|pvt|ltd|limited|showroom|diagnostic|banquet|\blawns?\b|live here|chowk$|\broad\b|street|complex$|fellowship|assembl|prayer|pentecost|ministr|gospel|bible|believers|computer|hall$(?<!town hall)|cafe|dental|\bgym\b|marble|\bnear\b|opposite|\bopp\b|\bmy\b|\bour\b|\btrust\b|samiti|committee|sangh\b|playground|\bplot\b|orthop|\beye\b|heart|nursing", re.I)
BARE = re.compile(r"^(the )?(old |new |public |city |children'?s |childrens |govt\.? |government |village |local |big |small |main |jame |jama |juma |jumma |shiv |shivs |shiv'?s |shiva |hanuman |durga |ram |kali |ganesh |vishnu |krishna |sai |vegetable |fish |community |district )*"
                  r"(temple|mandir|mosque|masjid|church|park|garden|market|college|hospital|stadium|ground|playground|pond|lake|tank|talab|museum|library|theatre|station|railway station|fort|palace|river|gurudwara|gurdwara|dargah|school|hall|auditorium)$", re.I)
NEVER = re.compile(r"metro station|monorail|metro$|\brailway$|mountain railway|railways of|\bdivision\b|\bzone\b|consulate|high commission", re.I)
# Read through by hand: halls, shops and houses that are called palace or fort, places that the source puts in the wrong town, and names cut in half.
WRONG = re.compile(r"^(toll gate|mayannur|ballari bypass|burud kot|puda|karnataka state fin|kala mandir girls|auditorium sja|fort arcade|samrat palace|bhebla|kaveri gate|pillars gate|municipal ground|municipality ground|municipal buildings|prakash cinema|succes|tomb \d|volga palace|white palace|sky palace|venuviharam|chandra green|haveli apt|sangam palace|ganpat palace|dollar rp|study palace|murshidabad hazar|singhi palace|white gold|dr\.? guru palace|"
                   r"lunky|manickam mahal|a\. ?v\. ?m|neer ?mahal|heera palace|noor mahal cross|golden palace|madina palace|sangeet palace|tondon|surya palace|shri bharat mahal|jalsa|green palace|shake palace|kundu palace|"
                   r"jai krishna hari|raj laxmi|lal palace|ratna mahal|royal|azhagammai|sona palace|picture palace|kekini|yuvraj palace|suresh mahal|nimantran|rajvi palace|veer palace|gitanjali|rawat garden|vijay palace|"
                   r"saratha mahal|palace arcade|r\.?d\.? palace|hadoti palace|deewan sahab|haji palace|ramshej|panhala|fort of pavagad|agori fort|gandi kota|bhareh|malhar fort|agunda|khandar fort|"
                   r"vikatgad|vaibhav fort|fort uchagaon|fort gate|fort main|small fort|fort park|eight-point|mobile museum|saree museum|shobha saree|nirmala blouse|jamshedpur coin|"
                   r"rajshivalaya cinema|supervisors training|nit 5 park|autonomous|adsr|qcab|shree siddharoodha swamiji$|hubli east cab|ngcollege|s\.k\. ground|matruchhaya|national nursery|gmdc$|loco tank|railway$|tripolia gate \w|"
                   r"salem market|dinhata|kendriya vihar|nowbagh|nursery$|sewage|summer storage|cooling pond|garkhe|satsang nagar|jurisdiction|club hill|open space|basket ball|local playg|coronation club|girnar wls|life insurance|"
                   r"south bengal state|techsaga|pakiza|additional|directorate|sbi |kathanilayam|collegiate|adalatvada|amaravathy river bed|sculptures|gohilwad|sonar bhata|royal\.dam|tarkin|old sachdeva|quality|the arena|"
                   r"the opulent|central market$|tree garden|3c park|billiards|bada thakur|ravan ji|pletform|madhuvan|railway station-|movie theater|.*\bmain gate$|.*\bcrossing$|.*\bground\b.*college|.*college ground|.*\bjunior$|"
                   r".*(ferry|studio|theaters?|theatere)$|poovakk|mallya|kachujan$|astabal|park by|church (park|ground)|mosque ground|school ground|p smarakaram|jewel|kala kendra|narendrapally|d\.a\.v|unit$)", re.I)
TIED = {"godhra": "baroda museum"}  # a museum of another town
KEEP = re.compile(r"^(jama|jame|juma) (masjid|mosque)$|^(district|government|city) (museum|hospital|library)$|^(old |city |the )?(fort|palace)$", re.I)
SMALL = {"of", "and", "the", "in", "at", "for", "de"}


def tidy(name):
    name = re.sub(r"\s*\([^)]*\)", "", re.sub(r"\s+", " ", name)).strip(" ,.-")
    name = re.sub(r"(,| - | alias |[|/]).*$", "", name).strip()
    if name.isupper() or name.islower():
        name = " ".join(w.lower() if w.lower() in SMALL else w.capitalize() for w in name.split())
    return re.sub(r"\bRailway station\b", "Railway Station", re.sub(r"\bjunction railway station\b", "Junction Railway Station", name, flags=re.I), flags=re.I)


def kind_of(name, default):
    for kind, words in WORDS:
        if re.search(words, name, re.I):
            # a college of temple architecture is a college: what the source says it is goes before a word in the middle of the name
            if default == "college" and kind == "school":
                return kind
            return default if default in ("college", "hospital", "station", "stadium", "museum", "lake", "river", "hill", "beach", "airport", "school", "bus") else kind
    return None if default == "?" else default


def words(name):
    return {w for w in re.findall(r"[a-z]{3,}", name.lower()) if w not in ("the", "and", "sri", "shri", "shree", "temple", "mandir", "park", "college", "railway", "station", "hospital", "lake", "government", "masjid", "church", "museum")}


def osm(folder, city, fr):
    import shapely
    from shapely import wkb

    out = []
    for t in ("land_use", "infrastructure", "building", "water", "land"):
        for f in sorted(folder.glob(f"{city['slug']}.{t}.*.pkl")):
            for r in pickle.loads(f.read_bytes()):
                n = r.get("names") or {}
                if not n.get("primary"):
                    continue
                base = CLASSES.get((t, r.get("class")))
                if base is None:
                    continue
                common = dict(n.get("common") or {})
                en = common.get("en") or n["primary"]
                if not re.fullmatch(r"[\x20-\x7e‘’–é]+", en):
                    continue
                g = shapely.force_2d(wkb.loads(r["geometry"]))
                hi = common.get("hi") or (n["primary"] if re.search("[ऀ-ॿ]", n["primary"]) and city["state"] not in ("MH", "GA") else None)
                en = tidy(en)
                kind = kind_of(en, base)
                if not kind:
                    continue
                if g.geom_type in ("Polygon", "MultiPolygon") or "Line" in g.geom_type:
                    m = shapely.transform(g, lambda x, y: fr.xy(x, y), interleaved=False)
                    area = m.area
                    if kind in ("river", "lake", "beach"):  # the part in the picture, not the middle of a river 1000 km long
                        m = shapely.clip_by_rect(m if m.is_valid else m.buffer(0), city["w"] * 0.06, city["h"] * 0.08, city["w"] * 0.94, city["h"] * 0.94)
                        if m.is_empty:
                            continue
                        area = m.area
                    p = max(getattr(m, "geoms", [m]), key=lambda x: x.area or x.length)
                    p = p.representative_point() if p.area else p.interpolate(0.5, normalized=True)
                    lon, lat = fr.lonlat(p.x, p.y)
                else:
                    area, lon, lat = 0, g.x, g.y
                if kind == "lake" and area < 15000 or kind == "park" and 0 < area < 4000 or kind == "river" and "drain" in en.lower():
                    continue
                out.append(dict(en=en, hi=hi, kind=kind, lon=lon, lat=lat, area=area, links=0, src="osm"))
    return out


# The places of Meta, Microsoft and others in the same extract fill the smaller towns: only public ones, and only where the name says it, too.
PUBLIC = {
    "temple": "hindu_place_of_worship religious_organization place_of_worship historic_site", "jain": "hindu_place_of_worship religious_organization place_of_worship", "gurdwara": "religious_organization place_of_worship hindu_place_of_worship",
    "mosque": "muslim_place_of_worship religious_organization place_of_worship", "dargah": "muslim_place_of_worship religious_organization place_of_worship historic_site", "church": "christian_place_of_worship religious_organization place_of_worship",
    "station": "train_station", "stadium": "stadium_arena sport_or_fitness_facility", "park": "park", "museum": "museum", "zoo": "zoo", "fort": "fort historic_site monument castle", "palace": "historic_site monument castle",
    "tomb": "historic_site monument", "clocktower": "historic_site monument", "monument": "monument historic_site", "gate": "monument historic_site", "lighthouse": "lighthouse", "college": "college_university", "hospital": "hospital",
    "civic": "library courthouse government_office", "lake": "lake", "market": "farmers_market market",
}
OWN = {"park": r"\b(gandhi|nehru|ambedkar|municipal|city|central|children|shivaji|tagore|subhash|bose|indira|patel|company|rose|deer|shastri|azad|tilak)\b.*\bpark$|udyan$",
       "college": r"^(govt|government|district|state|central|indira gandhi|national)\b.*(college|university|institute)", "hospital": r"^(govt|government|district|civil|sadar|general)\b.*hospital|medical college",
       "palace": r"darbhanga|kangla|rampuria|sher singh|raja sahib|surana|jogi mahal|sarad", "civic": r"district (and sessions )?court|central library|district library|collectorate|town hall"}


def business(folder, city):
    from shapely import wkb

    out = []
    for f in sorted(folder.glob(f"{city['slug']}.place.*.pkl")):
        for r in pickle.loads(f.read_bytes()):
            name = tidy((r["names"] or {}).get("primary") or "")
            if (r["confidence"] or 0) < 0.45 or not re.fullmatch(r"[A-Za-z .'’&-]{6,40}", name) or r.get("operating_status") == "permanently_closed":
                continue
            kind = "lake" if r["basic_category"] == "lake" and re.search(r"lake|talab|talao|sarovar|cheruvu|kund|sagar", name, re.I) else "station" if r["basic_category"] == "train_station" and re.search(r"railway station$|junction$", name, re.I) else kind_of(name, "?")
            if not kind or r["basic_category"] not in PUBLIC.get(kind, "").split() or kind in OWN and not re.search(OWN[kind], name, re.I):
                continue
            g = wkb.loads(r["geometry"])
            out.append(dict(en=name, hi=None, kind=kind, lon=g.x, lat=g.y, area=0, links=0, src="more"))
    return out


def lists(folder):
    out = []
    for f in sorted(folder.glob("wd_*.json")):
        kind = WIKIDATA.get(f.stem[3:])
        if not kind:
            continue
        for r in json.loads(f.read_text(encoding="utf-8")):
            m = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", r["c"])
            if not m or not r.get("en"):
                continue
            rough = any(len(v.partition(".")[2].rstrip("0")) < 3 for v in m.groups())
            en = tidy(r["en"])
            out.append(dict(en=en, hi=r.get("hi"), kind=kind_of(en, kind) or kind, lon=float(m[1]), lat=float(m[2]), area=0, links=int(r["n"]), rough=rough, wiki=r.get("wiki"),
                            item=r["i"].rsplit("/", 1)[1], year=int(r["year"][:4]) if r.get("year") and re.match(r"\d{4}-", r["year"]) else None, src="wd"))
    with (HERE.parent / "heritage" / "sites.csv").open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            if r["kind"] in HERITAGE and len(r["name"]) < 70 and not re.search(r'"|\bin\b', r["name"]):
                en, q = tidy(r["name"]), r["id"] if re.fullmatch(r"Q\d+", r["id"]) else None
                out.append(dict(en=en, hi=None, kind=kind_of(en, HERITAGE[r["kind"]]) if r["kind"] == "monument" else HERITAGE[r["kind"]], lon=float(r["lon"]), lat=float(r["lat"]), area=0,
                                links=int(r["sitelinks"] or 0), item=q, src="ours", asi=bool(r["asi"]), listed=bool(int(r["listed"] or 0))))
    same = Counter((p["lon"], p["lat"]) for p in out if p["src"] == "wd")  # many things on one spot: the spot is only the middle of the town
    seen = {}
    for p in out:
        if same[(p["lon"], p["lat"])] > 2:
            p["rough"] = True
        k = p.get("item") or id(p)
        if k in seen:
            for f in ("hi", "wiki", "year"):
                seen[k][f] = seen[k].get(f) or p.get(f)
            seen[k]["links"] = max(seen[k]["links"], p["links"])
            continue
        seen[k] = p
    return list(seen.values())


def merge(places, fr):
    """One entry for a place that several sources have: the outline's position, the encyclopedia's names."""
    places = sorted(places, key=lambda p: (-p["links"], -p["area"], p["en"]))
    out = []
    for p in places:
        x, y = fr.xy(p["lon"], p["lat"])
        w = words(p["en"])
        for q in out:
            d, u = math.hypot(q["x"] - x, q["y"] - y), words(q["en"])
            alike = p["en"].lower() == q["en"].lower() or (w and u and len(w & u) / min(len(w), len(u)) >= 0.6)
            if d < 120 and q["kind"] == p["kind"] or d < 900 and alike and (q["kind"] == p["kind"] or d < 300) or d < (5000 if p["kind"] == "river" else 1600) and p["kind"] == q["kind"] and p["kind"] in ("river", "station") and alike:
                if p["src"] == "osm" and q["src"] != "osm" and not q.get("fixed"):
                    q.update(x=x, y=y, lon=p["lon"], lat=p["lat"], fixed=True, rough=False)
                for f in ("hi", "wiki", "year", "item"):
                    q[f] = q.get(f) or p.get(f)
                q["area"] = max(q["area"], p["area"])
                break
        else:
            out.append({**p, "x": x, "y": y})
    return [p for p in out if not p.get("rough")]


def score(p):
    s = KINDS[p["kind"]][0] + 1.5 * math.log2(1 + p["links"]) + (1.4 if p.get("wiki") else 0) + (1 if p.get("asi") else 0) + (2 if p.get("listed") else 0)
    s += max(-0.5, min(2, math.log10(max(p["area"], 1000) / 3000)))
    s -= 1.7 if p["src"] == "more" else 0
    return s - (0 if p["src"] != "osm" or p["area"] else 0.6) - (3 if p["kind"] in ("college", "hospital") and not p.get("wiki") and p["area"] < 3000 else 0)


def pick(places, c, dx=0, dy=0):
    """The best places that stand free of each other in the frame moved by dx, dy."""
    w, h, got, many = c["w"], c["h"], [], Counter()
    unit = w * 0.068
    for p in places:
        x, y, (_, most, size) = p["x"] - dx, p["y"] - dy, KINDS[p["kind"]]
        if (p["kind"] in ("school", "bus") or "statue" in p["en"].lower()) and len(got) >= 7:
            continue
        if p["src"] == "more" and (len(got) >= 9 or many[p["kind"]] >= (2 if p["kind"] in ("temple", "gopuram", "keralatemple") else 1)):
            continue
        s = unit * size * (1.2 if not got and size else 1)
        if not (w * 0.06 < x < w * 0.94 and h * 0.07 < y < h * 0.94) or many[p["kind"]] >= most:
            continue
        r = max(s, unit * 0.7)
        if any(abs(x - q["px"]) < (r + q["r"]) * 0.52 and abs(y - q["py"]) < (r + q["r"]) * 0.5 for q in got):
            continue
        many[p["kind"]] += 1
        got.append({**p, "px": x, "py": y, "r": r, "size": round(s / 10) * 10})
        if len(got) == MOST:
            break
    return got


def core(folder, c, fr):
    """The old town: where the small buildings stand closest, near the middle, as one outline (lon, lat)."""
    from shapely import wkb
    from shapely.geometry import box
    from shapely.ops import unary_union

    cell, n = 120, Counter()
    for f in folder.glob(f"{c['slug']}.building.*.pkl"):
        for r in pickle.loads(f.read_bytes()):
            b = wkb.loads(r["geometry"]).bounds
            x, y = fr.xy((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
            a = (b[2] - b[0]) * fr.kx * (b[3] - b[1]) * fr.ky
            if 0 < x < c["w"] and 0 < y < c["h"] and 20 < a < 420:
                n[(int(x // cell), int(y // cell))] += 1
    W, H = c["w"] // cell + 1, c["h"] // cell + 1
    soft = {(i, j): sum(n[(i + a, j + b)] for a in (-1, 0, 1) for b in (-1, 0, 1)) / 9 for i in range(W) for j in range(H)}
    near = {k: v * math.exp(-((k[0] / W - 0.5) ** 2 + (k[1] / H - 0.5) ** 2) * 5) for k, v in soft.items()}
    if not any(near.values()):
        return []
    first = max(near, key=near.get)
    blob, rim = {first}, [first]
    while rim and len(blob) < W * H * 0.2:  # grows to the thickest neighbour
        k = max(rim, key=near.get)
        rim.remove(k)
        for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            m = (k[0] + d[0], k[1] + d[1])
            if m in near and m not in blob and near[m] > near[first] * 0.42:
                blob.add(m)
                rim.append(m)
    g = unary_union([box(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell) for i, j in blob]).buffer(70).buffer(-50).simplify(45)
    g = max(getattr(g, "geoms", [g]), key=lambda p: p.area)
    return [[round(v, 4) for v in fr.lonlat(x, y)] for x, y in list(g.exterior.coords)[:-1]]


def one(job):
    from make_city_maps import Frame

    folder, c, known = job
    fr = Frame({**c, "up": 0})
    lon, lat = 1.2 * c["w"] / fr.kx, 1.2 * c["h"] / fr.ky
    places = osm(folder, c, fr) + business(folder, c) + [p for p in known if abs(p["lon"] - c["lon"]) < lon and abs(p["lat"] - c["lat"]) < lat]
    places = [p for p in places if 3 < len(p["en"]) < 46 and not NEVER.search(p["en"]) and not WRONG.match(p["en"]) and not p["en"].lower().startswith(TIED.get(c["slug"], "-")) and (not NOT.search(p["en"]) or p["links"] > 2) and (not BARE.match(p["en"]) or KEEP.match(p["en"]))]
    places = merge(places, fr)
    for p in places:
        if p["kind"] == "temple" and c["state"] in SOUTH:
            p["kind"] = "gopuram"
        elif p["kind"] == "temple" and c["state"] == "KL":
            p["kind"] = "keralatemple"
        p["score"] = score(p)
    places.sort(key=lambda p: (-p["score"], p["en"]))
    worth = lambda dx, dy: sum(p["score"] for p in pick(places, c, dx, dy)) - math.hypot(dx, dy) / 250
    dx, dy = max(((x, y) for x in range(-SHIFT, SHIFT + 1, 200) for y in range(-SHIFT, SHIFT + 1, 200)), key=lambda d: worth(*d))
    got = pick(places, c, dx, dy)
    lon, lat = fr.lonlat(c["w"] / 2 + dx, c["h"] / 2 + dy)
    frame = dict(lat=round(lat, 5), lon=round(lon, 5), up=0, w=c["w"], h=c["h"], house=round(c["w"] / 92))
    frame["core"] = core(folder, {**c, **frame}, Frame(frame))
    return c["slug"], frame, [{k: p.get(k) for k in ("en", "hi", "kind", "size", "wiki", "item", "year", "src", "links")} | {"lat": round(p["lat"], 5), "lon": round(p["lon"], 5), "score": round(p["score"], 1)} for p in got]


if __name__ == "__main__":
    folder, wd, *names = sys.argv[1:]
    cities = [c for c in json.loads((Path(wd) / "centres.json").read_text(encoding="utf-8")) if not names or c["slug"] in names]
    known = lists(Path(wd))
    print(len(cities), "cities,", len(known), "places of Wikidata and our own list")
    jobs = [(Path(folder), c, [p for p in known if abs(p["lon"] - c["lon"]) < 0.08 and abs(p["lat"] - c["lat"]) < 0.08]) for c in cities]
    with ProcessPoolExecutor() as ex:
        got = list(ex.map(one, jobs, chunksize=4))
    (Path(wd) / "chosen.json").write_text(json.dumps({s: {"frame": f, "places": p} for s, f, p in got}, ensure_ascii=False, indent=0), encoding="utf-8")
    n = [len(p) for _, _, p in got]
    print("places:", sum(n), Counter(n))
