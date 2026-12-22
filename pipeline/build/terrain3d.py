"""The 3D view of each named peak: terrain3d.json (the index) and terrain3d/<Wikidata id>.json (one grid per peak).

The grids are the terrain_tiles source's, unchanged: a square of side 2 * half_km around the summit, `grid` x `grid`
heights in whole metres, rows north to south and columns west to east. The browser fetches a peak's file when its
3D view opens (web/js/ext/mountains/view3d.js), so the map's first load does not grow. Files of peaks no longer in
the list are removed.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..core.paths import WEB_DATA
from ..core.store import atomic_write_text, load_interim, write_web

REQUIRES = ["terrain_tiles", "wikidata_mountains"]
PRODUCES = ["terrain3d.json"]
FOLDER = "terrain3d"


def build() -> None:
    tt = load_interim("terrain_tiles")
    grid, step, half = tt["grid"], tt["step_km"], tt["half_km"]
    ids = [p["id"] for p in load_interim("wikidata_mountains")["peaks"]]
    missing = [i for i in ids if i not in tt["peaks"]]
    if missing:
        raise ValueError(f"terrain_tiles has no grid for {len(missing)} peak(s), e.g. {missing[:3]}: run "
                         "`uv run python -m pipeline fetch terrain_tiles` and `process terrain_tiles`")
    folder = WEB_DATA / FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    keep = {f"{i}.json" for i in ids}
    for old in folder.glob("*.json"):
        if old.name not in keep:
            old.unlink()
    size = 0
    for i in ids:
        t = tt["peaks"][i]
        text = json.dumps({"version": 1, "id": i, "grid": grid, "step_km": step, "summit_m": t["summit_m"], "h": t["h"]},
                          separators=(",", ":"), allow_nan=False)
        atomic_write_text(folder / f"{i}.json", text)
        size += len(text)
    print(f"    → web/data/{FOLDER}/ ({len(ids)} files, {size / 1e6:.1f} MB)")
    write_web("terrain3d.json", {
        "version": 1,
        "vintage": tt.get("vintage", "Terrain Tiles"),
        "sources": ["terrain_tiles"],
        "rule": f"The ground within {half:g} km of each named peak, every {step:g} km, from the Terrain Tiles (in India "
                "mostly NASA's Shuttle Radar Topography Mission). A tile pixel averages ~250 m of ground, so the model's "
                "summit is usually a little below the surveyed height.",
        "grid": grid, "step_km": step, "half_km": half,
        "peaks": {i: tt["peaks"][i]["summit_m"] for i in ids},
    })


def check(web_dir: Path) -> list[tuple[str, str]]:
    web_dir = Path(web_dir)
    path, mpath = web_dir / "terrain3d.json", web_dir / "mountains.json"
    if not path.exists():
        return [("NOTE", "terrain3d.json missing; 3D peaks not checked")]
    d = json.loads(path.read_text())
    if d.get("version") != 1:
        return [("FAIL", "terrain3d.json: version is not the contract's")]
    out, n = [], d["grid"]
    peaks = json.loads(mpath.read_text())["peaks"] if mpath.exists() else []
    lost = [p["name"] for p in peaks if p["id"] not in d["peaks"]]
    if lost:
        out.append(("FAIL", f"terrain3d.json: {len(lost)} peak(s) of mountains.json have no 3D view, e.g. {lost[:3]}"))
    bad = []
    for i, summit in d["peaks"].items():
        f = web_dir / FOLDER / f"{i}.json"
        if not f.exists():
            bad.append(f"{i}: file missing")
            continue
        g = json.loads(f.read_text())
        h = g.get("h") or []
        if g.get("id") != i or g.get("grid") != n or len(h) != n * n or not all(isinstance(v, int) for v in h):
            bad.append(f"{i}: not {n}x{n} whole metres")
        elif not (-11000 <= min(h) and max(h) <= 9000) or g.get("summit_m") != summit:
            bad.append(f"{i}: heights out of -11000..9000 m or summit differs from the index")
    if bad:
        out.append(("FAIL", f"terrain3d/: {len(bad)} bad peak file(s): " + "; ".join(bad[:3])))
    if not out:
        out.append(("PASS", f"terrain3d.json: {len(d['peaks'])} peaks, {n}x{n} heights every {d['step_km']:g} km"))
    return out
