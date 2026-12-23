"""web/js/ext/live/model.js: India's AQI, the 2-hour rule, reading Open-Meteo's answers, the call budget (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.core.geo import MapProjection

ROOT = Path(__file__).parent.parent
SCRIPT = Path(__file__).parent / "js" / "live_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class LiveJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        world = json.loads((ROOT / "web" / "data" / "world.json").read_text())
        cls.projection = world["projection"]
        mumbai = next(c for c in json.loads((ROOT / "web" / "data" / "cities.json").read_text()) if c["name"] == "Mumbai")
        cls.point = {"x": mumbai["x"], "y": mumbai["y"]}
        args = ["node", str(SCRIPT), json.dumps(cls.projection), json.dumps(cls.point)]
        cls.got = json.loads(subprocess.run(args, capture_output=True, text=True, check=True).stdout)

    def test_sub_indices_follow_cpcb_breakpoints(self):
        # band tops, linear inside a band, Severe above, missing values and unknown pollutants
        self.assertEqual(self.got["sub"], [50, 75, 400, 401, 100, 75, 401, None, None])

    def test_aqi_needs_three_pollutants_one_of_them_pm(self):
        self.assertIsNone(self.got["two"])
        self.assertIsNone(self.got["noPm"])
        self.assertEqual(self.got["aqi"], {"aqi": 113, "above": False, "category": 2, "dominant": "pm10", "pollutants": 3})

    def test_means_over_24_and_8_hours(self):
        self.assertEqual(self.got["means"], {"pm25": 45, "pm10": 120, "no2": 30, "so2": 10, "o3": 120, "co": 1.5})
        self.assertIsNone(self.got["sparse"])  # 12 of 24 hours is too few
        self.assertIsNone(self.got["wrongHour"])

    def test_air_record(self):
        self.assertEqual(self.got["air"], {"time": 1797919200000, "interval": 3600, "pm25": 44, "pm10": 119,
                                           "aqi": 129, "above": False, "category": 2, "dominant": "o3", "pollutants": 6})

    def test_two_hour_rule(self):
        self.assertEqual(self.got["fresh"], [True, False, True, False, False, False])

    def test_weather_record_and_bad_answers(self):
        self.assertEqual(self.got["weather"], {"time": 1797920100000, "interval": 900, "temp": 30.7, "feels": 31.9,
                                               "humidity": 34, "precip": 0, "wind": 2.3, "wind_dir": 252})
        self.assertEqual(self.got["broken"], [None, None, None])
        self.assertEqual(self.got["list"], [1, None])

    def test_rain_forecast(self):
        self.assertEqual(self.got["forecast"], [[{"time": 1797964200000, "mm": 0, "chance": 3}, {"time": 1798050600000, "mm": 12.5, "chance": None}],
                                                None, None])
        self.assertIn("latitude=26.900&longitude=75.800&daily=precipitation_sum", self.got["forecastUrl"])

    def test_budget_counts_calls_per_minute_hour_and_day(self):
        self.assertEqual(self.got["waits"], [0, 59000, None])
        self.assertEqual(self.got["budget"], [10, 2, 7, 0, 10])  # last: calls and a pause ahead of the clock are dropped

    def test_helpers(self):
        self.assertEqual(self.got["chunks"], [[1, 2], [3, 4], [5]])
        self.assertEqual(self.got["near"], [0, 1, 1, -1])
        self.assertEqual(self.got["compass"], ["N", "NE", "NE", "SW", "N", "W", None])
        self.assertEqual(self.got["ago"], ["just now", "12 min ago", "1 h 5 min ago", "2 h ago"])
        self.assertIn("latitude=19.076,28.600&longitude=72.878,77.200&current=temperature_2m,", self.got["url"])

    def test_unproject_matches_the_pipeline(self):
        p = self.projection
        lon, lat = MapProjection(p["min_x"], p["max_y"], p["margin"]).inverse(self.point["x"], self.point["y"])
        self.assertAlmostEqual(self.got["lonlat"]["lon"], lon, places=6)
        self.assertAlmostEqual(self.got["lonlat"]["lat"], lat, places=6)
        self.assertAlmostEqual(lat, 19.07, delta=0.15)  # Mumbai
        self.assertAlmostEqual(lon, 72.88, delta=0.15)


if __name__ == "__main__":
    unittest.main()
