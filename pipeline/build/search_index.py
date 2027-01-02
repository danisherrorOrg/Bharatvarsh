"""The search box's index of everything on the map that is not a state, a district or a city → search.json.

The map's layer files are large (waters.json alone is 5 MB) and every layer starts switched off, so the browser loads a
layer when it is switched on, not before. The search box still has to know their names: this file has them, with just
enough to fly there and to say what each thing is. The browser loads it when the search box is first used.

One row per thing: kind, id, name, state, size, x, y, district, w, h, also (docs/DATA_CONTRACTS.md, search.json). Rows of one kind
keep the order of their own file (most important first). No figure is made here: all of them are copied.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import write_web

REQUIRES = ["waters.json", "nature.json", "transport.json", "towns.json", "heritage.json", "mountains.json",
            "infrastructure.json", "wonders.json", "resources.json", "world.json"]
PRODUCES = ["search.json"]

COLUMNS = ["kind", "id", "name", "state", "size", "x", "y", "district", "w", "h", "also"]
SAME_KM = 5.0  # a wonder this close to a heritage site of the same name is that site
THROUGH = 0.08  # a river runs through a state that holds this share of the points of its line (or three hexes' worth of them)
STRAY = 0.1  # a river piece shorter than this share of the longest river of its name is a stray side channel
# Places whose district is well known and is not the district of the hex they lie on: (kind, name, state, district). `check`
# fails if one is wrong. "Raigarh" is how geoBoundaries spells Raigad.
KNOWN_DISTRICTS = [
    ("mosque", "Jama Masjid, Fatehpur Sikri", "UP", "Agra"), ("temple", "Lotus Temple", "DL", "South East"),
    ("fort", "Raigad Fort", "MH", "Raigarh"), ("small_port", "Hazira Port", "GJ", "Surat"), ("peak", "Anamudi", "KL", "Idukki"),
    ("tomb", "Taj Mahal", "UP", "Agra"), ("temple", "Ajanta Caves", "MH", "Chhatrapati Sambhajinagar"),
]
# Other names people know a place by: heritage site, town or port id → names (column `also`), from the places' own Wikipedia articles.
OTHER_NAMES = {
    "Q4513": "Bodh Gaya, Bodhgaya, Buddha Gaya, Mahabodhi Mahavihara, बोधगया, बोध गया, महाबोधि मंदिर",
    "Q180422": "Golden Temple, Swarna Mandir, Darbar Sahib", "Q26732": "Vijayanagara, Vijayanagar", "Q88667786": "Devagiri, Deogiri",
    1274406: "Sohra, Cherrapunjee",
    "Q22330289": "Shravanabelagola, Sravanabelagola, Shravanabelagola Bahubali, Gomateshwara, श्रवणबेलगोला, गोमटेश्वर",
    "Q916943": "Brihadisvara Temple, Brihadeeswara Temple, Brihadeshwara Temple, Peruvudaiyar Kovil, Big Temple, बृहदेश्वर मंदिर",
    "Q7918143": "Lepakshi, Lepakshi Temple, लेपाक्षी", "Q3536222": "Belur, Belur Temple, बेलूर",
    "JNPA": "JNPT, JNPA, Nhava Sheva, जेएनपीटी, न्हावा शेवा, जवाहरलाल नेहरू बंदरगाह", "w1328092584": "हजीरा, हजीरा बंदरगाह",
}
LAKE_KINDS = {"reservoir": "reservoir", "lake": "lake", "lagoon": "lagoon"}


def boxes(parts, unit):
    """The box [x0, y0, x1, y1] (km) of delta-coded lines (docs/DATA_CONTRACTS.md, waters.json)."""
    b = [math.inf, math.inf, -math.inf, -math.inf]
    for p in parts:
        x = y = 0
        for k in range(0, len(p) - 1, 2):
            x, y = x + p[k], y + p[k + 1]
            b = [min(b[0], x), min(b[1], y), max(b[2], x), max(b[3], y)]
    return [v * unit for v in b]


def states_through(parts, unit, world) -> str | None:
    """The states a river's line runs through, "MP MH GJ", by the hexes its points lie on: near a border it is rough."""
    g = world["grid"]
    grid, count, hexes = HexGrid(g["radius"], g["cols"], g["rows"]), {}, {}
    for p in parts:
        x = y = 0
        for k in range(0, len(p) - 1, 2):
            x, y = x + p[k], y + p[k + 1]
            cell = grid.cell_at(x * unit, y * unit)
            owner = world["owner"][cell] if 0 <= cell < len(world["owner"]) else -1
            if owner >= 0:
                count[owner] = count.get(owner, 0) + 1
                hexes.setdefault(owner, set()).add(cell)
    total = sum(count.values())
    own = [o for o in sorted(count, key=lambda o: -count[o]) if count[o] >= THROUGH * total or len(hexes[o]) >= 3]
    return " ".join(world["states"][o]["abbr"] for o in own) or None


