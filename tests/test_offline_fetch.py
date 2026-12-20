"""A source's --offline fetch uses what is cached and never goes looking for newer releases."""

import tempfile
import unittest
from pathlib import Path
from unittest import mock

from pipeline.core import fetch
from pipeline.sources.acs import AcsMetro1Yr


class SourceTestCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.raw = Path(self.tmp.name)
        for p in (mock.patch.object(fetch, "RAW", self.raw), mock.patch("pipeline.core.source.RAW", self.raw)):
            p.start()
            self.addCleanup(p.stop)

    def put(self, rel: str, text: str, encoding="utf-8"):
        f = self.raw / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(text.encode(encoding))


class AcsOfflineFetchTest(SourceTestCase):
    def setUp(self):
        super().setUp()
        self.src = AcsMetro1Yr()
        for year, tables in ((2024, self.src.tables), (2025, self.src.tables[:2])):
            for t in tables:
                self.put(f"acs_1yr/{year}/{t}.dat", "GEO_ID|X\n")

    def test_offline_uses_newest_complete_cached_year(self):
        with mock.patch.object(fetch, "OFFLINE", True), \
                mock.patch.object(AcsMetro1Yr, "latest_year", side_effect=AssertionError("no discovery offline")), \
                mock.patch("builtins.print") as out:
            self.src.fetch()
        self.assertIn("2024", " ".join(str(c) for c in out.call_args_list))


if __name__ == "__main__":
    unittest.main()
