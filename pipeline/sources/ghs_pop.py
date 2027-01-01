"""GHS-POP 2025: where people live, in cells of 30 arc-seconds (about 900 m), read in pure Python.

The European Commission's Joint Research Centre shares out the people of each census unit over its built-up land as satellites see it. The file
covers the world in one BigTIFF (EPSG:4326, 64-bit floats, DEFLATE, internal tiles of 512 x 512, in rows from north to south). Its first bytes
hold the place of every tile; then one range request per row of tiles brings the eight tiles over India, 30 MB in all instead of 400.
"""

from __future__ import annotations

import base64
import struct
import zlib
from array import array

from ..core.source import Source, SourceInfo

URL = ("https://jrc-ghsl.s3.eu-central-1.amazonaws.com/ghs-pop/r2023a/4326/30asec/2025/"
       "GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.tif")
HEAD_BYTES = 65536
WEST, SOUTH, EAST, NORTH = 68.0, 6.5, 97.6, 37.2  # India with its islands
SCALE = 100  # people are stored in hundredths


def read_directory(buf: bytes) -> dict[int, tuple]:
    """{tag: values} of the first image of a little-endian BigTIFF."""
    if struct.unpack("<2sHHH", buf[:8]) == (b"II", 43, 8, 0):
        at, entry, count_fmt, inline = struct.unpack("<Q", buf[8:16])[0], 20, "<Q", 8
    elif buf[:4] == b"II*\0":
        at, entry, count_fmt, inline = struct.unpack("<I", buf[4:8])[0], 12, "<H", 4
    else:
        raise ValueError("not a little-endian TIFF")
    size = struct.calcsize(count_fmt)
    n, tags = struct.unpack(count_fmt, buf[at:at + size])[0], {}
    for k in range(n):
        e = buf[at + size + k * entry:at + size + (k + 1) * entry]
        tag, typ = struct.unpack("<HH", e[:4])
        fmt = {3: "H", 4: "I", 12: "d", 16: "Q"}.get(typ)
        if fmt is None:
            continue  # texts
        count = struct.unpack("<Q" if inline == 8 else "<I", e[4:-inline])[0]
        need, data = struct.calcsize(fmt) * count, e[-inline:]
        if need > inline:
            start = struct.unpack("<Q" if inline == 8 else "<I", data)[0]
            data = buf[start:start + need]
            if len(data) < need:
                raise ValueError(f"TIFF tag {tag} lies beyond the downloaded header")
        tags[tag] = struct.unpack(f"<{count}{fmt}", data[:need])
    return tags


class Layout:
    """Which tiles of the image lie over India, and where they are in the file."""

    def __init__(self, tags: dict[int, tuple]):
        if (tags[258][0], tags[259][0], tags.get(317, (1,))[0], tags[339][0]) != (64, 8, 1, 3):
            raise ValueError("expected 64-bit floats, DEFLATE, no predictor")
        self.width, self.tile = tags[256][0], tags[322][0]
        self.step, self.west, self.north = tags[33550][0], tags[33922][3], tags[33922][4]
        self.offsets, self.counts, self.across = tags[324], tags[325], -(-self.width // self.tile)
        self.col0, self.col1 = (int((lon - self.west) / self.step) for lon in (WEST, EAST))
        self.row0, self.row1 = (int((self.north - lat) / self.step) for lat in (NORTH, SOUTH))

    def tile_rows(self):
        """[(row of tiles, [index of each tile over India]), …]"""
        cols = range(self.col0 // self.tile, self.col1 // self.tile + 1)
        return [(r, [r * self.across + c for c in cols]) for r in range(self.row0 // self.tile, self.row1 // self.tile + 1)]

    def span(self, tiles: list[int]) -> tuple[int, int]:
        """First and last byte of these neighbouring tiles."""
        return min(self.offsets[t] for t in tiles), max(self.offsets[t] + self.counts[t] for t in tiles) - 1


class GhsPop(Source):
    info = SourceInfo(
        id="ghs_pop",
        title="GHS-POP R2023A: population grid for 2025",
        publisher="European Commission, Joint Research Centre (JRC)",
        homepage="https://registry.opendata.aws/ghs-pop/",
        license="CC BY 4.0. Schiavina, M., Freire, S., Carioli, A., MacManus, K. (2023): GHS-POP R2023A, European Commission, Joint Research "
        "Centre, doi:10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE",
        description="A modelled estimate of the people in each cell of about 900 m in 2025. It carries the last census (2011 in India) forward "
        "with the United Nations' projections and shares the people of each census unit out over the built-up land seen by satellites. Not a count: "
        "its makers call 2025 a short-term projection.",
        used_for=["Population 2025 lens", "People 2025 of the districts"],
    )

    def fetch(self, force=False):
        self.download(URL, "head.bin", force=force, headers={"Range": f"bytes=0-{HEAD_BYTES - 1}"}, expect_binary=True)
        layout = Layout(read_directory((self.raw_dir / "head.bin").read_bytes()))
        for r, tiles in layout.tile_rows():
            first, last = layout.span(tiles)
            self.download(URL, f"tiles_{r}.bin", force=force, headers={"Range": f"bytes={first}-{last}"}, expect_binary=True)

    def process(self):
        lay = Layout(read_directory((self.raw_dir / "head.bin").read_bytes()))
        cols, t, used, total = lay.col1 - lay.col0 + 1, lay.tile, ["head.bin"], 0.0
        rows = [array("d", bytes(8 * cols)) for _ in range(lay.row1 - lay.row0 + 1)]
        for r, tiles in lay.tile_rows():
            buf, first = (self.raw_dir / f"tiles_{r}.bin").read_bytes(), lay.span(tiles)[0]
            used.append(f"tiles_{r}.bin")
            for k in tiles:
                at = lay.offsets[k] - first
                px = array("d", zlib.decompress(buf[at:at + lay.counts[k]]))
                if len(px) != t * t:
                    raise ValueError(f"tile {k} has the wrong size")
                left = (k % lay.across) * t
                a, b = max(left, lay.col0), min(left + t, lay.col1 + 1)
                for y in range(max(r * t, lay.row0), min((r + 1) * t, lay.row1 + 1)):
                    line = (y - r * t) * t
                    rows[y - lay.row0][a - lay.col0:b - lay.col0] = px[line + a - left:line + b - left]
        out = []
        for row in rows:  # below zero is "no data": the sea
            people = array("I", (round(v * SCALE) if v > 0 else 0 for v in row))
            total += sum(people) / SCALE
            out.append(base64.b64encode(zlib.compress(people.tobytes(), 6)).decode())
        print(f"    {cols} x {len(out)} cells, {total / 1e6:.0f} million people in the window (with parts of the neighbours)")
        return {
            "vintage": "GHS-POP R2023A, epoch 2025 (a projection from the census of 2011)", "_files": used,
            # Cell (r, c) covers lon west + c·step … + (c+1)·step and lat north − r·step … − (r+1)·step. rows: base64 of zlib of
            # little-endian uint32, hundredths of a person.
            "west": lay.west + lay.col0 * lay.step, "north": lay.north - lay.row0 * lay.step, "step": lay.step, "cols": cols, "scale": SCALE, "rows": out,
        }
