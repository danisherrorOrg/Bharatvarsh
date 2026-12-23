"""web/js/app/studyLog.js: what was practised on this device (needs Node)."""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent / "js" / "study_log_cases.mjs"


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class StudyLogJs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run(["node", str(SCRIPT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr
        cls.got = json.loads(run.stdout)

    def test_two_right_answers_in_a_row_take_a_place_off(self):
        g = self.got
        self.assertEqual(g["empty"], [{"byKind": {}, "days": 0, "today": 0}, []])
        self.assertEqual(g["once"], ["K2", "GA"])
        self.assertEqual(g["kind"], [{"kind": "states", "key": "GA", "name": "N GA"}])
        self.assertEqual(g["dropped"], ["K2"])
        self.assertEqual(g["first"], {"byKind": {"states": {"seen": 3, "right": 2}, "peaks": {"seen": 1, "right": 0}}, "days": 1, "today": 4})

    def test_days_in_a_row(self):
        g = self.got
        self.assertEqual((g["second"], g["nextMorning"], g["gap"], g["again"]), ([2, 1], [2, 0], 0, 1))
        self.assertEqual(g["midnight"], ["2026-12-23", "2026-12-24"])  # India's

    def test_storage(self):
        g = self.got
        self.assertEqual(g["other"]["flashcards"], {"seen": 1, "right": 1})
        self.assertEqual(g["cleared"], g["empty"])
        self.assertEqual(g["blocked"], [1, [{"kind": "states", "key": "GA", "name": "GA"}]])
        self.assertEqual(g["blockedCleared"], 0)
        self.assertEqual(g["broken"], [[1, 1]] * 5)
        self.assertEqual(g["many"], [500, "519"])


if __name__ == "__main__":
    unittest.main()
