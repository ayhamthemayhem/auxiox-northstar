# Product

## Register

product

## Platform

web

## Users

Music producers and beatmakers with large, messy sample libraries. They use Auxiox Northstar alongside their DAW workflow: point it at a folder of samples, let it analyze, and carry the organized results back into music-making. The app runs as a desktop window (pywebview) on macOS for now (Linux and Windows are coming soon), rendering one HTML/CSS interface everywhere.

## Product Purpose

Auxiox Northstar analyzes audio samples in a folder and reports BPM, key, instrument (kick, snare, pad, ...), and whether each sample is a loop or a one-shot, then copies them into an organized library. Success is fast, trustworthy sorting: a messy folder goes in, accurate tags come out, and the user ends up with a cleanly organized library in minutes with zero manual sorting.

## Positioning

Free, local, no lock-in: it runs entirely on your machine against your own files — no subscription, no cloud upload, no proprietary library format — unlike commercial sample managers. The one exception is Identify, a song lookup for clearing a sample: it is never automatic, it runs for one sample when the user presses Look up, and it sends only a short mono clip, with the user's own AudD token. Any feature that goes online follows the same rule: opt-in, one action at a time, and saying exactly what leaves the machine.

## Brand Personality

Precise, calm, studio-grade. The interface should feel like reliable studio gear: quiet confidence, dense information presented cleanly, no flash. Reference points are tools like Ableton and Linear — professional surfaces that disappear into the task.

## Anti-references

- Consumer music-app flash: no Spotify-style gradients, cover-art grids, or entertainment vibes. This is a work tool.
- Dated engineer GUI: not a cluttered PyQt/WinForms-style utility with cramped default widgets.
- Generic AI-tool sparkle: no sparkle emojis, purple gradients, or "magic AI" theatrics around the analysis features.

## Design Principles

- **Trust through legibility.** The analysis results are the product; BPM, key, and tags must be scannable, sortable, and unambiguous so users trust them enough to rely on them.
- **Studio gear, not software chrome.** Quiet, dense, precise surfaces that get out of the way of the task, the way good hardware does.
- **Local and honest.** The UI reflects the positioning: show real progress, real file paths, real errors — nothing cloudy or magical.
- **Familiar affordances.** Standard tables, buttons, and filters done exceptionally well beat invented controls; the tool should feel learnable in one session.

## Accessibility & Inclusion

Solid defaults: WCAG AA contrast for text and controls, keyboard-usable table and toolbar, and reduced-motion support. No special mandates beyond that.
