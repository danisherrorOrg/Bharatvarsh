"""Cities growing since 1975 → built_up.json and built/<city id>.png (docs/DATA_CONTRACTS.md). Shown by web/js/ext/built/.

The pictures are the built_up source's, unchanged: in which step of five years each spot of about 93 m in and around a city was first built over.
The figures are the ground under buildings within `km` of the city's place on the map, whatever town it belongs to, and that of each hex.
"""

from __future__ import annotations

import base64
import json
import math
import struct
import zlib
from pathlib import Path

from ..core.geo import MapProjection
from ..core.paths import WEB_DATA
from ..core.store import load_interim_payload, write_web

REQUIRES = ["built_up", "world.json", "cities.json"]
PRODUCES = ["built_up.json"]
FOLDER = "built"
KM_PER_DEGREE = 111.32


def steps_in(png: bytes) -> tuple[int, int, list[int]]:
    """(width, height, how many pixels of each step 0..15) of a picture as make_extract.py writes it: grey, 4 bits, rows unfiltered."""
    w, h, depth, kind = struct.unpack(">IIBB", png[16:26])
    size = struct.unpack(">I", png[33:37])[0]
    if png[:8] != b"\x89PNG\r\n\x1a\n" or (depth, kind) != (4, 0) or png[37:41] != b"IDAT":
        raise ValueError("not a grey picture of 4 bits")
    rows, line = zlib.decompress(png[41:41 + size]), (w + 1) // 2 + 1
    if len(rows) != line * h or any(rows[::line]):
        raise ValueError("its rows are not as they should be")
    count = [0] * 16
    for v in range(256):
        n = rows.count(v)
        count[v >> 4] += n
        count[v & 15] += n
    count[0] -= 2 * h + h * (w % 2)  # no pixels: the byte before each row, and the half byte that fills up an odd one
    return w, h, count


def build() -> None:
    read = lambda name: json.loads((WEB_DATA / name).read_text(encoding="utf-8"))  # noqa: E731
    world, cities = read("world.json"), read("cities.json")
    proj = MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin")))
    payload = load_interim_payload("built_up")
    data = payload["data"]
    missing = [c["name"] for c in cities if c["id"] not in data["cities"]]
    if missing:
        raise ValueError(f"built_up has no figures for {missing[:5]}: run data/manual/built_up/make_extract.py")
    at = {c["id"]: proj.inverse(c["x"], c["y"]) for c in cities}

    def near(c: dict) -> list:
        """The other cities in the picture, the largest first: [id, km to the east, km to the south]."""
        (lon, lat), km, out = at[c["id"]], data["cities"][c["id"]]["km"], []
        for o in sorted(cities, key=lambda o: -o["population"]):
            dx, dy = (at[o["id"]][0] - lon) * KM_PER_DEGREE * math.cos(math.radians(lat)), (lat - at[o["id"]][1]) * KM_PER_DEGREE
            if o is not c and max(abs(dx), abs(dy)) < 0.94 * km:
                out.append([o["id"], round(dx, 1), round(dy, 1)])
        return out

    folder = WEB_DATA / FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    keep = {f"{c['id']}.png" for c in cities}
    for old in folder.glob("*.png"):
        if old.name not in keep:
            old.unlink()
    size = 0
    for c in cities:
        picture = base64.b64decode(data["pictures"][c["id"]])
        (folder / f"{c['id']}.png").write_bytes(picture)
        size += len(picture)
    print(f"    → web/data/{FOLDER}/ ({len(cities)} files, {size / 1e6:.1f} MB)")
    hexes = {int(k): [round(v * 100) for v in row] for k, row in data["hexes"].items() if world["owner"][int(k)] >= 0}
    write_web("built_up.json", {
        "version": 1, "vintage": payload.get("vintage"), "sources": ["built_up"], "years": data["years"], "share": data["share"],
        "india_km2": [round(sum(r[i] for r in hexes.values()) / 100) for i in range(len(data["years"]))],
        "cities": {c["id"]: {**data["cities"][c["id"]], "near": near(c)} for c in cities},
        "hexes": hexes,
    })


def check(web_dir: Path) -> list[tuple[str, str]]:
    web_dir = Path(web_dir)
    path = web_dir / "built_up.json"
    if not path.exists():
        return [("NOTE", "built_up.json missing; 'Cities growing since 1975' cannot open")]
    d = json.loads(path.read_text(encoding="utf-8"))
    n, bad = len(d["years"]), []
    grows = lambda row: len(row) == n and row[0] >= 0 and row == sorted(row)  # noqa: E731
    bad += [f"hex {k}" for k, row in d["hexes"].items() if not grows(row)]
    if not grows(d["india_km2"]):
        bad.append("india_km2")
    for i, c in d["cities"].items():
        try:
            w, h, count = steps_in((web_dir / FOLDER / f"{i}.png").read_bytes())
        except (OSError, ValueError, struct.error, zlib.error) as err:
            bad.append(f"{i}: {err}")
            continue
        if not grows(c["built_km2"]) or not sum(count[1:]) or any(count[n + 1:]) or min(w, h) < 2 * c["km"] * 10 or any(o[0] not in d["cities"] for o in c["near"]):
            bad.append(i)
    for name, ids in (("cities.json", lambda doc: {c["id"] for c in doc} == set(d["cities"])),
                      ("world.json", lambda doc: all(doc["owner"][int(k)] >= 0 for k in d["hexes"]))):
        if (web_dir / name).exists() and not ids(json.loads((web_dir / name).read_text(encoding="utf-8"))):
            bad.append(f"not the places of {name}")
    return [("FAIL", f"built_up.json: {len(bad)} malformed ({bad[:5]})") if bad else
            ("PASS", f"built_up.json: {len(d['cities'])} cities and {len(d['hexes'])} hexes from {d['years'][0]} to {d['years'][-1]}")]
