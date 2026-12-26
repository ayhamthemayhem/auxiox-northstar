# Changelog

All notable changes to Auxiox Northstar are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

Pushing a tag `vX.Y.Z` drafts a GitHub release whose notes are the section
below with the same version, so write the section before tagging.

## [Unreleased]

## [1.1.0] - 2026-12-26

Find and clear out duplicate samples, and look up the song a sample came from
when you need to clear it. The song lookup is the only part of the app that
goes online, and only for the sample you choose.

### Duplicates

- Finds copies of the same sample: the same file in two places, or the same
  audio saved in another format, such as a WAV and its AIFF export. Samples
  are fingerprinted as they are analyzed. Samples analyzed by 1.0.0 are
  checked after the next scan, or at once with Check in the Duplicates view.
  Checking reads each file once and changes nothing.
- Copies fold under one kept copy in the list, with a chip that shows how many
  there are and opens the group. Folding can be turned off from the list bar.
- A Duplicates view lists every copy with its folder. The kept copy is marked,
  and you can choose another with Keep this, or K. A copy named without
  "copy" or "(2)" is kept first, then one you have favorited or tagged, then
  the one in your earliest library folder.
- Move copies to the Trash cleans up every group at once, or only the groups
  in a filtered list. The copy kept takes on the others' favorites, tags and
  song lookups. Every file is checked again first: a copy that changed is
  left alone. Undo puts the copies back until you quit.

### Song lookup

- Identify, in the dock, looks one sample up in [AudD](https://audd.io/)'s
  music catalog, for clearing a sample. It shows the song, artist, release,
  label, writers, ISRC and where the clip sits in the record, with Apple
  Music, Spotify and song.link links and a Copy details button.
- Try pitched versions looks up the clip moved by up to 4 semitones each way,
  for chops that were sped up or slowed down, and says how far the sample
  sits from the record.
- It only ever runs when you press Look up, for one sample at a time. It
  sends a mono clip of up to 20 seconds and nothing else. It needs your own
  AudD API token, which is kept on your computer, readable only by you.
- Results are saved with the library and show in the dock.

### Changed

- Identify is the only feature that connects to the internet, and only when
  you press Look up. Nothing else in the app goes online.
- `--selftest` also checks, without going online or touching the Trash, what
  the duplicate clean-up and lookups need from the packaged app.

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

[Unreleased]: https://github.com/ayhamthemayhem/auxiox-northstar/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/ayhamthemayhem/auxiox-northstar/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/ayhamthemayhem/auxiox-northstar/releases/tag/v1.0.0
