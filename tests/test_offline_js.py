"""The copy of the site kept on the device: web/js/app/offline/copy.js (needs Node). In a browser: test_browser.py, web/dev/offline.js."""

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.core.paths import WEB

SCRIPT = Path(__file__).parent / "js" / "offline_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class OfflineJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_only_the_package_has_versions(self):
        self.assertEqual(self.got["at"], [{"base": "https://x.test/map/", "version": "a" * 12}, None])
        self.assertEqual(self.got["versionIn"], [True, None])

    def test_a_copy_is_made_without_every_city_map(self):
        self.assertEqual((self.got["before"], self.got["after"]), ("none", ["ready", 1, False]))

    def test_a_new_version_is_noticed(self):
        self.assertEqual(self.got["old"], ["old", True, False])

    def test_a_broken_download_leaves_the_older_copy_whole(self):
        self.assertEqual((self.got["broken"], self.got["still"]), ("failed", ["ready", "old"]))

    def test_an_update_fetches_only_what_changed_and_replaces_the_older_copy(self):
        self.assertIn("js/main.js", self.got["fetched"])
        self.assertNotIn("data/world.json", self.got["fetched"])
        self.assertNotIn("data/citymaps/goa.json", self.got["fetched"])
        self.assertEqual(self.got["caches"], [True])
        want = {"js/main.js": "m2", "data/world.json": "w", "data/citymaps/goa.json": "g", "data/citymaps/agra.json": "ag2", "places/goa.html": "goa of b", "icon.png": "icon"}
        self.assertEqual({k: v for k, v in self.got["contents"].items() if k}, want)
        self.assertIn("b" * 12, self.got["contents"][""])

    def test_a_copy_overtaken_by_a_newer_version_is_not_finished(self):
        self.assertEqual((self.got["overtaken"], self.got["keptB"], self.got["removed"]), ("failed", "ready", 0))


class Files(unittest.TestCase):
    def test_the_worker_and_the_page_mean_the_same_caches(self):
        names = {re.search(r'PREFIX = "([^"]+)"', (WEB / f).read_text(encoding="utf-8"))[1] for f in ("sw.js", "js/app/offline/copy.js")}
        self.assertEqual(len(names), 1)

    def test_the_manifest_names_icons_there_are(self):
        manifest = json.loads((WEB / "manifest.webmanifest").read_text(encoding="utf-8"))
        for i in manifest["icons"]:
            head = (WEB / i["src"]).read_bytes()[:24]
            self.assertEqual(i["sizes"], "x".join(str(int.from_bytes(head[k:k + 4], "big")) for k in (16, 20)), i["src"])
        self.assertIn('rel="manifest"', (WEB / "index.html").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
