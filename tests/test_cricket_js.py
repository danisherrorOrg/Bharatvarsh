"""The cricket grounds (web/js/ext/cricket, needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class Cricket(unittest.TestCase):
    def test_grounds_lie_in_their_states(self):
        run = subprocess.run(["node", str(Path(__file__).parent / "js" / "cricket_cases.mjs")], capture_output=True, text=True, timeout=60)
        self.assertEqual(run.returncode, 0, run.stderr)
        got = json.loads(run.stdout)
        self.assertEqual((len(got), len({g[0] for g in got})), (30, 30))
        self.assertTrue(all(1933 < g[4] < 2027 and (g[3] is None or g[3] >= 5000) and g[2] for g in got))
        # A hex is 16 km wide: on a coast it may be the sea's, and Mohali's is Chandigarh's.
        want = "WB TN DL MH UP KA MH OD RJ GJ PB GJ AP TS MP MH MH MH GJ JH HP UP AS KL UK UP GJ CG MP PB".split()
        self.assertEqual([g[1] for g, s in zip(got, want) if g[5] not in (s, None, "CH")], [])
        self.assertLess(sum(g[5] is None for g in got), 6)


if __name__ == "__main__":
    unittest.main()
