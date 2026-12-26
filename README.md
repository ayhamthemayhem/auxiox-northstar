# Auxiox Northstar

**Find the right sample fast.** Auxiox Northstar reads every sample in your
library — BPM, key, instrument, loop or one-shot — and gives you a fast,
studio-calm place to browse, audition and organize them. It runs on your
computer: no account, no subscription, and nothing leaves your machine unless
you ask it to identify a song.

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
- **Cleans up duplicates.** It spots copies of the same sample, whether the
  file was copied or the same audio was saved as another format. Copies fold
  under one kept copy, so the list stays readable. The Duplicates view lists
  every copy with its folder, so you can pick which one stays. Then move the
  rest to the Trash in one go: the copy you keep takes on their favorites and
  tags, and Undo puts them back.
- **Finds the song you sampled.** For clearing a sample, press Identify on
  one sample. It looks the clip up and shows the song, artist, writers, label
  and ISRC, with links to the record. It can also try pitched versions, for a
  chop you sped up or slowed down. It only runs when you press it, one sample
  at a time, so your drums and your own sounds never leave your computer.

![The Catalog Map: the whole library grouped by sound, each dot colored by its key](docs/screenshots/catalog-map.png)

![The Duplicates view: each sample with its copies under it, the kept copy marked, and their folders side by side](docs/screenshots/duplicates.png)

![Identify: a vocal chop matched to a song, with its release, label, writers, ISRC and where it sits in the record](docs/screenshots/identify.png)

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

Everything happens on your machine. Analysis, the instrument model, duplicate
detection and playback all run locally, and the app collects nothing. Your
library is two plain JSON files you can read, back up or delete, in
`~/Library/Application Support/Auxiox Northstar`.

The one exception is **Identify**, and only when you press **Look up**. It
sends a clip of the sample you chose to [AudD](https://audd.io/), a
music-recognition service, using an API token of your own. The clip is at most
20 seconds of mono audio, and never includes your file name, folders or
library. Get a token at [dashboard.audd.io](https://dashboard.audd.io/): the
first lookups are free, and after that AudD charges for them. The token stays
on your computer, in `credentials.json` in the same folder, readable only by
you. AudD's own terms and privacy policy cover what it does with the clip.

A match is a lead, not a clearance: confirm who owns the recording and the
song with the label and publisher before you release anything.

If you used the app when it was called Sample Organizer, it keeps using that
library folder, so your favorites, tags and synced renders carry on.

## How it works

| What | How |
| --- | --- |
| BPM and key | [Essentia](https://essentia.upf.edu/) rhythm and key extractors |
| Instrument | Keywords in the file and folder names, then Google's [YAMNet](https://www.kaggle.com/models/google/yamnet) audio classifier for anything unnamed |
| Loop or one-shot | Length, onsets, decay and the file name, checked against whole bars at the detected tempo |
| Tempo and key matching | Time-stretch and pitch-shift in the interface, as the sample plays |
| Duplicates | A hash of each file's bytes, and of its decoded audio, so a WAV and its AIFF export match too |
| Song lookup | [AudD](https://audd.io/) audio recognition, on demand, for one sample at a time |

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
library, no Python needed. `?demo&state=empty`, `state=scan`, `state=browse`,
`state=tags`, `state=dupes` and `state=identify` show other states. The demo's
song matches are invented, and it never goes online.

### Checking the analysis engine

```bash
python scripts/smoke_samples.py smoke-samples
python src/main.py --selftest smoke-samples
```

This analyzes two synthetic samples without opening a window. It also checks,
without going online, that the app can fingerprint them, make a lookup clip,
open HTTPS connections and reach the Trash. It exits non-zero if anything
fails. CI runs the same check against the packaged app.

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
