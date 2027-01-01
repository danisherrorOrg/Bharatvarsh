"""Where the continents were: the plate model of Merdith et al. (2021), published by the EarthByte Group.

Licence. https://www.earthbyte.org/gplates-2-5-software-and-data-sets/ (also https://www.earthbyte.org/?p=10100) lists this model among the data of
GPlates 2.5 and says: "Data by the EarthByte Group is licensed under a Creative Commons Attribution 3.0 Unported License."

The archive holds a rotation file and today's coastlines, cut into pieces by the plate they sit on. Two formats are read here:

* .rot: one line per pole, `plate age lat lon angle fixed-plate ! comment`: how the plate has to be turned, relative to another, to go from today
  back to that age. Between two ages the turn is interpolated.
* .gpmlz: gzipped XML; each feature has a plate id, the age at which it came to be, and rings of "lat lon lat lon …".

The model is the one in the palaeomagnetic reference frame, so its latitudes are those that old rocks recorded. Longitudes are less certain.
"""

from __future__ import annotations

import gzip
import math
import xml.etree.ElementTree as ET
import zipfile
from functools import lru_cache

from ..core.source import Source, SourceInfo

VERSION = "v1.2.4"
NAME = f"SM2-Merdith_et_al_1_Ga_reconstruction_{VERSION}"
URL = f"https://www.earthbyte.org/webdav/ftp/Data_Collections/Merdith_etal_2021_ESR/{NAME}.zip"
ROT, COAST = "1000_0_rotfile_Merdith_et_al.rot", "shapes_coastlines_Merdith_et_al_v2.gpmlz"
START, STEP = 300, 5  # million years ago: from the ice age of Gondwana to today
GPML, GML = "{http://www.gplates.org/gplates}", "{http://www.opengis.net/gml}"

Turn = tuple[float, float, float, float]  # a unit quaternion (w, x, y, z)


def turn(lat: float, lon: float, angle: float) -> Turn:
    """The turn by `angle` degrees about the axis through (lat, lon)."""
    a, b, h = math.radians(lat), math.radians(lon), math.radians(angle) / 2
    s = math.sin(h)
    return math.cos(h), s * math.cos(a) * math.cos(b), s * math.cos(a) * math.sin(b), s * math.sin(a)


def after(a: Turn, b: Turn) -> Turn:
    """b first, then a."""
    (w, x, y, z), (p, q, r, s) = a, b
    return w * p - x * q - y * r - z * s, w * q + x * p + y * s - z * r, w * r - x * s + y * p + z * q, w * s + x * r - y * q + z * p


def between(a: Turn, b: Turn, t: float) -> Turn:
    d = sum(i * j for i, j in zip(a, b))
    if d < 0:
        b, d = tuple(-i for i in b), -d
    o = math.acos(min(1.0, d))
    k, m = (1 - t, t) if o < 1e-6 else (math.sin((1 - t) * o) / math.sin(o), math.sin(t * o) / math.sin(o))
    return tuple(k * i + m * j for i, j in zip(a, b))


class Rotations:
    """The poles of a .rot file."""

    def __init__(self, text: str):
        self.rows: dict[int, list] = {}
        for line in text.splitlines():
            f = line.split("!")[0].split()
            if len(f) >= 6 and f[0] != "999":  # 999: a line that is switched off
                self.rows.setdefault(int(f[0]), []).append((float(f[1]), turn(*map(float, f[2:5])), int(f[5])))
        self.at = lru_cache(maxsize=None)(self._at)

    def _at(self, plate: int, age: float) -> Turn | None:
        """The turn from today to `age`; None where the model does not say."""
        if plate == 0:
            return 1.0, 0.0, 0.0, 0.0
        rows = self.rows.get(plate, [])
        for a, b in zip(rows, rows[1:]):
            if a[2] == b[2] and a[0] <= age <= b[0] and a[0] < b[0]:  # the younger of two that meet at one age
                fixed = self.at(a[2], age)
                return fixed and after(fixed, between(a[1], b[1], (age - a[0]) / (b[0] - a[0])))
        return None


def coastlines(xml: bytes) -> list[dict]:
    """[{plate, from: age it came to be, rings: [[[lon, lat], …]]}]; the holes in a piece are other pieces or lakes, and are left out."""
    out = []
    for f in ET.fromstring(xml).iter(f"{GML}featureMember"):
        plate = int(f.find(f".//{GPML}reconstructionPlateId//{GPML}value").text)
        begin = f.find(f".//{GML}validTime//{GML}begin//{GML}timePosition")
        born = math.inf if begin is None or "distantPast" in begin.text else float(begin.text)
        rings = []
        for ring in f.iterfind(f".//{GML}exterior//{GML}posList"):
            v = [round(float(x), 3) for x in ring.text.split()]
            rings.append([[x, y] for y, x in zip(v[::2], v[1::2])])
        if rings:
            out.append({"plate": plate, "from": None if born > START else born, "rings": rings})
    return out


class PlateModel(Source):
    info = SourceInfo(
        id="plate_model",
        title="Plate model of the last billion years (Merdith et al. 2021)",
        publisher="EarthByte Group, University of Sydney",
        homepage="https://www.earthbyte.org/?p=10100",
        license="CC BY 3.0",
        description="How each piece of the continents has moved, and today's coastlines cut into those pieces, for the globe \"From Gondwana to the "
        "Himalaya\". The last 300 million years are used, every 5 million years, simplified. Cite: Merdith, A. S. et al. (2021), Extending full-plate "
        "tectonic models into deep time: Linking the Neoproterozoic and the Phanerozoic, Earth-Science Reviews 214, 103477, "
        "https://doi.org/10.1016/j.earscirev.2020.103477. Old positions are estimates: latitudes come from the magnetism of old rocks, "
        "longitudes are less certain, and real coastlines had other shapes.",
        used_for=["From Gondwana to the Himalaya"],
    )

    def fetch(self, force=False):
        self.download(URL, f"{NAME}.zip", force=force, expect_binary=True)

    def process(self):
        with zipfile.ZipFile(self.raw_dir / f"{NAME}.zip") as z:
            rotations = Rotations(z.read(f"{NAME}/{ROT}").decode("utf-8", "replace"))
            pieces = coastlines(gzip.decompress(z.read(f"{NAME}/{COAST}")))
        ages = list(range(0, START + 1, STEP))
        turns = {p: [t and [round(v, 6) for v in t] for t in (rotations.at(p, a) for a in ages)] for p in sorted({c["plate"] for c in pieces})}
        return {"vintage": f"Merdith et al. 2021, {VERSION}", "_files": [f"{NAME}.zip"], "ages": ages, "turns": turns, "pieces": pieces}
