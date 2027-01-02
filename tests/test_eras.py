"""India through the ages: eras.json and its builder (pipeline/build/eras.py)."""

import json
import unittest

from pipeline.build import eras
from pipeline.core.geo import MapProjection
from pipeline.core.paths import WEB_DATA


class Shapes(unittest.TestCase):
    def test_years(self):
        drawn = json.loads(eras.DRAWN.read_text(encoding="utf-8"))
        self.assertEqual([eras.era_of(w, drawn) for w in ("1631", "1650s", "c13", "c1", "c8", "c18", "1206", "1205")],
                         ["akbar", "akbar", "delhi", "kushans", None, None, "delhi", "cholas"])  # a century that could be either: none

    def test_famous_sites_stand_under_their_rulers(self):
        by = {e["id"]: [s[2] for s in e["sites"]] for e in json.loads((WEB_DATA / "eras.json").read_text(encoding="utf-8"))["eras"]}
        for era, name in (("delhi", "Konark Sun Temple"), ("three", "Kailasa Temple, Ellora"), ("cholas", "Thousand Pillar Temple"),
                          ("harsha", "Shore Temple"), ("delhi", "Adhai Din Ka Jhonpra"), ("akbar", "Mecca Masjid"), ("aurangzeb", "Shaniwar Wada")):
            self.assertEqual([e for e in by if name in by[e]], [era], name)
        self.assertEqual(by["akbar"].count("Taj Mahal"), 1)

    def test_a_line_only_over_land(self):
        square = [(0, 0), (100, 0), (100, 100), (0, 100)]
        runs = eras.on_land(square, lambda x, y: x < 50)  # the ring begins on land: one run, not two
        self.assertEqual(len(runs), 1)
        self.assertTrue(all(x < 50 for x, _ in runs[0]))
        self.assertEqual(eras.on_land(square, lambda x, y: False), [])
        whole = eras.on_land(square, lambda x, y: True)
        self.assertEqual((len(whole), whole[0][0]), (1, whole[0][-1]))  # closed


class ErasFile(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.drawn = {e["id"]: e for e in json.loads(eras.DRAWN.read_text(encoding="utf-8"))}
        cls.by = {e["id"]: e for e in json.loads((WEB_DATA / "eras.json").read_text(encoding="utf-8"))["eras"]}
        world = json.loads((WEB_DATA / "world.json").read_text())
        cls.proj = MapProjection(*(world["projection"][k] for k in ("min_x", "max_y", "margin")))

    def test_every_site_named_by_hand_is_on_the_map(self):
        for i, e in self.drawn.items():
            self.assertEqual([s[1] for s in self.by[i]["sites"][:len(e["sites"])]], e["sites"], i)

    def holds(self, era, realm, lon, lat):
        x, y = self.proj(lon, lat)
        inside = False
        for r in next(p for p in self.by[era]["powers"] if p["name"][0] == realm)["area"]:
            pts = list(zip(r[::2], r[1::2]))
            for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
                if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay):
                    inside = not inside
        return inside

    def test_capitals_lie_in_their_realms(self):
        for i, e in self.drawn.items():
            for p in e["powers"]:
                if "capital" in p and p["area"] and not p.get("india"):
                    self.assertTrue(self.holds(i, p["name"][0], *p["capital"][1:]), f"{i}: {p['capital'][0][0]}")

    def test_what_history_says(self):
        for era, realm, lon, lat, inside in (
                ("mauryas", "Mauryas", 85.84, 20.19, True), ("mauryas", "Mauryas", 78.12, 9.92, False),    # Kalinga, but not Madurai
                ("harsha", "Harsha's empire", 75.4, 19.9, False), ("cholas", "Cholas", 80.4, 8.35, True),     # south of the Narmada; Sri Lanka
                ("vijayanagara", "Vijayanagara", 75.72, 16.83, False), ("akbar", "Mughal Empire", 74.8, 34.08, True),  # Bijapur; Srinagar
                ("aurangzeb", "Mughal Empire", 75.72, 16.83, True), ("company", "Sikh Empire", 77.58, 34.15, True)):  # Bijapur taken; Leh
            self.assertEqual(self.holds(era, realm, lon, lat), inside, (era, realm, lon, lat))

    def test_the_republic_is_indias_official_outline(self):
        states = sorted(a for p in self.by["republic"]["powers"] for a in p["states"])
        self.assertEqual(states, sorted(s["abbr"] for s in json.loads((WEB_DATA / "world.json").read_text())["states"]))
        self.assertFalse(any(p["edge"] for p in self.by["republic"]["powers"]))  # no hand-drawn border
        raj = {a for p in self.by["raj"]["powers"] for a in p["states"]}
        self.assertTrue({"JK", "LA", "AR"} <= raj)


if __name__ == "__main__":
    unittest.main()
