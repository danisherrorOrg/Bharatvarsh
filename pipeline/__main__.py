"""Command line:  uv run python -m pipeline <command> [names...]

  fetch   [source ...]   download raw files (cached; --force to re-download)
  process [source ...]   raw → data/interim/<source>.json
  build   [builder ...]  interim → web/data/*.json, in dependency order. Up-to-date
                         builders are skipped (--force rebuilds); --deps also runs
                         the upstream builders of the named ones
  check                  validate web/data/*.json and print a data-quality report
  all                    fetch + process + build everything, then check
  list                   show sources and builders
  serve                  serve web/ on http://127.0.0.1:8765
  package                build bharatvarsh.zip: the site to upload (the source code is on GitHub,
                         https://github.com/danisherrorOrg/Bharatvarsh, linked from the in-app help)

--offline: never touch the network. core.fetch.OFFLINE is set, so download() of a
cached file is a no-op and of a missing one (or any url_exists()) raises OfflineError,
and sources skip their discovery requests ("is there a newer year?") and use their
newest cached release instead. 'fetch' then only checks that every needed raw file
is cached, listing the sources that are incomplete, so 'all --offline' fails
before processing anything when a file is missing. (--force can't be combined.)
"""

from __future__ import annotations

import argparse
import functools
import http.server
import io
import subprocess
import sys
import time
from pathlib import Path
from types import ModuleType

from .build import BUILDERS
from .build import PENDING as PENDING_BUILDERS
from .core import fetch, stamps
from .core.paths import INTERIM, ROOT, WEB, WEB_DATA
from .core.stamps import helper_files
from .core.store import save_interim
from .site_headers import SECURITY
from .sources import BY_ID, SOURCES
from .sources import PENDING as PENDING_SOURCES


def _pick(names, registry, kind, pending=None):
    """The named entries, or with no names every entry that is not pending (awaiting a replacement, see TODO.md)."""
    if not names:
        skipped = [n for n in registry if n in (pending or {})]
        if skipped:
            print(f"[{kind}] skipping {len(skipped)} pending (see TODO.md): {', '.join(skipped)}")
        return [n for n in registry if n not in skipped]
    unknown = [n for n in names if n not in registry]
    if unknown:
        sys.exit(f"unknown {kind}: {', '.join(unknown)}  (try: list)")
    return names


def cmd_fetch(names, force=False):
    if fetch.OFFLINE and force:
        sys.exit("--force re-downloads, which --offline forbids")
    missing = []
    for sid in _pick(names, BY_ID, "source", PENDING_SOURCES):
        print(f"[fetch] {sid}{' (--offline: checking the cache)' if fetch.OFFLINE else ''}")
        if not fetch.OFFLINE:
            BY_ID[sid].fetch(force=force)
            continue
        try:
            BY_ID[sid].fetch()
        except (fetch.OfflineError, FileNotFoundError) as exc:
            print(f"    ! {exc}")
            missing.append(sid)
    if missing:
        sys.exit(f"--offline: raw files missing for {', '.join(missing)} (run fetch without --offline)")


def cmd_process(names):
    for sid in _pick(names, BY_ID, "source", PENDING_SOURCES):
        t = time.time()
        print(f"[process] {sid}")
        data = BY_ID[sid].process()
        # save_interim moves "_files" (raw files used) into the payload for the catalog.
        save_interim(sid, data, vintage=data.pop("vintage", None))
        print(f"    done in {time.time() - t:.1f}s")


# ---------------------------------------------------------------- build planning


def output_path(name: str) -> Path:
    """Where a REQUIRES/PRODUCES name lives: "_x" and sources → data/interim, "x.json" → web/data."""
    if name.startswith("_") or not name.endswith(".json"):
        return INTERIM / f"{name}.json"
    return WEB_DATA / name


def select_builders(names, builders: dict[str, ModuleType], with_deps: bool = False) -> list[str]:
    """Builder names to run, in the registry's dependency order.

    No names → all of them. With `with_deps`, upstream producers of the named
    builders' REQUIRES are added transitively.
    """
    chosen = set(_pick(names, builders, "builder", PENDING_BUILDERS if builders is BUILDERS else None))
    if with_deps:
        producer = {out: n for n, m in builders.items() for out in m.PRODUCES}
        todo = list(chosen)
        while todo:
            for req in getattr(builders[todo.pop()], "REQUIRES", []):
                up = producer.get(req)
                if up and up not in chosen:
                    chosen.add(up)
                    todo.append(up)
    return [n for n in builders if n in chosen]


