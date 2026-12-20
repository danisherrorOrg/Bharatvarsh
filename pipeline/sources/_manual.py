"""Hand-transcribed source tables (data/manual/, committed): copy them into data/raw/<id>/ like a download.

Not a source itself (no Source subclass), so the registry ignores it. The manifest entry names the original URL the
table was copied from, the sha256 of the copy, and where in data/manual/ it lives (see data/manual/README.md).
"""

from __future__ import annotations

import hashlib
import json
import shutil
from datetime import datetime, timezone

from ..core.fetch import manifest_path, read_manifest
from ..core.paths import MANUAL
from ..core.store import atomic_write_text


def copy_manual(source, folder: str, files: dict[str, str], force: bool = False, transcribed_from: str = "PDF") -> None:
    """Copy data/manual/<folder>/<name> to data/raw/<source id>/<name> for each {name: original url}.

    `transcribed_from` says what the copy was made from (a PDF table, or hand positions looked up on a page)."""
    manifest = read_manifest(source.id)
    source.raw_dir.mkdir(parents=True, exist_ok=True)
    for name, url in files.items():
        src, dest = MANUAL / folder / name, source.raw_dir / name
        data = src.read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        if dest.exists() and not force and manifest.get(name, {}).get("sha256") == sha:
            continue
        shutil.copyfile(src, dest)
        manifest[name] = {"url": url, "sha256": sha, "bytes": len(data), "transcribed_from": transcribed_from,
                          "copied_from": f"data/manual/{folder}/{name}",
                          "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    atomic_write_text(manifest_path(source.id), json.dumps(manifest, indent=2, sort_keys=True))
