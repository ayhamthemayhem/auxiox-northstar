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
| [PyObjC](https://github.com/ronaldoussoren/pyobjc) (macOS) | Native drag to the DAW; installed with pywebview | MIT |

Essentia is developed by the Music Technology Group, Universitat Pompeu Fabra,
and is the reason this project is licensed under the AGPL. Its Python wheels
bundle further native libraries (among them FFmpeg, libsamplerate, TagLib and
OpenSSL), each under its own license; they are listed in the
[Essentia repository](https://github.com/MTG/essentia).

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
