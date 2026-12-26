/**
 * dev/demo.js
 *
 * A stand-in for the Python bridge, so the interface can be built, tried and
 * screenshotted with `npm run dev` alone: open /?demo.
 *
 * Everything here is synthetic and labelled so in the status bar. The pack
 * and file names are invented; the audio is synthesized on request (a kick is
 * a pitch-swept sine, a loop is a pattern of those at the row's BPM, a chord
 * loop is a progression in the row's key), so previewing, the waveform,
 * tempo and key sync all run on real sound. The row overviews come from the
 * same synthesis at a low sample rate, so they match what plays.
 *
 * Query options for screenshots:
 *   state=empty      no library (first run)
 *   state=scan       a folder scan in progress
 *   state=browse     filters, a project key and a selected, playing-ready row
 *                    (&pick=<file fragment> chooses the row; one the filters
 *                    hide shows the dock's "not in current filter" cue)
 *   state=tags       a tag filter on, a tagged sample in the dock
 *   state=dupes      the Duplicates view, every copy listed under its keeper
 *   state=identify   a vocal chop in the dock with its song looked up, and
 *                    the Identify panel open (&token=0 shows the token form)
 *
 * Copies of samples sit in a Downloads folder, beside their originals as
 * "copy" files, and as AIFF exports (the same audio in another file). The
 * Vinyl Crates pack was "analyzed by an older version": it has no
 * fingerprints until Check runs. The songs the Identify stand-in finds are
 * invented, and so are their writers, labels and codes.
 */

import { keyId, parseKey } from '../keys'

/* --------------------------------------------------------------- random */

function rng(seed) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

