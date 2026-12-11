/**
 * keys.js
 *
 * Musical keys as the wheel, the filters and the sync engine see them.
 *
 * Essentia reports keys as "F# Minor" or "Eb Major". Everything here works on
 * a pitch class (0 = C) plus a mode, and spells keys back the way the circle
 * of fifths does: F♯ major, but D♭ major rather than C♯, and the minor keys
 * by their own conventional spelling (C♯ minor, E♭ minor).
 *
 * A key's id is its pitch class with an "m" for minor: "9m" is A minor,
 * "0" is C major. Ids are what filters and preferences store.
 */

const NOTE_PC = {
  C: 0, 'B#': 0, 'C#': 1, DB: 1, D: 2, 'D#': 3, EB: 3, E: 4, FB: 4, 'E#': 5, F: 5,
  'F#': 6, GB: 6, G: 7, 'G#': 8, AB: 8, A: 9, 'A#': 10, BB: 10, B: 11, CB: 11,
}

/** The circle of fifths clockwise from the top, as pitch classes. */
export const MAJOR_RING = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5]
/** Each major's relative minor sits directly inside it on the wheel. */
export const MINOR_RING = MAJOR_RING.map((pc) => (pc + 9) % 12)

const MAJOR_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
const MINOR_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B']

/** "F# Minor" / "Eb major" / "Am" -> { pc, mode } or null. */
export function parseKey(text) {
  if (!text) return null
  const match = /^\s*([A-Ga-g])\s*([#b♯♭]?)\s*(.*)$/.exec(String(text))
  if (!match) return null
  const accidental = match[2] === '♯' ? '#' : match[2] === '♭' ? 'B' : match[2].toUpperCase()
  const pc = NOTE_PC[match[1].toUpperCase() + accidental]
  if (pc === undefined) return null
  const rest = match[3].trim().toLowerCase()
  const mode = rest.startsWith('min') || rest === 'm' ? 'min' : 'maj'
  return { pc, mode }
}

export function keyId(key) {
  return key ? `${key.pc}${key.mode === 'min' ? 'm' : ''}` : null
}

export function fromId(id) {
  if (id === null || id === undefined || id === 'none') return null
  const text = String(id)
  const minor = text.endsWith('m')
  const pc = Number.parseInt(minor ? text.slice(0, -1) : text, 10)
  if (!Number.isInteger(pc) || pc < 0 || pc > 11) return null
  return { pc, mode: minor ? 'min' : 'maj' }
}

function note(key) {
  return (key.mode === 'min' ? MINOR_NAMES : MAJOR_NAMES)[key.pc]
}

/** "A min" for tables and tokens; "A minor" when there is room to spell it. */
export function keyName(key, long = false) {
  if (!key) return ''
  return `${note(key)} ${key.mode === 'min' ? (long ? 'minor' : 'min') : long ? 'major' : 'maj'}`
}

/** The wheel's compact spelling: "Am", "F♯", "E♭m". */
export function keyLabel(key) {
  return key ? `${note(key)}${key.mode === 'min' ? 'm' : ''}` : ''
}

/** Position on its ring, 0 at the top, clockwise. */
export function ringIndex(key) {
  return (key.mode === 'min' ? MINOR_RING : MAJOR_RING).indexOf(key.pc)
}

/** The Camelot code DJs and producers mix by: C major is 8B, A minor 8A. */
export function camelot(key) {
  if (!key) return ''
  return `${((ringIndex(key) + 7) % 12) + 1}${key.mode === 'min' ? 'A' : 'B'}`
}

/**
 * The Camelot wheel's own colours, the ones Mixed In Key and the DJ tools
 * after it print: a rainbow round the dial from 1 (aqua) to 12 (cyan), each
 * minor (A) a paler tint of its relative major (B). They are a standard, so
 * they are the same in both themes; the light theme rims them instead.
 */
const CAMELOT_COLORS = {
  '1A': '#56f1da', '1B': '#01edca',
  '2A': '#7df2aa', '2B': '#3cee81',
  '3A': '#aef589', '3B': '#86f24f',
  '4A': '#e8daa1', '4B': '#dfca73',
  '5A': '#febfa7', '5B': '#ffa07c',
  '6A': '#fdafb7', '6B': '#ff8894',
  '7A': '#fdaacc', '7B': '#ff81b4',
  '8A': '#f2abe4', '8B': '#ee82d9',
  '9A': '#ddb4fd', '9B': '#ce8fff',
  '10A': '#becdfd', '10B': '#9fb6ff',
  '11A': '#8ee4f9', '11B': '#56d9f9',
  '12A': '#55f0f0', '12B': '#00ebeb',
}

/** A key's Camelot colour as a hex string, or null for no key. */
export function keyColor(key) {
  return key ? CAMELOT_COLORS[camelot(key)] : null
}

/** A sort position that walks the Camelot wheel: 1A, 1B, 2A, 2B ... */
export function camelotOrder(key) {
  if (!key) return Infinity
  return (((ringIndex(key) + 7) % 12) + 1) * 2 + (key.mode === 'min' ? 0 : 1)
}

/**
 * Keys that mix cleanly with `key`: itself, its neighbours a fifth either
 * side, and its relative major or minor. The rule every DJ wheel teaches.
 */
export function compatibleIds(key) {
  if (!key) return []
  const i = ringIndex(key)
  const ring = key.mode === 'min' ? MINOR_RING : MAJOR_RING
  const other = key.mode === 'min' ? MAJOR_RING : MINOR_RING
  const otherMode = key.mode === 'min' ? 'maj' : 'min'
  return [
    keyId(key),
    keyId({ pc: ring[(i + 11) % 12], mode: key.mode }),
    keyId({ pc: ring[(i + 1) % 12], mode: key.mode }),
    keyId({ pc: other[i], mode: otherMode }),
  ]
}

/**
 * Semitones to move a sample in `from` so it sits in `to`, in -5..+6.
 * Across modes the relative key is the target, since A minor and C major
 * share every note: an A minor loop in a C major beat needs no shift at all.
 */
export function semitoneShift(from, to) {
  if (!from || !to) return 0
  let source = from.pc
  if (from.mode !== to.mode) source = from.mode === 'min' ? (from.pc + 3) % 12 : (from.pc + 9) % 12
  let shift = (((to.pc - source) % 12) + 12) % 12
  if (shift > 6) shift -= 12
  return shift
}

/**
 * The tempo a loop most plausibly shares with a project, allowing for half-
 * and double-time: a 140 BPM trap loop belongs in a 70 BPM session as is.
 */
export function nearestTempo(bpm, target) {
  if (!bpm || !target) return bpm
  let best = bpm
  for (const candidate of [bpm / 2, bpm, bpm * 2]) {
    if (Math.abs(Math.log(candidate / target)) < Math.abs(Math.log(best / target))) best = candidate
  }
  return best
}

/** Every key, majors first, in wheel order. */
export const ALL_KEYS = [
  ...MAJOR_RING.map((pc) => ({ pc, mode: 'maj' })),
  ...MINOR_RING.map((pc) => ({ pc, mode: 'min' })),
]

/** "+3", "−2", "0": a signed semitone count with a real minus sign. */
export function signed(n) {
  if (!n) return '0'
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`
}
