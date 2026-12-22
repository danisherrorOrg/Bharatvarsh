"""Front-end rules that need no browser: every lens has an icon, and the top bar's steps (web/js/ui/topbarFit.js)."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = """
import { hasIcon } from "%(web)s/js/icons.js";
import { STEPS, stepsNeeded } from "%(web)s/js/ui/topbarFit.js";
import { readFileSync } from "node:fs";
const file = JSON.parse(readFileSync("%(web)s/data/lenses.json"));
const { withLiveLenses } = await import("%(web)s/js/live.js");
Object.assign(file, withLiveLenses(file, 1));
console.log(JSON.stringify({
  lenses: file.lenses.filter((l) => !hasIcon(l.icon)).map((l) => l.id),
  groups: file.groups.filter((g) => !hasIcon(g.icon || `g-${g.id}`)).map((g) => g.id),
  dock: ["map-layers", "clean", "hills"].filter((i) => !hasIcon(i)),
  steps: [stepsNeeded(6, () => true), stepsNeeded(6, (k) => k >= 3), stepsNeeded(6, () => false)],
  classes: new Set(STEPS).size === STEPS.length,
}));
"""


@unittest.skipUnless(shutil.which("node"), "node is not installed")
class UiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        src = SCRIPT % {"web": (ROOT / "web").as_uri()}
        src = src.replace('readFileSync("file://', 'readFileSync("').replace("%20", " ")
        out = subprocess.run(["node", "--input-type=module", "-e", src], capture_output=True, text=True, check=False)
        if out.returncode:
            raise AssertionError(out.stderr)
        cls.got = json.loads(out.stdout)

    def test_every_lens_and_group_has_an_icon(self):
        """Without one a phone's lens button would show a bare emoji."""
        self.assertEqual(self.got["lenses"], [])
        self.assertEqual(self.got["groups"], [])

    def test_dock_buttons_have_icons(self):
        self.assertEqual(self.got["dock"], [])

    def test_top_bar_gives_up_only_what_it_must(self):
        self.assertEqual(self.got["steps"], [0, 3, 6])
        self.assertTrue(self.got["classes"])


if __name__ == "__main__":
    unittest.main()
