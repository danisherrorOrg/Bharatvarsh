"""The small maps of the plain pages: India with the place marked, and the state with its districts. The ground of each is one SVG file that many
pages share (a browser loads it once); the page itself only holds the shape of its own place, drawn over it.

Every line is from outlines.json, so India has its official boundary (geoBoundaries IND) on every map."""

from __future__ import annotations

import math
from collections import defaultdict

from ..build.outlines import points, rings_from, simplify

INDIA_TOL = 4.0  # km; a small map is 300 px wide, 10 km to a pixel
STEPS = 500  # a state's lines may be off by this part of its longer side
SMALL = 0.045  # a shape smaller than this part of the map gets a ring around it, to be seen at all

STYLE = """<style>.l{fill:#efe6cf}.d{fill:none;stroke:#b9a67c}.s{fill:none;stroke:#6d5a33}@media(prefers-color-scheme:dark){.l{fill:#2b3644}.d{stroke:#56657a}.s{stroke:#a9b6c6}}</style>"""


def path(rings, unit: float) -> str:
    """An SVG path in whole numbers of `unit` km, steps relative, without the points that fall on the one before."""
    out = []
    for ring, closed in rings:
        pts = [(round(x / unit), round(y / unit)) for x, y in ring]
        steps = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:])]
        steps = [s for s in steps if s != (0, 0)]
        if steps:
            out.append(f"M{pts[0][0]} {pts[0][1]}l" + " ".join(f"{dx} {dy}" for dx, dy in steps) + ("z" if closed else ""))
    return "".join(out).replace(" -", "-")


class Maps:
    """outlines: outlines.json; state_of: for each district its state's index."""

    def __init__(self, outlines: dict, state_of: list[int]):
        self.state_of = state_of
        self.at = outlines["districts"]
        self.states_at = outlines["states"]
        self.lines = [(a, b, points(flat)) for a, b, flat in outlines["lines"]]
        self.around = defaultdict(list)  # district → its lines
        self.borders = defaultdict(list)  # state → its lines
        side = lambda d: -1 if d < 0 else state_of[d]
        for n, (a, b, _) in enumerate(self.lines):
            for d in {a, b} - {-1}:
                self.around[d].append(n)
            for s in {side(a), side(b)} - {-1}:
                if side(a) != side(b):
                    self.borders[s].append(n)
        self._thin: dict[tuple[int, float], list] = {}
        self.box = self._box([n for n, (a, b, _) in enumerate(self.lines) if b < 0 or a < 0])
        self.state_box = {s: self._box(ns) for s, ns in self.borders.items()}

    def neighbours(self, d: int) -> list[int]:
        return sorted({x for n in self.around[d] for x in self.lines[n][:2]} - {d, -1})

    def _box(self, numbers):
        """x, y, width, height of some lines in km, with a margin."""
        pts = [p for n in numbers for p in self.lines[n][2]]
        x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
        y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
        m = 0.03 * max(x1 - x0, y1 - y0)
        return x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m

    def thin(self, n: int, tol: float):
        """Line n with fewer points; the same for both its sides, so a shape fits the ground under it."""
        if (n, tol) not in self._thin:
            self._thin[n, tol] = simplify(self.lines[n][2], tol)
        return self._thin[n, tol]

    def scale(self, state: int | None):
        """(box, tolerance, unit) of the map of a state, or of India."""
        box = self.box if state is None else self.state_box[state]
        longer = max(box[2:])
        return box, INDIA_TOL if state is None else longer / STEPS, longer / 1000

    def _shape(self, numbers, tol, unit) -> str:
        return path([(ring + ring[:1], True) for ring in rings_from([self.thin(n, tol) for n in numbers])], unit)

    def _view(self, box, unit) -> str:
        return " ".join(str(round(v / unit)) for v in box)

    def ground(self, state: int | None) -> str:
        """The SVG file under the maps of a state, or of India (None)."""
        box, tol, unit = self.scale(state)
        if state is None:
            land = [n for n, (a, b, _) in enumerate(self.lines) if a < 0 or b < 0]
            outer = sorted({n for ns in self.borders.values() for n in ns} - set(land))
            fine, strong = outer, land
        else:
            land = strong = self.borders[state]
            fine = [n for n, (a, b, _) in enumerate(self.lines) if a >= 0 and b >= 0 and self.state_of[a] == self.state_of[b] == state]
        line = lambda ns: path([(self.thin(n, tol), False) for n in ns], unit)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{self._view(box, unit)}">{STYLE}<path class="l" d="{self._shape(land, tol, unit)}"/>'
                f'<path class="d" stroke-width="{2 if state is None else 2.5}" d="{line(fine)}"/><path class="s" stroke-width="4" d="{line(strong)}"/></svg>\n')

    def figure(self, state: int | None, href: str, label: str, mark_state=None, mark_district=None, dot=None) -> str:
        """The map for a page, over the ground at `href`: a state in a light tint, a district in a strong one, a dot for a city."""
        box, tol, unit = self.scale(state)
        x, y, w, h = (round(v / unit) for v in box)
        over = []
        for cls, kind, i, home in (("st", self.borders, mark_state, self.states_at), ("di", self.around, mark_district, self.at)):
            if i is None:
                continue
            over.append(f'<path class="{cls}" d="{self._shape(kind[i], tol, unit)}"/>')
            b = self._box(kind[i])
            if max(b[2:]) < SMALL * max(box[2:]) * (1 if cls == "di" else 2) and dot is None and (cls == "di" or mark_district is None):
                over.append(f'<circle class="ring" cx="{round(home[i][0] / unit)}" cy="{round(home[i][1] / unit)}" r="{round(max(24, math.hypot(*b[2:]) / unit / 2 + 8))}"/>')
        if dot:
            over.append(f'<circle class="dot" cx="{round(dot[0] / unit)}" cy="{round(dot[1] / unit)}" r="{16 if state is None else 13}"/>')
        return (f'<svg role="img" aria-label="{label}" viewBox="{x} {y} {w} {h}"><image href="{href}" x="{x}" y="{y}" width="{w}" height="{h}"/>{"".join(over)}</svg>')
