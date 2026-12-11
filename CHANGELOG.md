# Changelog

All notable changes to Auxiox Northstar are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

Pushing a tag `vX.Y.Z` drafts a GitHub release whose notes are the section
below with the same version, so write the section before tagging.

## [Unreleased]

## [1.0.0] - 2026-12-11

The first public release. The project was called Sample Organizer until now.

### Analysis

- Reads BPM, key, instrument and loop vs one-shot for every WAV, AIFF, FLAC
  and MP3 in the folders you add, using every CPU core but one.
- Instruments come from the file name first. When the name says nothing
  useful, a bundled YAMNet model listens to the sound instead. The model runs
  on your machine.
- The library is saved between launches: favorites, tags and settings in a
  small file, analysis results in another. A damaged file is set aside under
  a new name, never overwritten.

### Browsing

- A key wheel with Camelot colors. Pick several keys, or ask for every key
  that mixes with your project's key.
- A BPM histogram with a range slider, plus half and double time.
- Filters for instrument family, loop or one-shot, favorites and your own
  tags, with live counts. Clear all can be undone.
- A Catalog Map that groups the library into bubbles by sound, key or folder.
- Full keyboard control: arrows browse, Space plays, F favorites, T tags,
  / searches.
- Light and dark themes that follow the system.

### Auditioning

- A waveform transport with scrubbing, looping and auto-play.
- Match tempo and Match key stretch and shift a preview to your project's BPM
  and key as it plays.
- Drag a sample, or its tempo- and key-matched render, straight into your
  DAW.
- Reveal any sample in Finder.

### Organizing

- Export copies samples into a clean folder tree, sorted into
  `Loops/<family>/<bpm>bpm/<key>` and `One Shots/<family>/<instrument>`.
  Originals are never moved or renamed.

### Distribution

- A macOS app for Apple Silicon, macOS 15 or later. Linux and Windows are
  coming soon.
- A library made by Sample Organizer is picked up where it is, synced renders
  included, so DAW projects that use them keep working.

[Unreleased]: https://github.com/ayhamthemayhem/auxiox-northstar/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/ayhamthemayhem/auxiox-northstar/releases/tag/v1.0.0
