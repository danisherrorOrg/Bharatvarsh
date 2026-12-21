"""A source's --offline fetch uses what is cached and never touches the network."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from pipeline.core import fetch
from pipeline.sources.india_boundaries import LEVELS, IndiaBoundaries


class OfflineFetchTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.raw = Path(self.tmp.name)
        for p in (mock.patch.object(fetch, "RAW", self.raw), mock.patch("pipeline.core.source.RAW", self.raw),
                  mock.patch.object(fetch, "OFFLINE", True)):
            p.start()
            self.addCleanup(p.stop)
        self.src = IndiaBoundaries()

    def put(self, rel: str, text: str):
        f = self.raw / self.src.id / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text)

    def test_cached_files_need_no_network(self):
        for lv in LEVELS:
            self.put(f"{lv}_meta.json", json.dumps({"simplifiedGeometryGeoJSON": f"https://example.invalid/{lv}"}))
            self.put(f"{lv}_simplified.geojson", "{}")
        with mock.patch("urllib.request.urlopen", side_effect=AssertionError("network used offline")):
            self.src.fetch()

    def test_missing_file_is_an_offline_error(self):
        self.put("ADM1_meta.json", json.dumps({"simplifiedGeometryGeoJSON": "https://example.invalid/ADM1"}))
        with mock.patch("urllib.request.urlopen", side_effect=AssertionError("network used offline")), \
                self.assertRaises(fetch.OfflineError):
            self.src.fetch()


if __name__ == "__main__":
    unittest.main()