def row(kind, id_, name, state, size, x, y, box=None, also=None, district=None):
    """A row, without its trailing nulls. With a box, x and y are its centre and w, h its size."""
    w = h = None
    if box:
        x, y, w, h = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2, box[2] - box[0], box[3] - box[1]
    out = [kind, id_, name, state, size, round(x, 1), round(y, 1), district,
           None if w is None else round(w, 1), None if h is None else round(h, 1), also or None]
    while out[-1] is None:
        out.pop()
    return out


def table(rows, columns):
    return [dict(zip(columns, r, strict=False)) for r in rows]


def rows_of(files: dict) -> list[list]:
    """Every row, from the web files by name (without .json)."""
    out = []
    waters, nature, transport = files["waters"], files["nature"], files["transport"]
    u, figures = waters["unit"], waters.get("lake_figures") or {}
    longest: dict[str, float] = {}
    for r in waters["rivers"]:
        if r["name"]:
            longest[r["name"]] = max(longest.get(r["name"], 0), r["length_km"] or 0)
    facts = waters.get("river_facts") or {}

    def states(name, parts):  # as published for the great rivers, else from the line
        return " ".join(facts[name]["states"]) if facts.get(name, {}).get("states") else states_through(parts, u, files["world"]) if "world" in files else None
    nth: dict[str, int] = {}
    whole: dict[str, list] = {}  # a river whose pieces are known to be one (`full_km`) is one row, at its longest piece
    for r in waters["rivers"]:
        if r["name"]:  # the id web/js/ext/waters/model.js gives it too: river:<name>, river:<name>:2 …
            nth[r["name"]] = n = nth.get(r["name"], 0) + 1
        if r.get("full_km"):
            whole.setdefault(r["name"], []).append((r, n))
        elif r["name"] and (r["length_km"] or 0) >= longest[r["name"]] * STRAY:
            out.append(row("river", f"river:{r['name']}" + (f":{n}" if n > 1 else ""), r["name"], None, r["length_km"], 0, 0, boxes(r["parts"], u), states(r["name"], r["parts"])))
    for name, pieces in whole.items():
        r, n = max(pieces, key=lambda p: p[0]["length_km"] or 0)
        out.append(row("river", f"river:{name}" + (f":{n}" if n > 1 else ""), name, None, r["full_km"], 0, 0,
                       boxes([p for q, _ in pieces for p in q["parts"]], u), states(name, [p for q, _ in pieces for p in q["parts"]])))
    arms = set()  # a lake drawn as several outlines that share one published figure (Vembanad) is one row, its largest
    for lk in table(waters["lakes"], waters["lake_columns"]):
        if lk["name"]:
            if str(lk["id"]) in figures:
                if (lk["name"], lk["state"]) in arms:
                    continue
                arms.add((lk["name"], lk["state"]))
            out.append(row(LAKE_KINDS.get(lk["kind"], "water"), lk["id"], lk["name"], lk["state"], (figures.get(str(lk["id"])) or lk)["area_km2"], 0, 0, boxes(lk["rings"], u), district=lk["district"]))
    for d in waters["dams"]:
        if d["name"]:
            out.append(row("dam", d["id"], d["name"], d["state"], d["height_m"], d["x"], d["y"], district=d["district"]))
    seen = set()
    for c in waters.get("canals") or []:
        if c["name"] not in seen:  # a name in pieces far apart: the longest
            seen.add(c["name"])
            out.append(row("canal", None, c["name"], None, c["length_km"], 0, 0, boxes(c["parts"], u)))
    for f in waters.get("falls") or []:
        out.append(row("waterfall", f["id"], f["name"], f["state"], f["height_m"], f["x"], f["y"], district=f["district"]))

    for p in files["mountains"]["peaks"]:
        out.append(row("peak", p["id"], p["name"], p["state"], p["elev_m"], p["x"], p["y"], district=p["district"]))
    for p in files["mountains"]["passes"]:
        out.append(row("pass", p["id"], p["name"], p["state"], p["elev_m"], p["x"], p["y"], district=p["district"]))
    named = set()
    for r in files["mountains"]["ranges"]:  # longest first: a range in two pieces is one row
        if r["name"] in named:
            continue
        named.add(r["name"])
        half = r["length_km"] / 2
        out.append(row(r["kind"], None, r["name"], None, r["length_km"], 0, 0,
                       [r["x"] - half, r["y"] - half, r["x"] + half, r["y"] + half]))

    u = nature["unit"]
    for a in table(nature["areas"], nature["area_columns"]):
        out.append(row(a["kind"], a["id"], a["name"], a["state"], a["area_km2"], 0, 0, boxes(a["rings"], u),
                       " ".join((nature.get("area_states") or {}).get(a["id"], ())) or None, district=a["district"]))
    for f in table(nature["forests"], nature["forest_columns"]):
        out.append(row("reserved_forest" if f["reserved"] else "forest", f["id"], f["name"], f["state"], f["area_km2"], 0, 0, boxes(f["rings"], u), district=f["district"]))
    for z in nature["zoos"]:
        out.append(row("city_park" if z["kind"] == "park" else z["kind"], z["id"], z["name"], z["state"], z["area_km2"], z["x"], z["y"], district=z["district"]))
    for r in nature.get("ramsar") or []:
        out.append(row("ramsar", r["id"], r["name"], r["state"], r["area_km2"], r["x"], r["y"], None, r["hi"], district=r["district"]))
    for a in nature["animals"]:
        xs, ys = [c[0] for c in a["cells"]], [c[1] for c in a["cells"]]
        out.append(row("animal", a["id"], a["name"], None, a["areas"], 0, 0, [min(xs), min(ys), max(xs), max(ys)], f"{a['sign']} {a['scientific']}"))

    for s in table(transport["stations"], transport["station_columns"]):
        out.append(row("station", s["id"], s["name"], s["state"], s["sitelinks"], s["x"], s["y"], None, s["code"], district=s["district"]))
    for m in transport["metros"]:
        box = boxes([p for ln in m["lines"] for p in ln["parts"]], transport["unit"])
        out.append(row("metro", None, m["name"], m["state"], m["length_km"], 0, 0, box))
    for h in transport["harbours"]:
        out.append(row({"port": "small_port", "fishing": "fishing_harbour"}.get(h["kind"], "harbour"), h["id"], h["name"], h["state"], None, h["x"], h["y"], None, OTHER_NAMES.get(h["id"]), district=h["district"]))
    for t in table(files["towns"]["towns"], files["towns"]["columns"]):
        out.append(row("town", t["id"], t["name"], t["state"], t["population"], t["x"], t["y"], None, OTHER_NAMES.get(t["id"]), district=t["district"]))

    sites = table(files["heritage"]["sites"], files["heritage"]["columns"])
    at = {}
    for s in sites:
        out.append(row(s["kind"], s["id"], s["name"], s["state"], s["sitelinks"], s["x"], s["y"], None, OTHER_NAMES.get(s["id"]), district=s["district"]))
        at.setdefault(s["name"].lower(), []).append((s["x"], s["y"]))
    for c in files["heritage"]["circuits"]:
        own = [s for s in sites if c["id"] in (s["circuits"] or [])]
        if own:
            xs, ys = [s["x"] for s in own], [s["y"] for s in own]
            out.append(row("circuit", c["id"], c["name"], None, len(own), 0, 0, [min(xs), min(ys), max(xs), max(ys)], c["faith"]))

    infra = files["infrastructure"]
    for p in infra["ports"]:
        out.append(row("major_port", p["id"], p["name"], p["state"], p["tons"], p["x"], p["y"], None, OTHER_NAMES.get(p["id"]), district=p["district"]))
    for a in infra["airports"]:
        out.append(row("airport", a["id"], a["name"], a["state"], a["passengers"], a["x"], a["y"], None, f"{a['id']} {a['city'] or ''} airport".replace("  ", " "), district=a["district"]))
    for x in files["wonders"]["wonders"]:
        near = at.get(x["name"].lower(), [])
        if any(math.hypot(x["x"] - a, x["y"] - b) <= SAME_KM for a, b in near):
            continue
        kind = "university" if x["kind"] == "university" else "wonder_park" if x["rule"] == "national_parks" else "world_heritage"
        out.append(row(kind, x["id"], x["name"], x["state"], None, x["x"], x["y"], None, x["short"] if x["short"] != x["name"] else None, district=x["district"]))
    for k, it in enumerate(files["resources"]["items"]):
        if it["name"]:
            out.append(row(f"r:{it['type']}", k, it["name"], it["state"], it["value"], it["x"], it["y"], district=it["district"]))
    return out


