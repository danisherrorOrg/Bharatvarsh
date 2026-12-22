"""web/js/floods.js puts floods.json's column and lens back beside the others, and does without the file (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class FloodsJs(unittest.TestCase):
    def test_column_and_lens(self):
        script = Path(__file__).parent / "js" / "floods_cases.mjs"
        d = json.loads(subprocess.run(["node", str(script)], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(d["columns"], d["fieldKeys"])
        self.assertEqual(d["rowLengths"], [len(d["columns"])])
        self.assertEqual(d["columns"][d["columns"].index("mpi_poor") + 1], "flood_severity")
        self.assertEqual(d["column"], d["values"])
        self.assertTrue(d["rest"] and d["without"] and d["twice"])
        self.assertEqual(d["lensIds"][-4:], ["floods", "cyclones", "droughts", "earthquakes"])


if __name__ == "__main__":
    unittest.main()