function hashText(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/* ------------------------------------------------------------------ data */

const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const FILE_NOTE = ['C', 'Cs', 'D', 'Eb', 'E', 'F', 'Fs', 'G', 'Ab', 'A', 'Bb', 'B']

const ROOT = '/Users/producer/Samples'
const DOWNLOADS = `${ROOT}/Downloads`
const UNCHECKED = 'Vinyl Crates 03'

const PACKS = [
  {
    folder: 'Dusty Soul Chops',
    prefix: 'DSC',
    tags: ['soul', 'dusty', 'chopped'],
    make: (r) => [
      ...range(14, (i) => loop('Keys', 'Keys', `Soul_Chop_${pad(i + 1)}`, pick(r, [84, 86, 88, 90, 92, 94]), minorish(r), 'keys')),
      ...range(8, (i) => loop('Guitar', 'Guitar', `Guitar_Chop_${pad(i + 1)}`, pick(r, [80, 86, 90, 96]), minorish(r), 'guitar')),
      ...range(7, (i) => loop('Vocals', 'Vocal', `Vox_Chop_${pad(i + 1)}`, pick(r, [84, 88, 92]), minorish(r), 'vocal')),
      ...range(6, (i) => loop('Brass & Winds', 'Brass & Winds', `Horn_Stab_Loop_${pad(i + 1)}`, pick(r, [88, 90, 94]), minorish(r), 'brass')),
      ...range(5, (i) => loop('Strings', 'Strings', `Strings_Swell_${pad(i + 1)}`, pick(r, [70, 80, 86]), minorish(r), 'pad')),
    ],
  },
  {
    folder: 'Night Shift Dark Trap Kit',
    prefix: 'NSK',
    tags: ['trap', 'dark'],
    make: (r) => [
      ...range(18, (i) => shot('Drums', 'Kick', `Kick_${pad(i + 1)}`, null, 'kick')),
      ...range(16, (i) => shot('Bass', '808', `808_${pad(i + 1)}`, majorMinor(r, 0.3), '808')),
      ...range(14, (i) => shot('Drums', 'Snare', `Snare_${pad(i + 1)}`, null, 'snare')),
      ...range(10, (i) => shot('Drums', 'Clap', `Clap_${pad(i + 1)}`, null, 'clap')),
      ...range(16, (i) => shot('Drums', 'Hi-Hat', `Hat_${pad(i + 1)}`, null, 'hat')),
      ...range(8, (i) => shot('Drums', 'Percussion', `Perc_${pad(i + 1)}`, null, 'perc')),
      ...range(6, (i) => shot('FX', 'Riser', `Riser_${pad(i + 1)}`, null, 'riser')),
      ...range(12, (i) => loop('Drums', 'Drums', `Trap_Drum_Loop_${pad(i + 1)}`, pick(r, [130, 140, 142, 145, 150]), null, 'trapdrums')),
      ...range(10, (i) => loop('Melodic', 'Melody', `Dark_Melody_${pad(i + 1)}`, pick(r, [70, 130, 140, 145]), majorMinor(r, 0.1), 'bells')),
      ...range(8, (i) => loop('Synth', 'Pad', `Ghost_Pad_${pad(i + 1)}`, pick(r, [70, 140]), majorMinor(r, 0.1), 'pad')),
    ],
  },
  {
    folder: 'Boom Bap Breaks Vol 2',
    prefix: 'BBB',
    tags: ['boom bap'],
    make: (r) => [
      ...range(20, (i) => loop('Drums', 'Drums', `Break_${pad(i + 1)}`, pick(r, [86, 88, 90, 92, 94, 96, 98]), null, 'boombap')),
      ...range(12, (i) => shot('Drums', 'Kick', `Kick_Dusty_${pad(i + 1)}`, null, 'kick')),
      ...range(12, (i) => shot('Drums', 'Snare', `Snare_Crack_${pad(i + 1)}`, null, 'snare')),
      ...range(8, (i) => loop('Bass', 'Bass', `Bassline_${pad(i + 1)}`, pick(r, [88, 90, 92, 94]), minorish(r), 'bassline')),
      ...range(6, (i) => shot('Drums', 'Hi-Hat', `Hat_Open_${pad(i + 1)}`, null, 'hat')),
    ],
  },
  {
    folder: 'Lo-Fi Keys Sketchbook',
    prefix: 'LFK',
    tags: ['lo-fi', 'chill'],
    make: (r) => [
      ...range(16, (i) => loop('Keys', 'Keys', `Rhodes_Sketch_${pad(i + 1)}`, pick(r, [72, 75, 78, 80, 82, 85]), majorMinor(r, 0.45), 'keys')),
      ...range(8, (i) => loop('Synth', 'Chords', `Tape_Chords_${pad(i + 1)}`, pick(r, [70, 75, 80]), majorMinor(r, 0.5), 'pad')),
      ...range(6, (i) => loop('Synth', 'Pluck', `Pluck_${pad(i + 1)}`, pick(r, [76, 80, 84]), majorMinor(r, 0.4), 'bells')),
    ],
  },
  {
    folder: 'Brooklyn Drill Drums',
    prefix: 'BDD',
    tags: ['drill'],
    make: (r) => [
      ...range(14, (i) => loop('Drums', 'Drums', `Drill_Loop_${pad(i + 1)}`, pick(r, [140, 142, 144]), null, 'trapdrums')),
      ...range(10, (i) => shot('Bass', '808', `808_Slide_${pad(i + 1)}`, majorMinor(r, 0.2), '808')),
      ...range(8, (i) => shot('Drums', 'Snare', `Rim_Snare_${pad(i + 1)}`, null, 'snare')),
    ],
  },
  {
    folder: 'Vinyl Crates 03',
    prefix: 'VC3',
    tags: ['vinyl'],
    make: (r) => [
      ...range(10, (i) => loop('Vocals', 'Vocal', `Choir_Phrase_${pad(i + 1)}`, pick(r, [84, 88, 92]), minorish(r), 'vocal')),
      ...range(6, (i) => shot('FX', 'FX', `Crackle_Bed_${pad(i + 1)}`, null, 'noise')),
      // Files whose names say nothing: the AI listener labelled them.
      ...range(5, (i) => ({ ...loop('Keys', 'Keys', `Untitled_Take_${pad(i + 1)}`, pick(r, [86, 90]), minorish(r), 'keys'), ai: true })),
      ...range(3, (i) => ({ ...shot('Unknown', 'Unknown', `Audio_${pad(i + 17)}`, null, 'noise'), ai: false })),
    ],
  },
]

function range(n, fn) {
  return Array.from({ length: n }, (_, i) => fn(i))
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function pick(r, list) {
  return list[Math.floor(r() * list.length)]
}

function minorish(r) {
  return majorMinor(r, 0.2)
}

// A key, weighted toward the minor keys hip-hop lives in.
function majorMinor(r, majorShare) {
  const pc = pick(r, [0, 2, 3, 5, 7, 8, 9, 10, 1, 6, 4, 11, 0, 9, 2, 7])
  return { pc, mode: r() < majorShare ? 'maj' : 'min' }
}

function loop(family, instrument, name, bpm, key, voice) {
  return { family, instrument, name, bpm, key, voice, type: 'Loop' }
}

function shot(family, instrument, name, key, voice) {
  return { family, instrument, name, bpm: null, key, voice, type: 'One-Shot' }
}

function keyText(key) {
  return key ? `${NOTES[key.pc]} ${key.mode === 'min' ? 'Minor' : 'Major'}` : null
}

function build() {
  const rows = []
  const r = rng(7)
  let t = Date.now() / 1000 - 86400 * 40
  for (const pack of PACKS) {
    t += 86400 * 5
    const folder = `${ROOT}/${pack.folder}`
    for (const spec of pack.make(r)) {
      const sub = spec.type === 'Loop' ? 'Loops' : 'One Shots'
      const keyPart = spec.key ? `_${FILE_NOTE[spec.key.pc]}${spec.key.mode === 'min' ? 'min' : ''}` : ''
      const bpmPart = spec.bpm ? `_${spec.bpm}bpm` : ''
      const file = `${pack.prefix}_${spec.name}${bpmPart}${keyPart}.wav`
      const path = `${folder}/${sub}`
      const bars = spec.bpm ? (spec.bpm > 120 ? 4 : 2) : 0
      const duration = spec.bpm ? (bars * 4 * 60) / spec.bpm : oneShotLength(spec.voice, hashText(file))
      const row = {
        id: `${path}/${file}`,
        file,
        path,
        type: spec.type,
        family: spec.family,
        instrument: spec.instrument,
        ai: Boolean(spec.ai),
        bpm: spec.bpm,
        key: keyText(spec.key),
        duration: Math.round(duration * 1000) / 1000,
        auto_tags: pack.tags,
        added: t + rows.length,
        voice: spec.voice,
      }
      row.peaks = overview(row)
      if (pack.folder !== UNCHECKED) Object.assign(row, fingerprint(row.id, row.id))
      rows.push(row)
    }
  }
  return [...rows, ...copiesOf(rows, t + 86400 * 3)]
}

/* -------------------------------------------------------------- copies */

function hex(text) {
  return [1, 2].map((n) => hashText(`${n}:${text}`).toString(16).padStart(8, '0')).join('')
}

/** What dupes.py records: the file's bytes and its decoded audio. */
function fingerprint(fileOf, audioOf) {
  return { fh: hex(`file:${fileOf}`), ah: hex(`audio:${audioOf}`), fv: 1 }
}

// The copies a real library collects: a pack downloaded twice, a Finder
// duplicate left beside the original, a bounce exported to AIFF.
const COPIES = [
  ['DSC_Soul_Chop_03', 'download'],
  ['DSC_Soul_Chop_07', 'download'],
  ['DSC_Vox_Chop_02', 'download'],
  ['NSK_Kick_04', 'download'],
  ['NSK_Kick_04', 'copy'],
  ['NSK_808_02', 'download'],
  ['NSK_Snare_09', 'download'],
  ['NSK_Trap_Drum_Loop_02', 'aiff'],
  ['BBB_Break_05', 'copy'],
  ['BBB_Break_05', 'copy 2'],
  ['LFK_Rhodes_Sketch_04', 'aiff'],
  ['BDD_808_Slide_03', 'download'],
  ['VC3_Choir_Phrase_02', 'download'],
]

function copiesOf(rows, added) {
  const out = []
  const seen = new Map()
  for (const [prefix, how] of COPIES) {
    const original = rows.find((row) => row.file.startsWith(`${prefix}_`) || row.file === `${prefix}.wav`)
    if (!original) continue
    const stem = original.file.replace(/\.wav$/, '')
    const pack = original.path.slice(ROOT.length + 1).split('/')[0]
    const sub = original.path.split('/').pop()
    let file = original.file
    let path = `${DOWNLOADS}/${pack} (1)/${sub}`
    if (how === 'copy' || how === 'copy 2') {
      file = `${stem} ${how}.wav`
      path = original.path
    } else if (how === 'aiff') {
      file = `${stem}.aif`
      path = `${DOWNLOADS}/AIFF exports`
    }
    const id = `${path}/${file}`
    const n = (seen.get(original.id) || 0) + 1
    seen.set(original.id, n)
    const row = { ...original, id, file, path, added: added + out.length, seed: original.id }
    delete row.fh
    delete row.ah
    delete row.fv
    // An exact copy has the original's bytes; an export only its audio.
    if (original.fh) Object.assign(row, fingerprint(how === 'aiff' ? id : original.id, original.id))
    out.push(row)
  }
  return out
}

function oneShotLength(voice, seed) {
  const jitter = (seed % 100) / 100
  return {
    kick: 0.45 + jitter * 0.3,
    snare: 0.35 + jitter * 0.2,
    clap: 0.4 + jitter * 0.2,
    hat: 0.12 + jitter * 0.25,
    perc: 0.25 + jitter * 0.3,
    808: 1.4 + jitter * 1.2,
    riser: 3 + jitter * 2,
    noise: 2 + jitter * 2,
  }[voice] ?? 1
}

/* ------------------------------------------------------------- synthesis */

const TAU = Math.PI * 2

function hz(pc, octave) {
  return 440 * 2 ** ((pc + 12 * (octave + 1) - 69) / 12)
}

/** Render a row's sound: [left, right] Float32Arrays at `sr`. */
function synth(row, sr) {
  const n = Math.max(1, Math.round(row.duration * sr))
  const L = new Float32Array(n)
  const R = new Float32Array(n)
  const r = rng(hashText(row.seed || row.id))
  const noise = () => r() * 2 - 1
  const key = parseKey(row.key)
  const add = (i, v, pan = 0) => {
    if (i < 0 || i >= n) return
    L[i] += v * (1 - Math.max(0, pan))
    R[i] += v * (1 + Math.min(0, pan))
  }

  const kick = (at, gain = 0.9) => {
    const len = Math.round(0.45 * sr)
    for (let i = 0; i < len; i++) {
      const t = i / sr
      const f = 48 + 110 * Math.exp(-t * 28)
      const click = i < sr * 0.004 ? noise() * 0.4 * (1 - i / (sr * 0.004)) : 0
      add(at + i, gain * (Math.sin(TAU * f * t) * Math.exp(-t * 7) + click))
    }
  }
  const snare = (at, gain = 0.6) => {
    const len = Math.round(0.3 * sr)
    for (let i = 0; i < len; i++) {
      const t = i / sr
      add(at + i, gain * (noise() * Math.exp(-t * 18) + 0.5 * Math.sin(TAU * 185 * t) * Math.exp(-t * 30)))
    }
  }
  const clap = (at, gain = 0.55) => {
    for (const d of [0, 0.011, 0.022]) {
      const len = Math.round(0.25 * sr)
      const s = at + Math.round(d * sr)
      for (let i = 0; i < len; i++) add(s + i, gain * noise() * Math.exp((-i / sr) * (d < 0.02 ? 60 : 14)))
    }
  }
  const hat = (at, gain = 0.22, decay = 60) => {
    const len = Math.round(0.12 * sr)
    let prev = 0
    for (let i = 0; i < len; i++) {
      const x = noise()
      add(at + i, gain * (x - prev) * Math.exp((-i / sr) * decay), 0.3)
      prev = x
    }
  }
  const note = (at, f, len, gain, voice, pan = 0) => {
    for (let i = 0; i < len; i++) {
      const t = i / sr
      let env
      let v
      if (voice === 'pad' || voice === 'vocal' || voice === 'brass') {
        env = Math.min(1, t / 0.08) * Math.min(1, (len - i) / (0.1 * sr))
        const vib = voice === 'vocal' ? Math.sin(TAU * 5.2 * t) * 0.006 : 0
        v = Math.sin(TAU * f * (1 + vib) * t) + 0.35 * Math.sin(TAU * 2 * f * t) + (voice === 'brass' ? 0.3 * Math.sin(TAU * 3 * f * t) : 0.12 * Math.sin(TAU * 3 * f * t))
      } else if (voice === 'bells') {
        env = Math.exp(-t * 4)
        v = Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 3.01 * t) * Math.exp(-t * 6)
      } else if (voice === 'guitar') {
        env = Math.exp(-t * 3)
        v = Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * 2 * f * t) * Math.exp(-t * 4) + 0.25 * Math.sin(TAU * 3 * f * t) * Math.exp(-t * 6)
      } else {
        env = Math.exp(-t * 2.2) * Math.min(1, t / 0.004)
        v = Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t) * Math.exp(-t * 3)
      }
      add(at + i, gain * env * v, pan)
    }
  }

  const v = row.voice
  if (v === 'kick') kick(0)
  else if (v === 'snare') snare(0)
  else if (v === 'clap') clap(0)
  else if (v === 'hat') hat(0, 0.5, row.duration > 0.25 ? 14 : 45)
  else if (v === 'perc') note(0, 300 + r() * 500, n, 0.5, 'bells')
  else if (v === '808') {
    const f = hz(key?.pc ?? 0, 1)
    for (let i = 0; i < n; i++) {
      const t = i / sr
      const drive = Math.tanh(1.8 * Math.sin(TAU * f * t))
      add(i, 0.75 * drive * Math.exp(-t * 1.4) * Math.min(1, t / 0.003))
    }
  } else if (v === 'riser' || v === 'noise') {
    let lp = 0
    for (let i = 0; i < n; i++) {
      const t = i / n
      lp += (noise() - lp) * (v === 'riser' ? 0.02 + t * 0.5 : 0.08)
      const crackle = v === 'noise' && r() < 0.0015 ? noise() * 0.6 : 0
      add(i, (v === 'riser' ? t * t * 0.6 : 0.12) * lp + crackle)
    }
  } else if (row.bpm) {
    const beat = (60 / row.bpm) * sr
    const beats = Math.round(row.duration * row.bpm / 60)
    if (v === 'boombap' || v === 'trapdrums') {
      for (let b = 0; b < beats; b++) {
        const at = Math.round(b * beat)
        const inBar = b % 4
        if (v === 'boombap') {
          if (inBar === 0 || (inBar === 2 && b % 8 !== 6)) kick(at)
          if (inBar === 2 && b % 8 === 6) kick(Math.round(at + beat * 0.5), 0.7)
          if (inBar === 1 || inBar === 3) snare(at)
          for (const h of [0, 0.56]) hat(Math.round(at + h * beat), 0.2)
        } else {
          if (inBar === 0) kick(at)
          if (inBar === 2 && b % 8 === 2) kick(Math.round(at + beat * 0.75), 0.8)
          if (inBar === 2) clap(at)
          for (let h = 0; h < 4; h++) hat(Math.round(at + (h * beat) / 4), h % 2 ? 0.12 : 0.2)
        }
      }
    } else if (v === 'bassline') {
      const root = key?.pc ?? 0
      const steps = [0, 0, 7, 5, 3, 3, 10, 7]
      for (let b = 0; b < beats; b++) {
        note(Math.round(b * beat), hz((root + steps[b % 8]) % 12, 2), Math.round(beat * 0.9), 0.5, 'keys')
      }
    } else {
      // A four-chord progression in the row's key, one chord a bar (two
      // per bar at trap tempos), voiced as triads over a root.
      const root = key?.pc ?? 0
      const minor = key?.mode === 'min'
      const prog = minor ? [0, 8, 3, 10] : [0, 7, 9, 5]
      const quality = minor ? ['min', 'maj', 'maj', 'maj'] : ['maj', 'maj', 'min', 'maj']
      const perChord = row.bpm > 120 ? 2 : 4
      const chords = Math.round(beats / perChord)
      for (let c = 0; c < chords; c++) {
        const pc = (root + prog[c % 4]) % 12
        const third = quality[c % 4] === 'min' ? 3 : 4
        const at = Math.round(c * perChord * beat)
        const len = Math.round(perChord * beat)
        if (v === 'keys' || v === 'guitar' || v === 'bells') {
          // Chopped: stabs on the beat, the way a chop is played.
          for (let s = 0; s < perChord; s++) {
            // Chops skip and push: each row drops a different few stabs and
            // lands some on the off-beat, so no two loops draw alike.
            if (c + s > 0 && r() < 0.28) continue
            const sAt = Math.round(at + s * beat + (r() < 0.25 ? beat * 0.5 : 0))
            const sLen = Math.round(beat * (v === 'bells' ? 0.5 : 0.95))
            for (const [iv, oct, pan] of [[0, 3, -0.2], [third, 4, 0.1], [7, 4, 0.25], [12, 4, -0.1]]) {
              note(sAt, hz((pc + iv) % 12, oct + Math.floor((pc + iv) / 12)), sLen, 0.16, v, pan)
            }
            if (v === 'bells' && s % 2 === 0) note(Math.round(sAt + beat * 0.5), hz((pc + 7) % 12, 5), sLen, 0.12, v, 0.3)
          }
        } else {
          for (const [iv, oct, pan] of [[0, 3, -0.3], [third, 4, 0.2], [7, 4, 0.3], [12, 4, -0.2]]) {
            note(at, hz((pc + iv) % 12, oct + Math.floor((pc + iv) / 12)), len, 0.14, v, pan)
          }
        }
      }
    }
  }
  return [L, R]
}

