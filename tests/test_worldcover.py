"""The WorldCover source's pure-Python COG overview reader, and the world builder's WorldCover cover rules."""

import struct
import unittest
import zlib
from collections import Counter

from pipeline.build import world
from pipeline.sources import worldcover


def tiff(images):
    """A little-endian classic TIFF holding `images` = [(size, tile, pixel rows)] as one DEFLATE tile each,
    laid out like a COG: directories first, then the tiles (smallest image last in the file)."""
    n_tags = 9
    ifd_len = 2 + 12 * n_tags + 4
    data_at = 8 + ifd_len * len(images)
    blobs, out_ifds = [], []
    for k, (size, tile, rows) in enumerate(images):
        raw = bytearray(tile * tile)
        for r, row in enumerate(rows):
            raw[r * tile:r * tile + len(row)] = bytes(row)
        blob = zlib.compress(bytes(raw))
        offset = data_at + sum(len(b) for b in blobs)
        blobs.append(blob)
        tags = [(256, 3, size), (257, 3, size), (258, 3, 8), (259, 3, 8), (262, 3, 3), (322, 3, tile), (323, 3, tile),
                (324, 4, offset), (325, 4, len(blob))]
        nxt = 8 + ifd_len * (k + 1) if k + 1 < len(images) else 0
        ifd = struct.pack("<H", n_tags) + b"".join(
            struct.pack("<HHI", t, typ, 1) + (struct.pack("<HH", v, 0) if typ == 3 else struct.pack("<I", v))
            for t, typ, v in tags) + struct.pack("<I", nxt)
        out_ifds.append(ifd)
    return b"II" + struct.pack("<HI", 42, 8) + b"".join(out_ifds) + b"".join(blobs)


class OverviewReaderTest(unittest.TestCase):
    def test_reads_the_smallest_image(self):
        big = (8, 16, [[10] * 8 for _ in range(8)])
        small = (3, 16, [[10, 20, 30], [40, 50, 60], [70, 80, 95]])
        size, px = worldcover.smallest_overview(tiff([big, small]))
        self.assertEqual(size, 3)
        self.assertEqual(list(px), [10, 20, 30, 40, 50, 60, 70, 80, 95])

    def test_rejects_a_truncated_header(self):
        buf = tiff([(3, 16, [[10, 20, 30]] * 3)])
        with self.assertRaises(ValueError):
            worldcover.smallest_overview(buf[:-5])

    def test_tile_names(self):
        self.assertEqual(worldcover.tile_name(27, 75), "N27E075")
        self.assertEqual(worldcover.tile_name(6, 93), "N06E093")


class CoverRuleTest(unittest.TestCase):
    def test_urban_threshold_wins(self):
        self.assertEqual(world.dominant_cover(Counter({40: 60, 50: 40}), 100), world.URBAN_ID)
        self.assertEqual(world.dominant_cover(Counter({40: 75, 50: 25}), 100), 7)  # cropland

    def test_forest_type_from_elevation(self):
        self.assertEqual(world.dominant_cover(Counter({10: 80, 40: 20}), 100, elev=600), world.BROADLEAF_ID)
        self.assertEqual(world.dominant_cover(Counter({10: 80, 40: 20}), 100, elev=2500), world.CONIFER_ID)

    def test_mangrove_moss_and_no_land(self):
        self.assertEqual(world.dominant_cover(Counter({95: 50, 40: 30}), 80), 12)
        self.assertEqual(world.dominant_cover(Counter({100: 30, 30: 30, 60: 50}), 110), 5)  # moss + grass beat bare
        self.assertEqual(world.dominant_cover(Counter({80: 100}), 0), 0)

    def test_cover_table_ids_match_the_contract(self):
        from pipeline import check

        self.assertEqual([c[1] for c in world.COVER], check.COVER_KEYS[1:])
        self.assertEqual([c[0] for c in world.COVER], list(range(1, len(check.COVER_KEYS))))


if __name__ == "__main__":
    unittest.main()
