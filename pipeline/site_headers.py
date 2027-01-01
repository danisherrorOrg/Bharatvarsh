"""The HTTP headers of the site: sent by the preview server, and written into the package's vercel.json, so that what is tested
here is what the live site does (https://vercel.com/docs/project-configuration/vercel-json#headers)."""

from __future__ import annotations

import json

OPEN_METEO = ("https://api.open-meteo.com", "https://air-quality-api.open-meteo.com")  # web/js/ext/live
WIKIMEDIA = "https://upload.wikimedia.org"  # the sounds of web/js/ext/languages: the only other outside service
# Other sites that may show the map inside their own page. EarthCiv lists maps made in the style of usaciv and opens each one under a
# bar with its maker's name (https://github.com/danisherrorOrg/Bharatvarsh/issues/7).
MAY_EMBED = ("https://earthciv.org",)

# Scripts only from the site itself (it has no inline script), so a stray <script> in a name or a note cannot run. Styles are
# also set inline by the panels. blob: and data: are the share pictures and the small icons.
CSP = "; ".join([
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    f"connect-src 'self' {' '.join(OPEN_METEO)}", f"media-src 'self' {WIKIMEDIA}", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
    f"frame-ancestors 'self' {' '.join(MAY_EMBED)}",
])
SECURITY = {
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}
FOREVER = "public, max-age=31536000, immutable"  # for a folder whose name changes with its contents


def vercel_json(versioned: str) -> dict:
    """The package's vercel.json: `versioned` is the folder (v/<hash>) that browsers may keep for a year."""
    pairs = lambda d: [{"key": k, "value": v} for k, v in d.items()]
    return {"headers": [
        {"source": "/(.*)", "headers": pairs(SECURITY)},
        {"source": f"/{versioned}/(.*)", "headers": pairs({"Cache-Control": FOREVER})},
    ]}


def repo_vercel_json() -> dict:
    """The repository's own vercel.json, for the deploys Vercel makes on a push: it builds the package and publishes that, with the
    same headers (https://vercel.com/docs/project-configuration/vercel-json). tests/test_release.py compares it with the file."""
    return {
        "$schema": "https://openapi.vercel.sh/vercel.json",
        "framework": None,
        "installCommand": "",
        "buildCommand": "sh pipeline/vercel_build.sh",
        "outputDirectory": "dist/bharatvarsh",
        **vercel_json("v"),
    }


def text(settings: dict) -> str:
    return json.dumps(settings, indent=2) + "\n"
