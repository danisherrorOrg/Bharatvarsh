"""Which code made each file in web/data: pipeline/build/stamps.json holds, per builder, a hash of its source files.

`pipeline build` writes it and `pipeline check` compares it with the code of today, so a note or a rule changed in a
builder that was not run again is a FAIL, also in a fresh copy of the repository, where file times say nothing.
"""

from __future__ import annotations

import ast
import hashlib
import json
from pathlib import Path
from types import ModuleType

from .paths import ROOT
from .store import atomic_write_text

STAMPS = ROOT / "pipeline" / "build" / "stamps.json"


def helper_files(module_file: Path, seen: set[Path] | None = None) -> set[Path]:
    """The module file plus sibling modules it imports relatively (e.g. build/economy.py), transitively."""
    module_file = Path(module_file)
    seen = set() if seen is None else seen
    if module_file in seen or not module_file.exists():
        return seen
    seen.add(module_file)
    for node in ast.walk(ast.parse(module_file.read_text())):
        if isinstance(node, ast.ImportFrom) and node.level == 1:
            names = [node.module] if node.module else [a.name for a in node.names]
            for n in names:
                helper_files(module_file.parent / f"{n.split('.')[0]}.py", seen)
    return seen


def code_hash(mod: ModuleType) -> str:
    h = hashlib.sha256()
    for f in sorted(helper_files(Path(mod.__file__)), key=lambda f: f.name):
        h.update(f.name.encode() + b"\0" + f.read_bytes() + b"\0")
    return h.hexdigest()[:16]


def read(path: Path | None = None) -> dict[str, str]:
    path = path or STAMPS
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def write(name: str, mod: ModuleType, path: Path | None = None) -> None:
    path = path or STAMPS
    atomic_write_text(path, json.dumps({**read(path), name: code_hash(mod)}, indent=1, sort_keys=True) + "\n")


def outdated(builders: dict[str, ModuleType], path: Path | None = None) -> list[str]:
    """Builders of web files whose code is not the code that made them."""
    have = read(path)
    return [n for n, m in builders.items() if any(p.endswith(".json") for p in m.PRODUCES) and have.get(n) != code_hash(m)]
