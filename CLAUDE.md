# Auxiox Northstar (auxiox-northstar)

Desktop app (pywebview window hosting a Vue 3 + Vite frontend, Python analysis backend) that analyzes audio samples — BPM, key, instrument, loop vs one-shot — and organizes them into a library.

Formerly "Sample Organizer". The Python package is `src/northstar`, the PyInstaller build is `northstar.spec`, and the version lives in `src/northstar/__init__.py` (keep `frontend/package.json` in step). Releases: [docs/RELEASING.md](docs/RELEASING.md). The data folder keeps the legacy `Sample Organizer` name when one exists (see `library.py`); don't migrate it, because DAW projects reference synced renders inside it.

## Design Context

- [PRODUCT.md](PRODUCT.md) — register (product), platform (web/webview), users, positioning, brand personality, anti-references, and design principles. Read before any UI/UX work.
- [DESIGN.md](DESIGN.md) — the visual system: tokens (colors, typography, radii, spacing), component recipes, and Do's/Don'ts. The frontmatter tokens are normative; they mirror the CSS custom properties in `frontend/src/style.css`.

Key strategic lines: the tool should feel precise, calm, and studio-grade (like reliable studio gear); positioning is "free, local, no lock-in"; avoid consumer music-app flash, dated engineer-GUI clutter, and generic AI-tool sparkle.
