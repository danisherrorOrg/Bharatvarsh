"""Build the deploy package: one file, bharatvarsh.zip in the project root. It unzips to a bharatvarsh/ folder holding the static
site, ready to upload as /bharatvarsh/. (dist/bharatvarsh/ is the same folder unzipped, kept for local testing.)

Its js/, css/ and data/ go into v/<hash of the site's files>/, which browsers may keep for a year (site_headers.py): a second visit asks
only for index.html, and a new release has a new folder. index.html is rewritten to point there.

offline.json in that folder lists the files that a visitor's own copy of the site holds (offline_list below, web/sw.js).

The source code is not copied onto the site: the in-app help links to its repository, https://github.com/danisherrorOrg/Bharatvarsh.
The zip is deterministic (sorted entries, fixed timestamps), so rebuilding from unchanged files gives a byte-identical archive.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import re
import shutil
import zipfile
from pathlib import Path

from .core.paths import ROOT, WEB
from .pages import write as write_pages
from .site_headers import text, vercel_json

NAME = "bharatvarsh"
DIST = ROOT / "dist"
SITE = DIST / NAME

# What the source code is (relative to ROOT), as the repository must hold it (tests/test_release.py). Downloads, caches
# and build output are left out: anyone can recreate them with `uv run python -m pipeline all`, which also needs the
# hand-transcribed tables in data/manual/.
SOURCE_ITEMS = ["README.md", "TODO.md", "LICENSE", "pyproject.toml", "uv.lock", ".gitignore", "vercel.json", "data/manual", "docs", "pipeline", "tests", "web"]
SKIP_NAMES = {"__pycache__", ".DS_Store"}
SKIP_SUFFIXES = {".pyc", ".part"}
# Dev-only pages (art gallery, trailer maker) are in the repository but not on the public site.
SITE_SKIP_DIRS = {"dev"}
VERSIONED_DIRS = {"js", "css", "data"}

ZIP_TIME = (2026, 1, 1, 0, 0, 0)


def _files(base: Path, rel_items):
    for item in rel_items:
        p = base / item
        if p.is_file():
            yield p
        elif p.is_dir():
            for f in sorted(p.rglob("*")):
                if f.is_file() and not (SKIP_NAMES & set(f.relative_to(base).parts)) and f.suffix not in SKIP_SUFFIXES:
                    yield f


def _zip(path: Path, files, base: Path, prefix: str) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".zip.part")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in sorted(set(files), key=lambda f: f.relative_to(base).as_posix()):
            info = zipfile.ZipInfo(f"{prefix}/{f.relative_to(base).as_posix()}", ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, f.read_bytes(), compresslevel=9)
    tmp.replace(path)
    return path.stat().st_size


def _version(files: list[Path]) -> str:
    h = hashlib.sha256()
    for f in files:
        h.update(f"{f.relative_to(WEB).as_posix()}\0{f.stat().st_size}\0".encode())
        h.update(f.read_bytes())
    return h.hexdigest()[:12]


# Too many to fetch at once (36 MB): a copy of the site keeps those that were opened.
ONCE_OPENED = ("data/built/", "data/citymaps/", "data/terrain3d/")


def offline_list(folder: Path, root: list[str]) -> dict:
    """offline.json, for web/js/app/offline/copy.js. files: {path in the folder: [hash, bytes]}, all in the copy; opened: {path: hash},
    kept once opened; root: files beside index.html; bytes, and download: about what the files take on the line (gzip)."""
    files, opened, total, download = {}, {}, 0, 0
    for f in _files(folder, sorted(VERSIONED_DIRS)):
        path, body = f.relative_to(folder).as_posix(), f.read_bytes()
        digest = hashlib.sha256(body).hexdigest()[:12]
        if path.startswith(ONCE_OPENED):
            opened[path] = digest
            continue
        files[path] = [digest, len(body)]
        total += len(body)
        download += len(gzip.compress(body, 6, mtime=0))
    return {"bytes": total, "download": round(download, -5), "files": files, "opened": opened, "root": root}


def _index(html: str, folder: str) -> str:
    """index.html with its links to js/ and css/ pointing into the versioned folder."""
    out, n = re.subn(r'((?:href|src)=")((?:js|css|data)/)', rf"\1{folder}/\2", html)
    if n < 2:
        raise SystemExit("web/index.html: found no links to js/ and css/ to rewrite")
    return out


def cmd_package() -> None:
    missing = [p for p in ("data/cities.json", "data/world.json", "index.html", "DATA-LICENCES.txt") if not (WEB / p).exists()]
    if missing:
        raise SystemExit(f"web/ is incomplete ({', '.join(missing)} missing): run `uv run python -m pipeline all` first")
    # Hidden files there are not ours: Vercel's command line keeps its link and settings (.vercel, .env.local) in the folder it deploys.
    for old in SITE.iterdir() if SITE.exists() else ():
        if not old.name.startswith("."):
            shutil.rmtree(old) if old.is_dir() else old.unlink()
    SITE.mkdir(parents=True, exist_ok=True)

    # 1. The site: web/ without the dev pages.
    site = [f for f in _files(WEB, ["."]) if f.relative_to(WEB).parts[0] not in SITE_SKIP_DIRS]
    folder = f"v/{_version(site)}"
    n_site = 0
    for f in site:
        rel = f.relative_to(WEB)
        dst = SITE / folder / rel if rel.parts[0] in VERSIONED_DIRS else SITE / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, dst)
        n_site += 1
    # The site is itself a copy of the code, so the MIT notice goes with it (the data's terms are in DATA-LICENCES.txt).
    shutil.copy2(ROOT / "LICENSE", SITE / "LICENSE.txt")
    n_site += 1
    index = SITE / "index.html"
    index.write_text(_index(index.read_text(encoding="utf-8"), folder), encoding="utf-8")
    root = sorted(p for p in ("LICENSE.txt", *(f.relative_to(WEB).as_posix() for f in site if f.relative_to(WEB).parts[0] not in VERSIONED_DIRS))
                  if p not in ("index.html", "sw.js", "og-image.png"))
    (SITE / folder / "offline.json").write_text(json.dumps(offline_list(SITE / folder, root), separators=(",", ":")), encoding="utf-8")
    n_pages = write_pages(SITE)  # a plain page for each state, district and city, from web/data (pipeline/pages)
    (SITE / "vercel.json").write_text(text(vercel_json(folder)), encoding="utf-8")
    # `vercel link` writes a login token into .env.local here: the deploy must leave it out (https://vercel.com/docs/deployments/vercel-ignore).
    (SITE / ".vercelignore").write_text(".env*\n.vercel\n", encoding="utf-8")

    # 2. The whole site as one zip, for uploading.
    bundle = DIST.parent / f"{NAME}.zip"
    site_size = _zip(bundle, [f for f in _files(SITE, ["."]) if not f.relative_to(SITE).parts[0].startswith(".")], SITE, NAME)
    (DIST / f"{NAME}-site.zip").unlink(missing_ok=True)  # older layout

    mb = lambda b: f"{b / 1e6:.1f} MB"
    print(f"{bundle.name}  ({mb(site_size)})  ← upload this: it unzips to {NAME}/ ({n_site} site files and {n_pages} of the plain pages)")
