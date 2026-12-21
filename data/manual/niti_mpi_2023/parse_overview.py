"""One-off: the 'Overview of Districts' tables of NITI Aayog's MPI report → districts.csv (needs pypdf).

    uv run --no-project --with pypdf python parse_overview.py report.pdf districts.csv

Bihar's page also carries Assam's whole table, invisibly, drawn before its own: everything up to that table's last name
is skipped. Every row must satisfy headcount × intensity = MPI (both survey rounds, to rounding).
"""

import csv
import re
import sys
import unicodedata
from collections import Counter, defaultdict

import pypdf

COLS = [(185, 225), (245, 290), (312, 352), (372, 415), (435, 480), (500, 550)]  # x ranges of the six figures


def fragments(page):
    out = []

    def visit(text, cm, tm, font, size):
        if text.strip():
            out.append((tm[4] * cm[0] + cm[4], tm[5] * cm[3] + cm[5], " ".join(text.split())))
    page.extract_text(visitor_text=visit)
    names = [t for _, _, t in out]
    if any(t.startswith("Bihar: Overview") for t in names):
        out = out[names.index("West Karbi Anglong") + 1:]
    return out


NUM = r"(\d+(?:\.\d+)?)%?"
WHOLE = re.compile(r"(.+?)\s+" + r"\s+".join([NUM] * 6))  # a row stored as one string


def figures(parts):
    vals = []
    for lo, hi in COLS:
        m = re.fullmatch(NUM, "".join(t for x, t in sorted(parts) if lo <= x <= hi).replace(" ", ""))
        vals.append(float(m.group(1)) if m else None)
    return tuple(vals)


def rows_of(page):
    """(x of the name, name, six figures or None) for each table row. A name on one line sits within 3.5 pt of its
    figures; a wrapped name has its two lines above and below them. Text with no 2019-21 figures beside it (titles,
    chart labels) is no row."""
    out, names, figs = [], defaultdict(list), defaultdict(list)
    for x, y, t in fragments(page):
        whole = WHOLE.fullmatch(t)
        if whole:
            out.append((round(x), whole.group(1), tuple(float(v) for v in whole.groups()[1:])))
        elif not 40 < y < 730:
            continue
        elif x < 180 and re.search(r"[A-Za-z]", t):
            names[round(y, 1)].append((x, t))
        elif x >= 180 and re.fullmatch(f"{NUM}(\\s+{NUM}){{2,5}}", t):  # several cells in one string: 2015-16 first
            cells = t.split()
            figs[round(y)] += [(lo + 1, c) for (lo, _), c in zip(COLS[-len(cells):], cells)]
        elif x >= 180 and re.search(r"\d|%", t):
            figs[round(y)].append((x, t))
    rows = {}
    for y in sorted(figs):  # figures of one row may differ by a point
        prev = next((k for k in rows if abs(k - y) <= 1), None)
        rows.setdefault(y if prev is None else prev, []).extend(figs[y])
    rows = {y: v for y, v in ((y, figures(p)) for y, p in rows.items()) if v[3] is not None and v[5] is not None}
    names = {y: (round(min(p)[0]), " ".join(t for _, t in sorted(p))) for y, p in names.items()}
    placed = {}  # index in out → height
    for y in sorted(names, reverse=True):
        near = min(rows, key=lambda k: abs(k - y), default=None)
        if near is not None and abs(near - y) <= 3.5:
            x, n = names.pop(y)
            out.append((x, n, rows.pop(near)))
            placed[len(out) - 1] = near
    for y, v in rows.items():  # what is left: wrapped names
        parts = sorted((k for k in names if abs(k - y) <= 11), reverse=True)
        if parts:
            out.append((names[parts[0]][0], " ".join(names.pop(k)[1] for k in parts), v))
        else:
            out.append((-1, f"? y={y}", v))
        placed[len(out) - 1] = y
    for y in sorted(names, reverse=True):  # the other line of a wrapped name whose first line sat on the figures
        k = min(placed, key=lambda j: abs(placed[j] - y), default=None)
        if k is not None and abs(placed[k] - y) <= 11:
            x, n, v = out[k]
            out[k] = (x, f"{names[y][1]} {n}" if y > placed[k] else f"{n} {names[y][1]}", v)
    return out


def main(pdf, dest):
    out = []
    for i, p in enumerate(pypdf.PdfReader(pdf).pages):
        text = p.extract_text() or ""
        if "Overview of District" not in text:
            continue
        state = re.search(r"([^\n:]+):\s*Overview of District", text).group(1).strip()
        for _, n, v in rows_of(p):
            if n[0].isdigit():  # a chart's axis
                continue
            n = unicodedata.normalize("NFKC", n)  # "ffi" ligatures
            ok = all(v[k] is None or v[k + 1] is None or abs(v[k] * v[k + 1] / 1e4 - v[k + 2]) < 0.0012 for k in (0, 3))
            if not ok or n.startswith("?"):
                print("CHECK", i + 1, state, n, v)
            out.append([state, n, *("" if a is None else a for a in v), i + 1])
    with open(dest, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["state", "district", "headcount_2015_16", "intensity_2015_16", "mpi_2015_16",
                    "headcount_2019_21", "intensity_2019_21", "mpi_2019_21", "pdf_page"])
        w.writerows(sorted(out, key=lambda r: (r[-1], r[1])))
    print(len(out), "rows", dict(Counter(r[0] for r in out)))


if __name__ == "__main__":
    main(*sys.argv[1:])