def is_stale(mod: ModuleType) -> bool:
    """True unless every PRODUCES output exists and is newer than all REQUIRES interims and the code."""
    outs = [output_path(p) for p in mod.PRODUCES]
    if not outs or not all(p.exists() for p in outs):
        return True
    inputs = [output_path(r) for r in getattr(mod, "REQUIRES", [])]
    if not all(p.exists() for p in inputs):
        return True  # let build() fail with its own clear message
    inputs += helper_files(Path(mod.__file__))
    # ">" and not ">=": files written in the same clock tick have equal times on Linux, and an output is made after its inputs.
    return max((p.stat().st_mtime_ns for p in inputs), default=0) > min(p.stat().st_mtime_ns for p in outs)


def cmd_build(names, force=False, with_deps=False, builders=None):
    builders = BUILDERS if builders is None else builders
    for name in select_builders(names, builders, with_deps):
        mod = builders[name]
        if not (force or getattr(mod, "RUN_LAST", False) or is_stale(mod)):
            print(f"[build] {name}: up to date (--force to rebuild)")
            continue
        t = time.time()
        print(f"[build] {name}")
        mod.build()
        if builders is BUILDERS:
            stamps.write(name, mod)
        print(f"    done in {time.time() - t:.1f}s")


def cmd_check() -> int:
    from . import check

    return check.main()


def cmd_list():
    print("sources:")
    for s in SOURCES:
        tag = f"  [pending: {PENDING_SOURCES[s.id]}]" if s.id in PENDING_SOURCES else ""
        print(f"  {s.id:20} {s.info.title}{tag}")
    print("builders (in order):")
    for name, mod in BUILDERS.items():
        tag = f"  [pending: {PENDING_BUILDERS[name]}]" if name in PENDING_BUILDERS else ""
        print(f"  {name:20} needs {', '.join(mod.REQUIRES) or '-'}{tag}")


@functools.lru_cache(maxsize=1)
def plain_pages():
    from .pages import Site

    return Site()


class PreviewHandler(http.server.SimpleHTTPRequestHandler):
    """Serves web/ and makes browsers ask again for every file (304 if unchanged). Without this header they may
    reuse old copies for hours, and an edited page then runs with a mix of old and new modules."""

    def send_head(self):
        """The plain pages (places/…, sitemap.xml) are no files of web/: one is made when it is asked for."""
        path = self.path.split("?")[0].split("#")[0].lstrip("/")
        if not path.startswith("places/") and path not in ("sitemap.xml", "robots.txt"):
            return super().send_head()
        text = plain_pages().page(path + "index.html" if path.endswith("/") else path)
        if text is None:
            self.send_error(404)
            return None
        body = text.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(path) if not path.endswith("/") else "text/html")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        return io.BytesIO(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        for k, v in SECURITY.items():
            self.send_header(k, v)
        super().end_headers()


def cmd_serve(port=8765):
    handler = functools.partial(PreviewHandler, directory=str(WEB))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as srv:
        print(f"serving web/ at http://127.0.0.1:{port}")
        srv.serve_forever()


def main(argv=None):
    p = argparse.ArgumentParser(prog="pipeline", description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    p.add_argument("command", choices=["fetch", "process", "build", "check", "all", "list", "serve", "package"])
    p.add_argument("names", nargs="*")
    p.add_argument("--force", action="store_true", help="fetch: re-download even if cached; build: rebuild even if up to date")
    p.add_argument("--deps", action="store_true", help="build: also run upstream builders of the named ones")
    p.add_argument("--offline", action="store_true", help="use cached downloads only; never touch the network")
    p.add_argument("--port", type=int, default=8765)
    a = p.parse_args(argv)
    fetch.OFFLINE = a.offline
    if a.command == "fetch":
        cmd_fetch(a.names, a.force)
    elif a.command == "process":
        cmd_process(a.names)
    elif a.command == "build":
        cmd_build(a.names, a.force, a.deps)
    elif a.command == "check":
        sys.exit(cmd_check())
    elif a.command == "all":
        cmd_fetch([], a.force)
        cmd_process([])
        cmd_build([], a.force)
        if cmd_check():  # WARNs are reported but don't fail the run; FAILs do
            sys.exit(1)
    elif a.command == "list":
        cmd_list()
    elif a.command == "serve":
        cmd_serve(a.port)
    elif a.command == "package":
        from .package import cmd_package

        # A site that fails its own checks is not packaged. No option to skip this: fix the fault, or go back to the last good commit.
        if cmd_check():
            sys.exit("package: `check` failed, so nothing was packaged")
        if subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests"], cwd=ROOT).returncode:
            sys.exit("package: the tests failed, so nothing was packaged")
        cmd_package()


if __name__ == "__main__":
    main()
