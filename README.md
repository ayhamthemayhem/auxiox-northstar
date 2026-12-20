# Auxiox Northstar

**Find the right sample fast.** Auxiox Northstar reads every sample in your
library — BPM, key, instrument, loop or one-shot — and gives you a fast,
studio-calm place to browse, audition and organize them. It runs entirely on
your computer: no account, no subscription, no upload.

**Site:** [auxiox.com/apps/northstar](https://auxiox.com/apps/northstar): what it does, the install steps and the download.

[![Build](https://github.com/ayhamthemayhem/auxiox-northstar/actions/workflows/build.yml/badge.svg)](https://github.com/ayhamthemayhem/auxiox-northstar/actions/workflows/build.yml)
[![Latest release](https://img.shields.io/github/v/release/ayhamthemayhem/auxiox-northstar)](https://github.com/ayhamthemayhem/auxiox-northstar/releases/latest)
[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)

![Auxiox Northstar: the library filtered to keys that mix with A minor at 90 BPM, with the key wheel, BPM histogram and waveform transport](docs/screenshots/library.png)

## What it does

- **Analyzes your samples.** Point it at your sample folders and it reads the
  tempo, key, instrument and whether each file is a loop or a one-shot. File
  names are used first; when a name says nothing, a built-in audio model
  listens to the sound.
- **Finds what fits your track.** Set your project's BPM and key, and filter
  by a Camelot-colored key wheel, a BPM histogram, instrument, tags and
  favorites. "Mixes with" shows every key that works with yours.
- **Lets you audition in context.** Match tempo and Match key play any loop
  at your project's tempo and key, before it ever touches your DAW.
- **Gets the sound into your session.** Drag a sample, or its tempo- and
  key-matched version, straight into your DAW.
- **Organizes for you.** Export copies samples into a clean folder tree
  (`Loops/Keys/90bpm/A_Minor`, `One Shots/Drums/Kick`, …). Your originals
  are never moved or renamed.
- **Maps your library.** The Catalog Map groups everything into bubbles by
  sound, key or folder, so you can see what you have.

![The Catalog Map: the whole library grouped by sound, each dot colored by its key](docs/screenshots/catalog-map.png)

*Screenshots show the built-in demo library of synthetic samples.*

## Download

Auxiox Northstar is Mac-only for now. Linux and Windows are coming soon.

| Platform | Get it |
| --- | --- |
| **macOS** — Apple Silicon, macOS 15 or later | [Download for Mac](https://github.com/ayhamthemayhem/auxiox-northstar/releases/latest/download/Auxiox-Northstar-macOS-arm64.zip) |
| **Linux** | Coming soon |
| **Windows** | Coming soon |

All versions and release notes are on the
[releases page](https://github.com/ayhamthemayhem/auxiox-northstar/releases).

### Opening it the first time on a Mac

The app isn't notarized by Apple yet, so macOS stops it on first launch.

1. Unzip the download and drag **Auxiox Northstar** into Applications.
2. Open it. When macOS says it can't verify the app, click **Done**.
3. Open **System Settings → Privacy & Security**, scroll down, and click
   **Open Anyway** next to Auxiox Northstar. Confirm with your password.

You only do this once. If you prefer the terminal:

```bash
xattr -dr com.apple.quarantine "/Applications/Auxiox Northstar.app"
```

## Private by design

Everything happens on your machine. Analysis, the instrument model and
playback all run locally; the app makes no internet connections and collects
nothing. Your library is two plain JSON files you can read, back up or delete,
in `~/Library/Application Support/Auxiox Northstar`.

If you used the app when it was called Sample Organizer, it keeps using that
library folder, so your favorites, tags and synced renders carry on.

## How it works

| What | How |
| --- | --- |
| BPM and key | [Essentia](https://essentia.upf.edu/) rhythm and key extractors |
| Instrument | Keywords in the file and folder names, then Google's [YAMNet](https://www.kaggle.com/models/google/yamnet) audio classifier for anything unnamed |
| Loop or one-shot | Length, onsets, decay and the file name, checked against whole bars at the detected tempo |
| Tempo and key matching | Time-stretch and pitch-shift in the interface, as the sample plays |

The app is a Python backend (analysis, library, file access) inside a
[pywebview](https://pywebview.flowrl.com/) window that hosts a Vue 3
interface.

## Run from source

On a Mac with Apple Silicon, you need **Python 3.14** and **Node.js 22**.

```bash
git clone https://github.com/ayhamthemayhem/auxiox-northstar.git
cd auxiox-northstar

python3.14 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

npm ci --prefix frontend
npm run build --prefix frontend

python src/main.py
```

Rebuild the frontend after changing anything in `frontend/`.

### Working on the interface

```bash
npm run dev --prefix frontend
```

Open <http://localhost:5173/?demo> for the interface on a synthetic demo
library, no Python needed. `?demo&state=empty`, `state=scan`, `state=browse`
and `state=tags` show other states.

### Checking the analysis engine

```bash
python scripts/smoke_samples.py smoke-samples
python src/main.py --selftest smoke-samples
```

This analyzes two synthetic samples without opening a window, and exits
non-zero if anything fails. CI runs the same check against the packaged app.

### Building the Mac app

```bash
pyinstaller northstar.spec --noconfirm
ditto -c -k --keepParent "dist/Auxiox Northstar.app" Auxiox-Northstar-macOS-arm64.zip
```

Build with Python 3.14: older Essentia wheels make the app fail on other Macs
with "Failed loading SDL2 library." Zip with `ditto`, not `zip -r`, which
breaks the bundle.

## Project layout

```
src/main.py              entry point (window, or --selftest)
src/northstar/           analysis, library, preview server, window bridge
src/northstar/models/    bundled YAMNet model
frontend/                Vue 3 + Vite interface (builds into src/northstar/ui)
northstar.spec           PyInstaller build
scripts/                 smoke-test samples
.github/workflows/       CI and releases
```

Maintainers: see [docs/RELEASING.md](docs/RELEASING.md) to cut a release.

## License

Auxiox Northstar is free software under the
[GNU Affero General Public License v3.0 or later](LICENSE). The AGPL comes
from Essentia, which the app is built on. Other components and the bundled
YAMNet model (Apache 2.0) are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Auxiox Northstar is part of [Auxiox](https://auxiox.com), a family of audio tools.
