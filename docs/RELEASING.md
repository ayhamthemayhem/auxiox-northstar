# Releasing

Releases are built by GitHub Actions ([build.yml](../.github/workflows/build.yml))
from a version tag. A tag produces a **draft** release; nothing is public until
you publish it.

## Cut a release

1. **Set the version** in both places:
   - `src/northstar/__init__.py`: `__version__ = '1.1.0'`
   - `frontend/package.json`: `"version": "1.1.0"`, then
     `npm install --prefix frontend` to update the lockfile.
2. **Write the notes.** In [CHANGELOG.md](../CHANGELOG.md), rename
   `## [Unreleased]` to `## [1.1.0] - YYYY-MM-DD`, add a fresh empty
   `## [Unreleased]` above it, and update the compare links at the bottom.
   The release notes are this section, word for word.
3. **Commit, tag and push:**
   ```bash
   git commit -am "Release 1.1.0"
   git tag v1.1.0
   git push origin main v1.1.0
   ```
4. **Wait for the Build workflow.** It builds and smoke-tests the macOS app,
   then drafts the release with:
   - `Auxiox-Northstar-macOS-arm64.zip`
   - `SHA256SUMS.txt`

   It stops without a release if the tag doesn't match `__version__` or the
   changelog has no section for the version.
5. **Try the draft.** Download the zip from the draft release, open the app,
   add a folder and play a sample.
6. **Publish** the draft on the releases page.

## Links for the website

Asset names carry no version, so these always point at the newest published
release:

- Mac download:
  `https://github.com/ayhamthemayhem/auxiox-northstar/releases/latest/download/Auxiox-Northstar-macOS-arm64.zip`
- Release notes: `https://github.com/ayhamthemayhem/auxiox-northstar/releases/latest`

## Not yet automated

- **Signing and notarization.** The Mac app is ad-hoc signed, so first launch
  needs Privacy & Security → Open Anyway (the README explains). Notarizing
  needs an Apple Developer ID; with one, add `codesign_identity` and an
  entitlements file to `northstar.spec` and a `notarytool submit` step to the
  workflow.

## Coming soon

The README lists Linux and Windows as coming soon. What stands in the way:

- **Linux.** Analysis runs on Linux (Essentia and LiteRT both publish Linux
  wheels), but the packaged app needs a GUI toolkit for its window, GTK or Qt,
  bundled or present on the system. Add a Linux job to the workflow once that
  build is tested.
- **Windows.** Essentia publishes no Windows wheels, so the analysis engine
  has to be built from source or replaced first.
- **Intel Macs.** LiteRT, which runs the instrument model, publishes no Intel
  macOS wheels.
