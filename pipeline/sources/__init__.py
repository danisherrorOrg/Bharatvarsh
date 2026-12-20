"""Registry of data sources, discovered automatically.

To add a source, drop a module in this package containing a Source subclass
with an `info = SourceInfo(...)` class attribute. Nothing else to register.
"""

from __future__ import annotations

import importlib
import pkgutil

from ..core.source import Source


def _discover() -> list[Source]:
    found: dict[str, Source] = {}
    for m in pkgutil.iter_modules(__path__):
        mod = importlib.import_module(f"{__name__}.{m.name}")
        for obj in vars(mod).values():
            if (
                isinstance(obj, type)
                and issubclass(obj, Source)
                and obj.__module__ == mod.__name__
                and getattr(obj, "info", None) is not None
            ):
                inst = obj()
                if inst.id in found:
                    raise RuntimeError(f"duplicate source id {inst.id!r}")
                found[inst.id] = inst
    return sorted(found.values(), key=lambda s: s.id)


SOURCES = _discover()
BY_ID = {s.id: s for s in SOURCES}

# Transitional (TODO.md): US sources that a later phase replaces or deletes, with that phase. With no names,
# fetch/process (and so `all`) skip them, and the Almanac leaves them out. Remove an entry when its phase is done;
# the list is empty, and can go, once Bharatvarsh no longer carries US sources.
PENDING = {
    "acs_1yr": "Phase 4", "acs_5yr": "Phase 4", "bea_gdp": "Phase 4", "cbsa_delineation": "Phase 4",
    "census_gazetteer": "Phase 4", "pep_population": "Phase 4",
    "cdc_places": "Phase 5", "usrc_2020": "Phase 5", "fema_declarations": "Phase 5", "noaa_billions": "Phase 5",
    "bls_qcew": "Phase 6", "dmdc_personnel": "Phase 6", "eia_860m": "Phase 6", "eia_coal": "Phase 6",
    "eia_shale_plays": "Phase 6", "faa_airports": "Phase 6", "faf5": "Phase 6", "herd": "Phase 6", "ipeds": "Phase 6",
    "mirta": "Phase 6", "msha_mines": "Phase 6", "natural_earth_roads": "Phase 6", "nhl_landmarks": "Phase 6",
    "nps_boundaries": "Phase 6", "nps_visits": "Phase 6", "oldcc_spending": "Phase 6", "usace_ports": "Phase 6",
}
unknown = set(PENDING) - set(BY_ID)
if unknown:
    raise RuntimeError(f"PENDING names unknown sources: {sorted(unknown)}")