def build() -> None:
    files = {f.removesuffix(".json"): json.loads((WEB_DATA / f).read_text()) for f in REQUIRES}
    rows = rows_of(files)
    print(f"    {len(rows)} names")
    write_web("search.json", {"version": 1, "columns": COLUMNS, "rows": rows})


def check(web_dir: Path) -> list[tuple[str, str]]:
    path = Path(web_dir) / "search.json"
    if not path.exists():
        return [("NOTE", "search.json missing; the search index not checked")]
    d, w = json.loads(path.read_text()), json.loads((Path(web_dir) / "world.json").read_text())
    if d.get("version") != 1 or d.get("columns") != COLUMNS:
        return [("FAIL", "search.json: version or columns are not the contract's")]
    abbrs = {s["abbr"] for s in w["states"]} | {None}
    rows = d.get("rows") or []
    bad = [r[:3] for r in rows if not (7 <= len(r) <= len(COLUMNS) and isinstance(r[0], str) and r[2] and r[3] in abbrs
                                       and all(isinstance(v, (int, float)) for v in r[5:7]))]
    out = [("FAIL", f"search.json: {len(bad)} malformed rows ({bad[:3]})") if bad else ("PASS", f"search.json: {len(rows)} names well formed")]
    # `district` is in the state, and right for places we know.
    kd, col = COLUMNS.index("district"), {s["code"]: s["abbr"] for s in w["states"]}
    where = lambda r: w["counties"][r[kd]] if len(r) > kd and r[kd] is not None else None  # noqa: E731
    wrong = [r[2] for r in rows if (d_ := where(r)) and col.get(d_["state"]) != r[3]]
    for kind, name, state, district in KNOWN_DISTRICTS:
        hits = [where(r) for r in rows if (r[0], r[2], r[3]) == (kind, name, state)]
        if hits and not any(h and h["name"] == district for h in hits):
            wrong.append(f"{name} (not in {district})")
    out.append(("FAIL", f"search.json: {len(wrong)} places with a wrong district ({wrong[:5]})") if wrong
               else ("PASS", "search.json: every district is in its place's state, and the known places are in theirs"))
    # Every layer file here must be the one the index was made from.
    missing = [f for f in REQUIRES if not (Path(web_dir) / f).exists()]
    if missing:
        return [*out, ("NOTE", f"search.json: {', '.join(missing)} missing; the index was not compared with them")]
    files = {f.removesuffix(".json"): json.loads((Path(web_dir) / f).read_text()) for f in REQUIRES}
    same = json.loads(json.dumps(rows_of(files))) == rows
    out.append(("PASS", "search.json: the index matches the layer files") if same
               else ("FAIL", "search.json: out of date with the layer files; run `pipeline build search_index`"))
    return out
