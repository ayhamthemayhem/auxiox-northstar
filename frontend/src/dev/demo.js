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
      rows.push(row)
    }
  }
  return rows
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
  const r = rng(hashText(row.id))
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
  const folders = PACKS.map((p) => `${ROOT}/${p.folder}`)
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
    const { voice, ...rest } = row
    return rest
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

  window.__demoBoot = ({ filters, project, view, select }) => {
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
        busy: Boolean(scanning),
        audio_base: base,
        audio_token: 'demo',
        library_url: null,
        native_drag: false,
      }),
      get_library: async () => ({
        samples: library.map(strip),
        folders: library.length ? folders : [],
        favorites: [...favorites],
        tags,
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
    },
  }
}