/** The row's waveform overview, as the backend stores it: 128 peaks, base64. */
function overview(row) {
  const [L, R] = synth(row, 3000)
  const cols = 128
  const span = L.length / cols
  const out = new Uint8Array(cols)
  let top = 0
  const peaks = new Float32Array(cols)
  for (let c = 0; c < cols; c++) {
    let p = 0
    for (let i = Math.floor(c * span); i < Math.min(L.length, Math.floor((c + 1) * span)); i++) {
      p = Math.max(p, Math.abs((L[i] + R[i]) / 2))
    }
    peaks[c] = p
    top = Math.max(top, p)
  }
  for (let c = 0; c < cols; c++) out[c] = top ? Math.round((peaks[c] / top) * 255) : 0
  return btoa(String.fromCharCode(...out))
}

function wav(channels, sr) {
  const frames = channels[0].length
  let peak = 0
  for (const ch of channels) for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(ch[i]))
  const gain = peak > 0.95 ? 0.95 / peak : 1
  const buffer = new ArrayBuffer(44 + frames * 4)
  const view = new DataView(buffer)
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + frames * 4, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 2, true)
  view.setUint32(24, sr, true)
  view.setUint32(28, sr * 4, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, frames * 4, true)
  let at = 44
  for (let i = 0; i < frames; i++) {
    for (const ch of channels) {
      view.setInt16(at, Math.max(-32768, Math.min(32767, Math.round(ch[i] * gain * 32767))), true)
      at += 2
    }
  }
  return buffer
}

