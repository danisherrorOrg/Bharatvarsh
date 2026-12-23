"""The page in a real browser: web/dev/smoke.js run by headless Chrome (set CHROME to its path if it is not found). Skipped without one."""

import contextlib
import functools
import http.server
import io
import json
import os
import queue
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from pipeline import package
from pipeline.__main__ import PreviewHandler
from pipeline.core.paths import WEB

FOUND = [os.environ.get("CHROME"), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
         *(shutil.which(n) for n in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"))]
CHROME = next((c for c in FOUND if c and os.path.exists(c)), None)


class Quiet(PreviewHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        """The page's results: web/dev/smoke.js sends them when it is done."""
        body = self.rfile.read(int(self.headers["Content-Length"]))
        self.send_response(204)
        self.end_headers()
        self.server.results.put(body.decode())


@contextlib.contextmanager
def browser(url: str):
    """Headless Chrome with the page open, on the real clock: with --virtual-time-budget it may run for seconds without painting."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        cmd = [CHROME, "--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--mute-audio",
               f"--user-data-dir={profile}", "--window-size=1300,900", url]
        if os.environ.get("CI"):
            cmd.insert(1, "--no-sandbox")  # the CI container has no user namespaces
        with subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as chrome:
            try:
                yield
            finally:
                chrome.terminate()


@unittest.skipUnless(CHROME, "Chrome is not installed")
class Browser(unittest.TestCase):
    def test_smoke(self):
        self.smoke(WEB, "")

    def test_the_package(self):
        """The site as it is uploaded, with its files in the versioned folder."""
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            root = Path(tmp)
            with mock.patch.multiple(package, DIST=root / "dist", SITE=root / "dist" / "site"):
                package.cmd_package()
            shutil.copytree(WEB / "dev", root / "dist" / "dev")
            self.smoke(root / "dist", "&site=/site/")

    def smoke(self, folder: Path, query: str):
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(folder)))
        server.results = queue.Queue()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with browser(f"http://127.0.0.1:{server.server_port}/dev/smoke.html?report=1{query}"):
                results = json.loads(server.results.get(timeout=100))
        except queue.Empty:
            self.fail("the tests did not finish")
        finally:
            server.shutdown()
            server.server_close()
        self.assertGreaterEqual(len(results), 12)
        for r in results:
            with self.subTest(r["name"]):
                self.assertTrue(r["ok"], r["why"])


if __name__ == "__main__":
    unittest.main()
