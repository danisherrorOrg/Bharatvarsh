"""From Gondwana to the Himalaya: the plate model's files (pipeline/sources/plate_model.py), gondwana.json, and web/js/ext/gondwana (needs Node)."""

import copy
import json
import math
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from pipeline.build import gondwana as g
from pipeline.core.paths import WEB_DATA
from pipeline.sources import plate_model as m

SCRIPT = Path(__file__).parent / "js" / "gondwana_cases.mjs"
GPML = """<gpml:FeatureCollection xmlns:gpml="http://www.gplates.org/gplates" xmlns:gml="http://www.opengis.net/gml"><gml:featureMember><gpml:Coastline>
<gpml:reconstructionPlateId><gpml:ConstantValue><gpml:value>501</gpml:value></gpml:ConstantValue></gpml:reconstructionPlateId>
<gml:validTime><gml:TimePeriod><gml:begin><gml:TimeInstant><gml:timePosition>{born}</gml:timePosition></gml:TimeInstant></gml:begin>
<gml:end><gml:TimeInstant><gml:timePosition>0</gml:timePosition></gml:TimeInstant></gml:end></gml:TimePeriod></gml:validTime>
<gpml:g><gml:Polygon><gml:exterior><gml:LinearRing><gml:posList>10 70 10 80 20 80 10 70</gml:posList></gml:LinearRing></gml:exterior>
<gml:interior><gml:LinearRing><gml:posList>1 1 1 2 2 2 1 1</gml:posList></gml:LinearRing></gml:interior></gml:Polygon></gpml:g></gpml:Coastline></gml:featureMember></gpml:FeatureCollection>"""


def moved(t, lon, lat):
    return g.place({"turns": [g.packed(t)]}, 0, lon, lat)


class Model(unittest.TestCase):
    def near(self, got, want):
        for a, b in zip(got, want):
            self.assertAlmostEqual(a, b, 1)

    def test_a_plate_moves_with_the_one_it_hangs_on(self):
        rot = m.Rotations("1 0.0 90 0 0 0 ! one\n1 10.0 90 0 20 0\n2 0.0 90 0 0 1\n2 10.0 90 0 30 1 ! two\n999 10.0 90 0 90 1")
        self.near(moved(rot.at(1, 5), 0, 10), (10, 10))  # half the way
        self.near(moved(rot.at(2, 10), 0, 10), (50, 10))  # its own turn and that of plate 1
        self.assertIsNone(rot.at(2, 11))
        self.assertIsNone(rot.at(3, 5))

    def test_the_turns_are_taken_in_the_right_order(self):
        first, then = m.turn(0, 0, 90), m.turn(90, 0, 90)  # about the x axis, then about the pole
        self.near(moved(m.after(then, first), 40, 20), moved(then, *moved(first, 40, 20)))

    def test_where_two_poles_meet_the_younger_counts(self):
        rot = m.Rotations("1 0 90 0 0 0\n1 10 90 0 10 0\n1 10 90 0 40 0\n1 20 90 0 60 0")
        self.near(moved(rot.at(1, 10), 0, 0), (10, 0))
        self.near(moved(rot.at(1, 15), 0, 0), (50, 0))

    def test_coastlines(self):
        self.assertEqual(m.coastlines(GPML.format(born=250).encode()), [{"plate": 501, "from": 250.0, "rings": [[[70, 10], [80, 10], [80, 20], [70, 10]]]}])
        self.assertIsNone(m.coastlines(GPML.format(born=3300).encode())[0]["from"])

    def test_plates_that_stay_together_are_one(self):
        t = m.turn
        self.assertEqual(g.groups({101: [t(90, 0, 10)], 501: [t(90, 0, 10.2)], 7: [t(90, 0, 15)], 8: [None]}), {501: 501, 101: 501, 7: 7, 8: 8})


class File(unittest.TestCase):
    def checked(self, doc):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "gondwana.json").write_text(json.dumps(doc), encoding="utf-8")
            return g.check(Path(tmp))

    def test_check(self):
        doc = json.loads((WEB_DATA / "gondwana.json").read_text(encoding="utf-8"))
        self.assertEqual([level for level, _ in self.checked(doc)], ["PASS"])
        bad = copy.deepcopy(doc)
        bad["india"] = [[v - 30 if i % 2 else v for i, v in enumerate(r)] for r in bad["india"]]  # three degrees too far south
        next(p for p in bad["plates"] if p["id"] == 501)["turns"].reverse()
        said = " ".join(text for level, text in self.checked(bad) if level == "FAIL")
        self.assertIn("outside India's outline", said)
        self.assertIn("not at their place today", said)


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class GlobeJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_the_story_is_what_the_model_shows(self):
        g_ = self.got
        self.assertLess(g_["india"]["300"][1], -55)
        for a, b in zip(g_["india"]["0"], (78, 22)):
            self.assertAlmostEqual(a, b, 6)
        self.assertEqual(g_["speed"], [round(g_["fast"]), round(g_["now"])])
        far = g_["apart"]  # km from the middle of India 150, 80, 50 and 0 million years ago
        self.assertLess(far["madagascar"][0], far["madagascar"][1])
        self.assertLess(far["antarctica"][0] + 1500, far["antarctica"][1])
        self.assertGreater(far["asia"][1], far["asia"][2] + 2500)

    def test_the_steps(self):
        g_ = self.got
        self.assertEqual(g_["steps"], sorted(g_["steps"], reverse=True))
        self.assertEqual((g_["steps"][0], g_["steps"][-1]), (300, 0))
        self.assertTrue(g_["whole"])
        self.assertEqual(g_["told"], [0, 0, 5, 5, 6, 7, 8])
        self.assertEqual(g_["ages"], [66, 0, None, None, None, None])
        self.assertEqual(g_["says"], ["30 crore years ago (300 million)", "6.6 करोड़ साल पहले", "Today", "Middle of India: 24° south", "Middle of India: on the equator", "भारत का मध्य: 22° उत्तर"])
        self.assertTrue(all(a and b for _, a, b in g_["names"]))

    def test_the_eye(self):
        for a, b in zip(self.got["facing"], (0, 0, 1)):
            self.assertAlmostEqual(a, b, 9)
        for a, b in zip(self.got["joined"], self.got["apartEye"]):
            self.assertAlmostEqual(a, b, 9)
        self.assertTrue(math.isclose(self.got["back"][0], -120) and math.isclose(self.got["back"][1], -40))


if __name__ == "__main__":
    unittest.main()
