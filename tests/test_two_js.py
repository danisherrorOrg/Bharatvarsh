"""web/js/ext/explore/two*.js: two lenses in one map, in nine colours, over the built web/data (needs Node)."""

import itertools
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "two_cases.mjs"
NO_DATA = "#55534d"  # web/js/world.js NO_DATA_CSS

# How a colour looks (linear RGB) to an eye without one kind of cone: Machado, Oliveira and Fernandes 2009, severity 1.0,
# https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
EYES = {
    "full colour": ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
    "protanopia": ((0.152286, 1.052583, -0.204868), (0.114503, 0.786281, 0.099216), (-0.003882, -0.048116, 1.051998)),
    "deuteranopia": ((0.367322, 0.860646, -0.227968), (0.280085, 0.672501, 0.047413), (-0.011820, 0.042940, 0.968881)),
    "tritanopia": ((1.255528, -0.076749, -0.178779), (-0.078411, 0.930809, 0.147602), (0.004733, 0.691367, 0.303900)),
}


def oklab(colour: str, eye) -> tuple[float, float, float]:
    """A "#rrggbb" seen by an eye, in Oklab (https://bottosson.github.io/posts/oklab/)."""
    srgb = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in srgb]
    r, g, b = (min(1, max(0, sum(m * v for m, v in zip(row, lin)))) for row in eye)
    lo = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    me = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    sh = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * lo + 0.7936177850 * me - 0.0040720468 * sh, 1.9779984951 * lo - 2.4285922050 * me + 0.4505937099 * sh,
            0.0259040371 * lo + 0.7827717662 * me - 0.8086757660 * sh)


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class TwoJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.got = {}
        for lang in ("en", "hi"):
            run = subprocess.run(["node", str(SCRIPT), lang], capture_output=True, text=True)
            assert run.returncode == 0, run.stderr
            cls.got[lang] = json.loads(run.stdout)
        cls.en = cls.got["en"]

    def test_thirds(self):
        cut = self.en["cut"]
        self.assertEqual(cut["plain"]["of"], [2, 0, 1, 0, 2, 1])
        self.assertEqual(cut["zeros"]["of"], [0] * 6 + [1, 1, 2, 2], "equal values are never parted")
        self.assertEqual(cut["same"]["of"], [0, 0, None])
        self.assertEqual(cut["few"]["of"], [0, 2], "two values are a low and a high one")
        self.assertEqual(cut["none"], {"of": [None], "groups": [None] * 3})

    def test_every_lens_of_numbers(self):
        self.assertEqual(self.en["unsaid"], [], "twoWords.js has no words for these lenses")
        self.assertEqual([x for x in self.en["left"] if x not in ("religion", "language", "main_crop")], [])
        for lens, n, low, middle, high in self.en["sizes"]:
            with self.subTest(lens=lens):
                self.assertEqual(low + middle + high, n)
                self.assertGreater(min(low, high), 0)

    def test_counts(self):
        en = self.en
        self.assertEqual(sum(en["counts"]) + en["none"], en["districts"])
        self.assertEqual(en["counts"][2], en["corner"], "high literacy, fewer women")
        self.assertGreater(en["floodsNone"], 0, "a district without a figure is in no class")
        self.assertTrue(en["hexesAgree"])
        self.assertEqual(en["bands"], [[k] for k in range(9)], "a class is shown alone")

    def test_words(self):
        self.assertEqual(self.en["corners"], ["High literacy, more women", "Low literacy, fewer women", "High literacy, fewer women", "Low literacy, more women"])
        self.assertEqual(self.en["middle"], "Literacy in the middle, Poverty (MPI) in the middle")
        for text in [*self.got["hi"]["corners"], self.got["hi"]["middle"].replace("(MPI)", "")]:
            self.assertIsNone(re.search("[A-Za-z]", text), text)

    def test_colours_stay_apart_for_every_eye(self):
        self.assertGreaterEqual(self.en["patterns"], 9)
        for name, eye in EYES.items():
            seen = {c: oklab(c, eye) for c in [*self.en["colours"], NO_DATA]}
            for p, q in itertools.combinations(seen, 2):
                with self.subTest(eye=name, colours=(p, q)):
                    self.assertGreater(sum((x - y) ** 2 for x, y in zip(seen[p], seen[q])) ** 0.5, 0.085)

    def test_credit(self):
        self.assertTrue(self.en["credit"].startswith("Data: India Flood Inventory, IIT Delhi (CC BY-NC 4.0); Census of India 2011; map:"), self.en["credit"])
        self.assertEqual(self.en["once"].count("Census"), 1)


if __name__ == "__main__":
    unittest.main()
