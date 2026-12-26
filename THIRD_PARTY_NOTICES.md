# Third-party notices

Auxiox Northstar is licensed under the GNU Affero General Public License v3.0
or later (see [LICENSE](LICENSE)). It is built on the open-source work below,
each under its own license. The packaged app includes these components and
the native libraries they carry.

## Bundled model

| Component | Use | License | Source |
| --- | --- | --- | --- |
| YAMNet (TFLite classification model) | Identifies instruments in samples whose names say nothing | Apache-2.0 | [Kaggle: google/yamnet](https://www.kaggle.com/models/google/yamnet) |
| YAMNet class map (`yamnet_class_map.csv`) | Class index to AudioSet names | Apache-2.0 | [tensorflow/models](https://github.com/tensorflow/models/blob/master/research/audioset/yamnet/yamnet_class_map.csv) |

YAMNet is © Google LLC, used under the Apache License 2.0. The model file is
unmodified. Details are in [src/northstar/models/README.md](src/northstar/models/README.md).

## Python runtime

| Component | Use | License |
| --- | --- | --- |
| [Essentia](https://essentia.upf.edu/) | BPM, key and onset analysis | AGPL-3.0 |
| [LiteRT](https://github.com/google-ai-edge/LiteRT) (`ai-edge-litert`) | Runs the YAMNet model | Apache-2.0 |
| [NumPy](https://numpy.org/) | Audio buffers | BSD-3-Clause |
| [pywebview](https://pywebview.flowrl.com/) | The desktop window | BSD-3-Clause |
| [PyObjC](https://github.com/ronaldoussoren/pyobjc) (macOS) | Native drag to the DAW and moving duplicates to the Trash; installed with pywebview | MIT |
| [certifi](https://github.com/certifi/python-certifi) | Root certificates for the HTTPS connection to AudD | MPL-2.0 |

Essentia is developed by the Music Technology Group, Universitat Pompeu Fabra,
and is the reason this project is licensed under the AGPL. Its Python wheels
bundle further native libraries (among them FFmpeg, libsamplerate, TagLib and
OpenSSL), each under its own license; they are listed in the
[Essentia repository](https://github.com/MTG/essentia).

certifi's certificate bundle is the Mozilla CA list, unmodified, under the
Mozilla Public License 2.0; its source is linked above.

## Online service

Identify sends a clip to [AudD](https://audd.io/) to recognize the song, only
when the user presses Look up, using the user's own API token. AudD is a
third-party service, not part of this software, and its
[terms](https://audd.io/terms/) and [privacy policy](https://audd.io/privacy/)
apply to the lookups. The Apple Music and Spotify links in a result come from
AudD's answer. Apple Music and Spotify are trademarks of their owners, and
this project is not affiliated with them or with AudD.

## Frontend

| Component | Use | License |
| --- | --- | --- |
| [Vue](https://vuejs.org/) | Interface | MIT |
| [d3-hierarchy](https://github.com/d3/d3-hierarchy) | Catalog Map layout | ISC |
| [d3-interpolate](https://github.com/d3/d3-interpolate) | Catalog Map zoom | ISC |

## Build tools

[PyInstaller](https://pyinstaller.org/) (GPL-2.0-or-later with a bootloader
exception) and [Vite](https://vite.dev/) (MIT) build the app. They are not part
of the source, and PyInstaller's bootloader exception covers the copy it
places in the packaged app.