/* ------------------------------------------------------------------ api */

export function install(params) {
  const mode = params.get('state') || 'library'
  const all = build()
  const byId = new Map(all.map((row) => [row.id, row]))
  const folders = [...PACKS.map((p) => `${ROOT}/${p.folder}`), DOWNLOADS]
  const events = []
  let library = mode === 'empty' || mode === 'scan' ? [] : all
  const favorites = new Set(
    all.filter((_, i) => i % 23 === 4 || i % 31 === 9).map((row) => row.id)
  )
  const tags = {}
  const tagSome = (match, tag, every) => {
    all.filter((row) => row.file.includes(match)).forEach((row, i) => {
      if (i % every === 0) tags[row.id] = [...(tags[row.id] || []), tag]
    })
  }
  tagSome('Soul_Chop', 'beat tape 3', 3)
  tagSome('Break_', 'hard hitters', 4)
  tagSome('Kick_Dusty', 'hard hitters', 3)
  tagSome('Rhodes', 'late night', 2)
  tagSome('808_Slide', 'use later', 3)

  const prefs = { output_base: '/Users/producer/Music/Organized Samples' }
  let scanning = null
  let lastRemoved = null
  let working = false // a duplicate check or clean-up is running
  let lastClean = null
  const identified = {}
  let token = mode === 'identify' && params.get('token') !== '0' ? 'demo' : ''
  if (mode === 'identify' && token) {
    const chop = all.find((row) => row.file.startsWith('DSC_Vox_Chop_02'))
    identified[chop.id] = { match: RECORDS.Vox_Chop_02.match, shift: 0, tried: [0], at: Date.now() / 1000 - 86400 * 3 }
  }

  // Audio is fetched from this made-up origin; the fetch wrapper below
  // answers it with a freshly synthesized WAV.
  const base = 'http://demo.audio/audio'
  const realFetch = window.fetch.bind(window)
  window.fetch = async (url, options) => {
    const text = String(url)
    if (!text.startsWith(base)) return realFetch(url, options)
    const path = new URL(text).searchParams.get('path')
    const row = byId.get(path)
    if (!row) return new Response('', { status: 404 })
    const sr = 44100
    return new Response(wav(synth(row, sr), sr), { headers: { 'Content-Type': 'audio/wav' } })
  }

  const strip = (row) => {
    const { voice, seed, ...rest } = row
    return rest
  }

  const inLibrary = (id) => library.some((row) => row.id === id)

  function userLayer(ids) {
    return {
      favorites: ids.filter((id) => favorites.has(id)),
      tags: Object.fromEntries(ids.filter((id) => tags[id]?.length).map((id) => [id, [...tags[id]]])),
      identified: Object.fromEntries(ids.filter((id) => identified[id]).map((id) => [id, identified[id]])),
    }
  }

  // Timed steps, so progress shows the way it does in the app.
  function steps(list, every, done) {
    const next = () => {
      if (!list.length) return done()
      list.shift()()
      setTimeout(next, every)
    }
    setTimeout(next, every)
  }

  // Each copy's prints were taken when its pack was built; the unchecked
  // pack's are handed over by Check, as if read from disk.
  function fingerprintsOf(row) {
    const original = all.find((x) => x.id === row.seed)
    const isExport = row.file.endsWith('.aif')
    return original ? fingerprint(isExport ? row.id : original.id, original.id) : fingerprint(row.id, row.id)
  }

  function absorb(keeper, copies) {
    const change = { favorite: false, tags: [], identified: false }
    if (!favorites.has(keeper) && copies.some((id) => favorites.has(id))) {
      favorites.add(keeper)
      change.favorite = true
    }
    const own = tags[keeper] || []
    for (const id of copies) {
      for (const t of tags[id] || []) {
        if (!own.includes(t)) {
          own.push(t)
          change.tags.push(t)
        }
      }
    }
    if (own.length) tags[keeper] = own
    const found = copies.map((id) => identified[id]).filter(Boolean)
    if (!identified[keeper] && found.length) {
      identified[keeper] = found.find((r) => r.match) || found[0]
      change.identified = true
    }
    return change
  }

  function unabsorb(keeper, change) {
    if (change.favorite) favorites.delete(keeper)
    if (change.tags.length && tags[keeper]) tags[keeper] = tags[keeper].filter((t) => !change.tags.includes(t))
    if (change.identified) delete identified[keeper]
  }

  // One lookup per pitch step, stopping at the first match, as identify.py
  // does; a one-shot under 1.5s fails the way AudD answers a clip too short.
  function lookup(path, list, triedBefore) {
    const row = byId.get(path)
    const name = Object.keys(RECORDS).find((k) => row.file.includes(k))
    const record = name ? RECORDS[name] : null
    const tried = []
    const finish = (shift) => {
      const at = Date.now() / 1000
      let result
      if (shift !== null) result = { match: record.match, shift, tried, at }
      else if (identified[path]?.match) result = { ...identified[path], checked_again: at }
      else {
        const all = [...new Set([...triedBefore, ...tried])].sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
        result = { match: null, shift: null, tried: all, at }
      }
      identified[path] = result
      events.push({ type: 'identify', path, state: 'done', result })
    }
    const next = () => {
      if (tried.length === list.length) return finish(null)
      const step = list[tried.length]
      events.push({ type: 'identify', path, state: 'working', step, of: list.length })
      tried.push(step)
      setTimeout(() => {
        if (row.type === 'One-Shot' && row.duration < 1.5) {
          events.push({ type: 'identify', path, state: 'error', error: 'This sample is too short to identify: a lookup needs a few seconds of audio.' })
        } else if (record && record.shift === step) finish(step)
        else next()
      }, tried.length === 1 ? 1400 : 700)
    }
    next()
  }

  function scan(rows, folder) {
    scanning = { rows: [...rows], done: 0, folder }
    events.push({ type: 'status', state: 'listing', folder })
    events.push({ type: 'start', total: rows.length, folder, reused: 0 })
  }

  setInterval(() => {
    if (!scanning) return
    const batch = scanning.rows.splice(0, 3)
    for (const row of batch) {
      scanning.done++
      library.push(row)
      events.push({ type: 'row', done: scanning.done, row: strip(row) })
    }
    if (!scanning.rows.length) {
      events.push({ type: 'summary', op: 'analyze', folder: scanning.folder, done: scanning.done, total: scanning.done, found: scanning.done, reused: 0, removed: 0, errors: 0, cancelled: false })
      events.push({ type: 'status', state: 'idle' })
      scanning = null
    }
  }, 120)

  if (mode === 'scan') scan(all.slice(0, 160), 'Night Shift Dark Trap Kit')

  window.__demoBoot = ({ filters, project, view, select, identify }) => {
    if (mode === 'dupes') {
      filters.scope = 'duplicates'
      const copy = all.find((row) => row.file.startsWith('NSK_Kick_04') && row.file.includes(' copy'))
      setTimeout(() => select(copy.id), 300)
      return
    }
    if (mode === 'identify') {
      const chop = all.find((row) => row.file.startsWith('DSC_Vox_Chop_02'))
      filters.search = 'vox_chop'
      setTimeout(() => {
        select(chop.id)
        setTimeout(identify, 200)
      }, 300)
      return
    }
    if (mode === 'tags') {
      filters.tags = ['beat tape 3']
      const tagged = all.find((row) => tags[row.id]?.includes('beat tape 3'))
      setTimeout(() => select(tagged.id), 300)
      return
    }
    if (mode !== 'browse') return
    project.bpm = 90
    project.key = keyId(parseKey('A minor'))
    project.matchKey = true
    project.matchTempo = true
    filters.keys = ['9m', '2m', '4m', '0']
    filters.type = 'Loop'
    filters.instruments = ['Keys/Keys', 'Guitar/Guitar']
    view.sortKey = 'fit'
    view.sortDir = 1
    const pick = params.get('pick') || 'Soul_Chop_10'
    const first = all.find((row) => row.file.includes(pick))
    setTimeout(() => select(first.id), 300)
  }

  window.pywebview = {
    api: {
      get_state: async () => ({
        busy: Boolean(scanning) || working,
        audio_base: base,
        audio_token: 'demo',
        library_url: null,
        native_drag: false,
        identify: { configured: Boolean(token), token_url: 'https://dashboard.audd.io/' },
      }),
      get_library: async () => ({
        samples: library.map(strip),
        folders: library.length ? folders : [],
        favorites: [...favorites],
        tags,
        identified,
        prefs,
      }),
      poll_events: async () => events.splice(0),
      add_folder: async () => {
        const rows = all.filter((row) => !library.includes(row)).slice(0, 60)
        if (!rows.length) return { ok: false, cancelled: true }
        scan(rows, rows[0].path.split('/')[4])
        return { ok: true, folder: `${ROOT}/${rows[0].path.split('/')[4]}`, folders }
      },
      rescan_folder: async (folder) => {
        events.push({ type: 'summary', op: 'analyze', folder: folder.split('/').pop(), done: 0, total: 0, found: 12, reused: 12, removed: 0, errors: 0, cancelled: false })
        return { ok: true }
      },
      remove_folder: async (folder) => {
        const gone = library.filter((row) => row.id.startsWith(folder))
        library = library.filter((row) => !row.id.startsWith(folder))
        lastRemoved = { folder, at: folders.indexOf(folder), rows: gone }
        folders.splice(lastRemoved.at, 1)
        return { ok: true, removed: gone.map((row) => row.id), folders: [...folders] }
      },
      undo_remove_folder: async () => {
        if (!lastRemoved) return { ok: false, error: 'There is no removed folder to put back.' }
        const { folder, at, rows } = lastRemoved
        lastRemoved = null
        library.push(...rows)
        folders.splice(at, 0, folder)
        const ids = rows.map((row) => row.id)
        return {
          ok: true,
          folders: [...folders],
          samples: rows.map(strip),
          favorites: ids.filter((id) => favorites.has(id)),
          tags: Object.fromEntries(ids.filter((id) => tags[id]?.length).map((id) => [id, tags[id]])),
        }
      },
      cancel_analysis: async () => {
        if (scanning) scanning.rows = []
        return true
      },
      select_output_folder: async () => prefs.output_base,
      open_output_folder: async () => true,
      start_copy: async (paths) => {
        const total = paths ? paths.length : library.length
        events.push({ type: 'start', total }, { type: 'status', state: 'copying' })
        setTimeout(() => {
          events.push({ type: 'summary', op: 'copy', copied: total, failed: 0, total, cancelled: false })
          events.push({ type: 'status', state: 'idle' })
        }, 1200)
        return { ok: true, total }
      },
      set_favorite: async (ids, on) => {
        ids.forEach((id) => (on ? favorites.add(id) : favorites.delete(id)))
        return true
      },
      add_tag: async (ids, tag) => {
        const t = tag.trim().toLowerCase()
        const out = {}
        for (const id of ids) {
          tags[id] = [...new Set([...(tags[id] || []), t])]
          out[id] = tags[id]
        }
        return out
      },
      remove_tag: async (ids, tag) => {
        const out = {}
        for (const id of ids) {
          tags[id] = (tags[id] || []).filter((x) => x !== tag)
          out[id] = tags[id]
        }
        return out
      },
      set_prefs: async (patch) => Object.assign(prefs, patch) && true,
      reveal_file: async () => true,
      arm_drag: async () => false,
      disarm_drag: async () => true,
      write_render: async (name) => `/Users/producer/Library/Application Support/Auxiox Northstar/Synced Renders/${name}`,

      check_duplicates: async () => {
        if (scanning || working) return { ok: false, error: 'Already working — wait for the current scan or copy.' }
        const rows = library.filter((row) => !row.fh)
        if (!rows.length) return { ok: true, total: 0 }
        working = true
        events.push({ type: 'status', state: 'checking', folder: 'your library' }, { type: 'start', total: rows.length })
        let done = 0
        const batches = []
        for (let i = 0; i < rows.length; i += 4) {
          batches.push(() => {
            for (const row of rows.slice(i, i + 4)) {
              Object.assign(row, fingerprintsOf(row))
              events.push({ type: 'fingerprinted', done: ++done, row: strip(row) })
            }
          })
        }
        steps(batches, 140, () => {
          working = false
          events.push({ type: 'summary', op: 'check', checked: rows.length, total: rows.length, errors: 0, cancelled: false })
          events.push({ type: 'status', state: 'idle' })
        })
        return { ok: true, total: rows.length }
      },
      clean_duplicates: async (plan) => {
        if (scanning || working) return { ok: false, error: 'Already working — wait for the current scan or copy.' }
        const kept = new Set(plan.map((p) => p.keep))
        const seen = new Set()
        const groups = []
        let skipped = 0
        for (const item of plan) {
          const keeper = byId.get(item.keep)
          if (!keeper || !inLibrary(keeper.id)) {
            skipped += item.remove.length
            continue
          }
          const copies = []
          for (const id of item.remove) {
            const row = byId.get(id)
            const same = row && ((row.ah && row.ah === keeper.ah) || (row.fh && row.fh === keeper.fh))
            if (same && inLibrary(id) && !kept.has(id) && !seen.has(id)) {
              copies.push(row)
              seen.add(id)
            } else skipped++
          }
          if (copies.length) groups.push([keeper.id, copies])
        }
        const total = groups.reduce((n, [, c]) => n + c.length, 0)
        if (!total) return { ok: false, error: 'Nothing was moved: those copies changed or went missing since they were checked. Rescan the folder and try again.' }
        working = true
        events.push({ type: 'status', state: 'cleaning' }, { type: 'start', total })
        const moved = []
        const changes = []
        let done = 0
        const work = groups.map(([keeper, copies]) => () => {
          for (const row of copies) {
            moved.push({ row, keep: keeper })
            events.push({ type: 'progress', done: ++done })
          }
          changes.push([keeper, absorb(keeper, copies.map((row) => row.id))])
        })
        steps(work, 60, () => {
          const gone = new Set(moved.map((m) => m.row.id))
          library = library.filter((row) => !gone.has(row.id))
          lastClean = { moved, changes }
          working = false
          events.push({ type: 'removed', paths: [...gone] })
          events.push({ type: 'summary', op: 'clean', moved: moved.length, failed: 0, skipped, total, ...userLayer(changes.map(([k]) => k)) })
          for (const m of moved) events.push({ type: 'log', message: `Moved to the Trash: ${m.row.id} (kept ${m.keep})` })
          events.push({ type: 'status', state: 'idle' })
        })
        return { ok: true, total, skipped }
      },
      undo_clean: async () => {
        if (!lastClean) return { ok: false, error: 'There is no clean-up to undo.' }
        const { moved, changes } = lastClean
        lastClean = null
        library.push(...moved.map((m) => m.row))
        for (const [keeper, change] of changes) unabsorb(keeper, change)
        const keepers = changes.map(([k]) => k)
        const ids = [...moved.map((m) => m.row.id), ...keepers]
        return { ok: true, samples: moved.map((m) => strip(m.row)), failed: 0, ...userLayer(ids), keepers }
      },

      identify_status: async () => ({ configured: Boolean(token), token_url: 'https://dashboard.audd.io/' }),
      set_identify_token: async (value) => {
        token = String(value || '').trim()
        return { configured: Boolean(token), token_url: 'https://dashboard.audd.io/' }
      },
      identify_sample: async (path, pitched = false) => {
        if (!byId.get(path)) return { ok: false, error: 'That sample is no longer on disk.' }
        if (!token) return { ok: false, error: 'Add your AudD token first.', needs_token: true }
        const previous = identified[path] || {}
        let triedBefore = previous.match ? [] : previous.tried || []
        let list = (pitched ? PITCH_STEPS : [0]).filter((s) => !triedBefore.includes(s))
        if (!list.length) {
          list = pitched ? [...PITCH_STEPS] : [0]
          triedBefore = []
        }
        setTimeout(() => lookup(path, list, triedBefore), 50)
        return { ok: true, lookups: list.length }
      },
    },
  }
}

/* ------------------------------------------------------------- identify */

const PITCH_STEPS = [0, -1, 1, -2, 2, -3, 3, -4, 4]

// Invented records, so the demo never names a real song or its owners. The
// ISRCs use ZZ, the code no country holds; the links go to example.com.
const LINKS = { song: 'https://example.com/song', apple_music: 'https://example.com/apple-music', spotify: 'https://example.com/spotify' }

const RECORDS = {
  Vox_Chop_02: {
    shift: 0,
    match: {
      title: 'Paper Lanterns', artist: 'The Marigold Session', album: 'Low Light Hours', label: 'Example Records',
      year: 1974, writers: 'R. Example, J. Placeholder', isrc: 'ZZ-DEM-74-00012', timecode: '01:12', links: LINKS,
    },
  },
  Choir_Phrase_03: {
    shift: -2,
    match: {
      title: 'Hold the River', artist: 'Sister Juniper & The Fieldstones', album: 'Hold the River', label: 'Sample Street Music',
      year: 1969, writers: 'M. Fictional', isrc: 'ZZ-DEM-69-00031', timecode: '00:47', links: LINKS,
    },
  },
}


