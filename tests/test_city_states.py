"""Border cities belong to the state their 2011 district is in, whatever hex their point falls on."""

import json
import unittest

from pipeline.core.store import WEB_DATA

CITIES = WEB_DATA / "cities.json"


@unittest.skipUnless(CITIES.exists(), "web/data is not built")
class CityStatesTest(unittest.TestCase):
    def test_andhra_telangana_border(self):
        states = {c["id"]: c["states"] for c in json.loads(CITIES.read_text())}
        self.assertEqual(states["28-505100000"], ["AP"])  # Kurnool
        self.assertEqual(states["28-501400000"], ["TS"])  # Hyderabad


if __name__ == "__main__":
    unittest.main()
