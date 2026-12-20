# CLAUDE.md: Bharatvarsh

## Project

**Bharatvarsh** is a fork of **usaciv** (Karpathy, MIT licence) that is being turned into an **India-only** version.
Use the name "Bharatvarsh" in text and `bharatvarsh` in file and package names. Mention usaciv only as credit.
`TODO.md` is the plan: work through its phases in order and tick boxes as they are done. When you finish a step
or learn something that changes the plan, update `TODO.md` in the same change.

- `pipeline/`: Python, **standard library only**. The only exception is the one-off land-cover tool described
  in `TODO.md` Phase 3. The data flow is source → `data/interim/` → builder → `web/data/*.json` → `check`.
- `web/`: a static site of plain ES modules and Canvas 2D, with no framework, no npm and no build step.
- `docs/DATA_CONTRACTS.md` defines the shape of every `web/data` file. Change it first, then both sides.
- `pipeline/core/hexgrid.py` and `web/js/hex.js` must stay identical.
- Every map must show **India's official boundary**. Use only Natural Earth's India-view file
  (`ne_10m_admin_0_countries_ind`) or geoBoundaries IND (see `TODO.md` Phase 0).
- Missing data is `null`, never `0`.

Commands:

```bash
uv run python -m pipeline serve                 # preview at http://127.0.0.1:8765
uv run python -m pipeline all [--offline]       # fetch → process → build → check
uv run python -m pipeline check                 # validate web/data (exit 1 on FAIL)
uv run python -m unittest discover -s tests     # tests
```

## Browser (Claude in Chrome extension)

You may use the Claude in Chrome extension for two things:
- To preview the project's HTML output. Run `uv run python -m pipeline serve`, then open `http://127.0.0.1:8765`.
  The art gallery is at `/dev/art.html`.
- To look up information on the internet: library docs, GitHub issues, and data-source pages such as
  geoBoundaries, Natural Earth, ESA WorldCover, Census of India, RBI and MoSPI.

Claims about third-party or tool behaviour found this way need a source URL in whatever relies on them: a code
comment, the README, a `TODO.md` entry, or a source's `SourceInfo.homepage`.

## Git commits and pull requests

- Never add a `Co-Authored-By: Claude ...` trailer, or any other Claude/Anthropic co-author line, to commit messages.
- Never add a Claude session link, a "Generated with Claude Code" line, or any other AI attribution to commit
  messages or pull request descriptions.
- A commit message contains only the change description, written for a human reader: a short imperative subject
  line, a blank line, and an optional body explaining why.
