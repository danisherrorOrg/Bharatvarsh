"""When the ground in and around each city was built over, and the built-up land of each hex, 1975 to 2020, from the extract in
data/manual/built_up/ (make_extract.py next to it read India's pieces of the 30 GB of originals once; its docstring has the licence)."""

from __future__ import annotations

import base64
import gzip
import json
import zipfile

from ..core.source import Source, SourceInfo
from ._manual import copy_manual

HOME = "https://registry.opendata.aws/ghs-built-s/"
FILES = {"cities.zip": HOME, "india.json.gz": HOME}


class BuiltUp(Source):
    info = SourceInfo(
        id="built_up",
        title="GHS-BUILT-S R2023A, built-up surface 1975-2020 (Global Human Settlement Layer)",
        publisher="European Commission, Joint Research Centre",
        homepage=HOME,
        license="CC BY 4.0",
        description="The ground that stands under buildings, every five years, seen by satellites: Landsat around 1975, 1990, 2000 and 2014, and Sentinel-2 "
        "in 2018. The years between, and 2020, were worked out from these by the publisher. In this data ground that is built over stays so. "
        "The projections for 2025 and 2030 are left out.",
        used_for=["Cities growing since 1975"],
    )

    def fetch(self, force=False):
        copy_manual(self, "built_up", FILES, force, transcribed_from="extract (make_extract.py)")

    def process(self):
        d = json.loads(gzip.decompress((self.raw_dir / "india.json.gz").read_bytes()))
        with zipfile.ZipFile(self.raw_dir / "cities.zip") as z:
            pictures = {n.removesuffix(".png"): base64.b64encode(z.read(n)).decode() for n in z.namelist()}
        if set(pictures) != set(d["cities"]):
            raise ValueError("built_up: the cities with a picture are not those with figures")
        print(f"    {len(pictures)} cities, {len(d['hexes'])} hexes")
        return {"vintage": "R2023A, 1975 to 2020", "_files": list(FILES), **d, "pictures": pictures}
