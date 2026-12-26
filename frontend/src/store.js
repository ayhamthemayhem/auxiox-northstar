/**
 * store.js
 *
 * The library as the interface sees it: every sample, the producer's
 * favorites and tags, the filters over them, the project they are making a
 * beat in, and how the list is sorted.
 *
 * Samples are plain frozen-in-place objects (markRaw) in a shallowRef. A
 * library is thousands of rows that never change field by field -- a rescan
 * replaces a row whole -- so deep reactivity would cost memory and time and
 * buy nothing. Mutations replace the array or call triggerRef.
 */

import { computed, markRaw, reactive, shallowRef, triggerRef } from 'vue'
import {
  camelotOrder,
  compatibleIds,
  fromId,
  keyId,
  keyName,
  nearestTempo,
  parseKey,
  semitoneShift,
} from './keys'

/* ---------------------------------------------------------------- library */

export const samples = shallowRef([])
export const favorites = shallowRef(new Set())
/** id -> the producer's own tags, in the order they were added. */
export const customTags = shallowRef(new Map())
/** id -> the last song lookup for it (identify.py), match or not. */
export const identified = shallowRef(new Map())
export const folders = shallowRef([])

let index = new Map() // id -> position in samples.value

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const NONE = []

/** A row's identity: the file's full path. */
export function fullPath(row) {
  if (row.id) return row.id
  const sep = row.path.includes('\\') && !row.path.includes('/') ? '\\' : '/'
  return row.path.endsWith(sep) ? row.path + row.file : row.path + sep + row.file
}

function enrich(row) {
  const key = parseKey(row.key)
  const family = row.family || 'Unknown'
  const instrument = row.instrument || 'Unknown'
  return markRaw({
    id: fullPath(row),
    file: row.file,
    path: row.path,
    type: row.type === 'Loop' ? 'Loop' : 'One-Shot',
    family,
    instrument,
    inst: `${family}/${instrument}`,
    ai: Boolean(row.ai),
    bpm: row.bpm || null,
    key,
    kid: keyId(key),
    duration: row.duration || 0,
    peaks: row.peaks || '',
    autoTags: row.auto_tags || NONE,
    added: row.added || 0,
    // Fingerprints (dupes.py): equal `ah` is the same sample, equal `fh`
    // also the same file. Absent on samples not checked yet.
    fh: row.fh || null,
    ah: row.ah || null,
    text: `${row.file} ${row.path} ${instrument} ${family}`.toLowerCase(),
  })
}

function reindex() {
  index = new Map(samples.value.map((s, i) => [s.id, i]))
}

/** Replace everything with a saved library snapshot. */
export function setLibrary(snapshot) {
  samples.value = (snapshot.samples || []).map(enrich)
  reindex()
  favorites.value = new Set(snapshot.favorites || [])
  customTags.value = new Map(Object.entries(snapshot.tags || {}))
  identified.value = new Map(Object.entries(snapshot.identified || {}))
  folders.value = snapshot.folders || []
}

/** Add or replace rows as a scan reports them. */
export function upsert(rows) {
  const list = samples.value
  for (const row of rows) {
    const sample = enrich(row)
    const at = index.get(sample.id)
    if (at === undefined) {
      index.set(sample.id, list.length)
      list.push(sample)
    } else {
      list[at] = sample
    }
  }
  triggerRef(samples)
}

export function removeIds(ids) {
  const gone = new Set(ids)
  samples.value = samples.value.filter((s) => !gone.has(s.id))
  reindex()
  if ([...gone].some((id) => favorites.value.has(id))) {
    favorites.value = new Set([...favorites.value].filter((id) => !gone.has(id)))
  }
  const tags = customTags.value
  if ([...gone].some((id) => tags.has(id))) {
    customTags.value = new Map([...tags].filter(([id]) => !gone.has(id)))
  }
  if ([...gone].some((id) => identified.value.has(id))) {
    identified.value = new Map([...identified.value].filter(([id]) => !gone.has(id)))
  }
}

export function sampleById(id) {
  const at = index.get(id)
  return at === undefined ? null : samples.value[at]
}

/** Custom tags first (the producer's words), then the folder-derived ones. */
export function tagsOf(sample) {
  const own = customTags.value.get(sample.id) || NONE
  if (!own.length) return sample.autoTags
  if (!sample.autoTags.length) return own
  return [...own, ...sample.autoTags.filter((t) => !own.includes(t))]
}

export function setFavorite(ids, on) {
  const next = new Set(favorites.value)
  for (const id of ids) on ? next.add(id) : next.delete(id)
  favorites.value = next
}

/** Apply { id: lookup } as returned by the backend; null forgets one. */
export function applyIdentified(changed) {
  const entries = Object.entries(changed || {})
  if (!entries.length) return
  const next = new Map(identified.value)
  for (const [id, result] of entries) {
    if (result) next.set(id, result)
    else next.delete(id)
  }
  identified.value = next
}

/** Apply { id: [tags] } as returned by the backend. */
export function applyTags(changed) {
  const next = new Map(customTags.value)
  for (const [id, tags] of Object.entries(changed || {})) {
    if (tags.length) next.set(id, tags)
    else next.delete(id)
  }
  customTags.value = next
}

/** Every custom tag in the library, most used first. */
export const allCustomTags = computed(() => {
  const counts = new Map()
  for (const tags of customTags.value.values()) {
    for (const t of tags) counts.set(t, (counts.get(t) || 0) + 1)
  }
  return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || collator.compare(a, b))
})

/** The family/instrument tree the rail lists, from the whole library. */
const FAMILY_ORDER = [
  'Drums', 'Bass', 'Vocals', 'Keys', 'Synth', 'Guitar', 'Strings',
  'Brass & Winds', 'Melodic', 'FX', 'Unknown',
]

export const families = computed(() => {
  const tree = new Map()
  for (const s of samples.value) {
    if (!tree.has(s.family)) tree.set(s.family, new Map())
    const items = tree.get(s.family)
    items.set(s.inst, s.instrument)
  }
  const rank = (f) => {
    const i = FAMILY_ORDER.indexOf(f)
    return i === -1 ? FAMILY_ORDER.length - 1 : i
  }
  return [...tree.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || collator.compare(a, b))
    .map(([family, items]) => ({
      family,
      // The family's own name as an instrument ("Drums/Drums") is the
      // catch-all for loops that are a bit of everything; it sorts last.
      instruments: [...items.entries()]
        .map(([id, name]) => ({ id, name, general: name === family }))
        .sort((a, b) => a.general - b.general || collator.compare(a.name, b.name)),
    }))
})

/* ------------------------------------------------------------- duplicates */

/**
 * Samples that are the same sample, in groups: identical files, or the same
 * audio in another wrapper (a FLAC of a WAV). Exact matches only -- the same
 * rule the backend checks again before it moves anything (dupes.py).
 *
 *  list      the groups, each { key, kind: 'file' | 'audio', members }
 *  of        sample id -> its group
 *  copies    how many files the library could do without
 *  unchecked samples analyzed before the app took fingerprints
 */
export const dupes = computed(() => {
  const byAudio = new Map()
  let unchecked = 0
  for (const s of samples.value) {
    const print = s.ah || s.fh
    if (!print) {
      unchecked++
      continue
    }
    const members = byAudio.get(print)
    if (members) members.push(s)
    else byAudio.set(print, [s])
  }
  const list = []
  const of = new Map()
  let copies = 0
  for (const members of byAudio.values()) {
    if (members.length < 2) continue
    // The smallest path names the group, so its key survives a rescan.
    let key = members[0].id
    for (const m of members) if (m.id < key) key = m.id
    const group = { key, kind: members.every((m) => m.fh === members[0].fh) ? 'file' : 'audio', members }
    list.push(group)
    for (const m of members) of.set(m.id, group)
    copies += members.length - 1
  }
  return { list, of, copies, unchecked }
})

/** group key -> the id the producer chose to keep, overriding keeperOf. */
export const keepers = shallowRef(new Map())

export function chooseKeeper(group, id) {
  const next = new Map(keepers.value)
  next.set(group.key, id)
  keepers.value = next
}

// "Loop copy.wav", "Loop copy 2.wav", "Kick (1).wav": names a file manager
// gives a duplicate, which are never the one to keep.
const COPY_NAME = /(?:[\s_-]copy(?:[\s_-]?\d+)?|\s\(\d+\))$/i

function stem(file) {
  const dot = file.lastIndexOf('.')
  return dot > 0 ? file.slice(0, dot) : file
}

/**
 * The copy to keep: the producer's choice, else the one that looks like the
 * original. In order: not named like a copy; carrying the producer's own
 * work (a favorite, tags, a song lookup); in the library folder added first;
 * the shortest path; the one added first.
 */
export function keeperOf(group) {
  const chosen = keepers.value.get(group.key)
  if (chosen && group.members.some((m) => m.id === chosen)) return group.members.find((m) => m.id === chosen)
  const roots = folders.value
  const rootRank = (s) => {
    const i = roots.findIndex((f) => s.id.startsWith(f))
    return i === -1 ? roots.length : i
  }
  const touched = (s) =>
    favorites.value.has(s.id) || Boolean(customTags.value.get(s.id)?.length) || identified.value.has(s.id)
  const rank = (s) => [COPY_NAME.test(stem(s.file)) ? 1 : 0, touched(s) ? 0 : 1, rootRank(s), s.id.split('/').length, s.added]
  let best = group.members[0]
  let bestRank = rank(best)
  for (const m of group.members.slice(1)) {
    const r = rank(m)
    for (let i = 0; i < r.length; i++) {
      if (r[i] === bestRank[i]) continue
      if (r[i] < bestRank[i]) {
        best = m
        bestRank = r
      }
      break
    }
  }
  return best
}

/** Groups opened in the list, by key. */
export const expanded = shallowRef(new Set())

export function toggleExpanded(group) {
  const next = new Set(expanded.value)
  if (next.has(group.key)) next.delete(group.key)
  else next.add(group.key)
  expanded.value = next
}

/* ---------------------------------------------------------------- filters */

export const BPM_MIN = 50
export const BPM_MAX = 200
export const BPM_STEP = 2
export const BPM_BINS = (BPM_MAX - BPM_MIN) / BPM_STEP

export const filters = reactive({
  scope: 'all', // 'all' | 'favorites' | 'duplicates'
  type: 'all', // 'all' | 'Loop' | 'One-Shot'
  keys: [], // key ids, and 'none' for samples without a key
  bpmMin: null,
  bpmMax: null,
  halfDouble: true, // a 90 BPM range also finds 45 and 180
  instruments: [], // 'Family/Instrument'
  aiOnly: false,
  tags: [],
  tagMode: 'any', // 'any' | 'all'
  search: '',
})

export const project = reactive({
  bpm: null,
  key: null, // key id
  matchTempo: false,
  matchKey: false,
})

export const view = reactive({
  sortKey: 'added',
  sortDir: -1,
  seed: 1, // the shuffle order; a new seed is a new shuffle
  fold: true, // copies of a sample sit folded under one row
})

export function clearFilters() {
  filters.type = 'all'
  filters.keys = []
  filters.bpmMin = null
  filters.bpmMax = null
  filters.instruments = []
  filters.aiOnly = false
  filters.tags = []
  filters.search = ''
}

export function bpmBin(bpm) {
  return Math.min(BPM_BINS - 1, Math.max(0, Math.floor((bpm - BPM_MIN) / BPM_STEP)))
}

function bpmIn(bpm, lo, hi, halfDouble) {
  if (!bpm) return false
  const low = lo ?? 0
  const high = hi ?? Infinity
  if (bpm >= low && bpm <= high) return true
  if (!halfDouble) return false
  return (bpm * 2 >= low && bpm * 2 <= high) || (bpm / 2 >= low && bpm / 2 <= high)
}

const BIT = { scope: 1, type: 2, key: 4, bpm: 8, inst: 16, tag: 32, search: 64 }

/**
 * One pass over the library that yields the visible rows and, for every
 * facet, the counts it would show with every *other* filter applied -- the
 * standard faceted-search contract, so a count always says what clicking
 * that value would leave you with.
 */
export const facets = computed(() => {
  const f = filters
  const fav = favorites.value
  const dupeOf = dupes.value.of
  const keySet = f.keys.length ? new Set(f.keys) : null
  const instSet = f.instruments.length ? new Set(f.instruments) : null
  const tagSel = f.tags
  const bpmActive = f.bpmMin !== null || f.bpmMax !== null
  const terms = f.search.trim().toLowerCase().split(/\s+/).filter(Boolean)

  const visible = []
  const typeCounts = { all: 0, Loop: 0, 'One-Shot': 0 }
  const keyCounts = new Map()
  let keyless = 0
  const bpmHist = new Uint32Array(BPM_BINS)
  const instCounts = new Map()
  const familyCounts = new Map()
  let aiCount = 0
  const tagCounts = new Map()

  for (const s of samples.value) {
    const tags = tagsOf(s)
    let mask = 0
    if (f.scope === 'favorites' && !fav.has(s.id)) mask |= BIT.scope
    if (f.scope === 'duplicates' && !dupeOf.has(s.id)) mask |= BIT.scope
    if (f.type !== 'all' && s.type !== f.type) mask |= BIT.type
    if (keySet && !(s.kid ? keySet.has(s.kid) : keySet.has('none'))) mask |= BIT.key
    if (bpmActive && !bpmIn(s.bpm, f.bpmMin, f.bpmMax, f.halfDouble)) mask |= BIT.bpm
    if ((instSet && !instSet.has(s.inst)) || (f.aiOnly && !s.ai)) mask |= BIT.inst
    if (tagSel.length) {
      const hit = f.tagMode === 'all'
        ? tagSel.every((t) => tags.includes(t))
        : tagSel.some((t) => tags.includes(t))
      if (!hit) mask |= BIT.tag
    }
    if (terms.length) {
      const hay = tags.length ? `${s.text} ${tags.join(' ')}` : s.text
      if (!terms.every((t) => hay.includes(t))) mask |= BIT.search
    }

    if (!mask) visible.push(s)
    if (!(mask & ~BIT.type)) {
      typeCounts.all++
      typeCounts[s.type]++
    }
    if (!(mask & ~BIT.key)) {
      if (s.kid) keyCounts.set(s.kid, (keyCounts.get(s.kid) || 0) + 1)
      else keyless++
    }
    if (!(mask & ~BIT.bpm) && s.bpm) bpmHist[bpmBin(s.bpm)]++
    if (!(mask & ~BIT.inst)) {
      instCounts.set(s.inst, (instCounts.get(s.inst) || 0) + 1)
      familyCounts.set(s.family, (familyCounts.get(s.family) || 0) + 1)
      if (s.ai) aiCount++
    }
    if (!(mask & ~BIT.tag)) {
      for (const t of tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1)
    }
  }

  return { visible, typeCounts, keyCounts, keyless, bpmHist, instCounts, familyCounts, aiCount, tagCounts }
})

/** True when anything narrows the list beyond the library scope. */
export const filtered = computed(
  () =>
    filters.type !== 'all' ||
    filters.keys.length > 0 ||
    filters.bpmMin !== null ||
    filters.bpmMax !== null ||
    filters.instruments.length > 0 ||
    filters.aiOnly ||
    filters.tags.length > 0 ||
    filters.search.trim() !== ''
)

/* ------------------------------------------------------------------- sync */

/**
 * How a sample would sound in the project, and what it takes to get there.
 *
 *  rate   the source node's playbackRate -- the pitch change
 *  scale  how much longer the played buffer is than the original
 *
 * Loops keep their tempo through a pitch change (stretched by pitch/tempo,
 * then sped up by pitch). One-shots are pitched the way a sampler pitches a
 * pad: by rate alone, so a kick tuned up a tone is also a hair shorter --
 * which is what a producer expects from an MPC, and needs no stretching.
 */
export function syncPlan(sample) {
  let tempo = 1
  let shift = 0
  let landing = null
  let mixes = false
  let effective = null
  if (project.matchTempo && project.bpm && sample?.type === 'Loop' && sample.bpm) {
    effective = nearestTempo(sample.bpm, project.bpm)
    tempo = project.bpm / effective
    if (Math.abs(tempo - 1) < 0.002) tempo = 1
  }
  if (project.matchKey) ({ shift, landing, mixes } = keyMatch(sample))
  const pitch = 2 ** (shift / 12)
  const loop = sample?.type === 'Loop'
  return {
    tempo,
    shift,
    landing, // the key the sample sounds in once shifted
    mixes, // its own key already mixes with the project key
    effective,
    rate: pitch,
    scale: loop ? pitch / tempo : 1,
    active: tempo !== 1 || shift !== 0,
  }
}

/**
 * Where Match key moves a sample. A key that already mixes with the project
 * key -- the same key, its relative, a fifth either side, the keys the wheel
 * marks -- plays as recorded: the producer picked it because it mixes, and
 * pitching a Dm loop down a fourth to sit in Am would only add artifacts.
 * Any other key moves the shortest way to one that does, favouring the
 * project key and its relative on a tie.
 */
export function keyMatch(sample) {
  const target = fromId(project.key)
  if (!target || !sample?.key) return { shift: 0, landing: null, mixes: false }
  const [self, below, above, relative] = compatibleIds(target)
  if ([self, below, above, relative].includes(sample.kid)) return { shift: 0, landing: sample.key, mixes: true }
  let shift = null
  for (const id of [self, relative, below, above]) {
    const s = semitoneShift(sample.key, fromId(id))
    if (shift === null || Math.abs(s) < Math.abs(shift)) shift = s
  }
  return { shift, landing: { pc: (sample.key.pc + shift + 12) % 12, mode: sample.key.mode }, mixes: false }
}

/**
 * How well a sample sits in the project as it is: 0 is a perfect fit. Keys
 * that mix cleanly (same, relative, a fifth away) cost nothing; anything else
 * costs the transposition Match key would give it. Tempo costs its stretch,
 * with half and double time counted as a match.
 */
export function fitScore(sample) {
  let score = 0
  if (project.key && sample.key) {
    const { shift, mixes } = keyMatch(sample)
    if (!mixes) score += 1 + Math.abs(shift) * (project.matchKey ? 0.4 : 1)
  }
  if (project.bpm && sample.bpm && sample.type === 'Loop') {
    const stretch = Math.abs(Math.log(project.bpm / nearestTempo(sample.bpm, project.bpm)))
    score += stretch * (project.matchTempo ? 20 : 60)
  }
  return score
}

/* ---------------------------------------------------------------- sorting */

export const SORTS = [
  { id: 'added', label: 'Recently added', dir: -1 },
  { id: 'file', label: 'Name', dir: 1 },
  { id: 'bpm', label: 'BPM', dir: 1 },
  { id: 'key', label: 'Key (Camelot)', dir: 1 },
  { id: 'duration', label: 'Length', dir: 1 },
  { id: 'instrument', label: 'Instrument', dir: 1 },
  { id: 'type', label: 'Type', dir: 1 },
  { id: 'fit', label: 'Best fit for project', dir: 1, needsProject: true },
  { id: 'random', label: 'Shuffle', dir: 1 },
]

function hash(text, seed) {
  let h = seed ^ 0x9e3779b9
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x5bd1e995)
  return (h ^ (h >>> 15)) >>> 0
}

const ordered = computed(() => {
  const rows = facets.value.visible.slice()
  const k = view.sortKey
  const dir = view.sortDir
  const byName = (a, b) => collator.compare(a.file, b.file)
  // Missing values (no BPM, no key) sink to the bottom in both directions:
  // they are not "less than" anything, they are absent.
  const last = (a, b, value) => {
    const va = value(a)
    const vb = value(b)
    const ma = va === null || va === undefined || va === Infinity
    const mb = vb === null || vb === undefined || vb === Infinity
    if (ma || mb) return ma === mb ? byName(a, b) : ma ? 1 : -1
    return (va - vb) * dir || byName(a, b)
  }

  if (k === 'file') rows.sort((a, b) => byName(a, b) * dir)
  else if (k === 'added') rows.sort((a, b) => (a.added - b.added) * dir || byName(a, b))
  else if (k === 'bpm') rows.sort((a, b) => last(a, b, (s) => s.bpm))
  else if (k === 'key') rows.sort((a, b) => last(a, b, (s) => camelotOrder(s.key)))
  else if (k === 'duration') rows.sort((a, b) => (a.duration - b.duration) * dir || byName(a, b))
  else if (k === 'type') rows.sort((a, b) => collator.compare(a.type, b.type) * dir || byName(a, b))
  else if (k === 'instrument') {
    rows.sort(
      (a, b) =>
        (collator.compare(a.family, b.family) || collator.compare(a.instrument, b.instrument)) * dir ||
        byName(a, b)
    )
  } else if (k === 'fit') {
    const scores = new Map(rows.map((s) => [s.id, fitScore(s)]))
    rows.sort((a, b) => (scores.get(a.id) - scores.get(b.id)) * dir || byName(a, b))
  } else if (k === 'random') {
    const seed = view.seed
    const order = new Map(rows.map((s) => [s.id, hash(s.id, seed)]))
    rows.sort((a, b) => order.get(a.id) - order.get(b.id))
  }
  return rows
})

/**
 * The list as drawn: in sort order, each group of copies at the place of
 * its first member, as one row -- the copy kept -- with the others folded
 * under it. An opened group lists them right below; the Duplicates view
 * opens every group, keeper first, so a clean-up can be checked row by row,
 * and marks even a copy shown alone (a filter hides the rest of its group).
 *
 *  rows    what the list shows, in order
 *  meta    id -> { group, head, count, open } for every row of a group
 *  hidden  ids folded away
 */
export const listing = computed(() => {
  const rows = ordered.value
  const dupeOf = dupes.value.of
  const all = filters.scope === 'duplicates'
  if (!dupeOf.size || (!all && !view.fold)) return { rows, meta: new Map(), hidden: new Set() }
  const shown = new Map() // group key -> its visible members, in order
  for (const s of rows) {
    const g = dupeOf.get(s.id)
    if (!g) continue
    const list = shown.get(g.key)
    if (list) list.push(s)
    else shown.set(g.key, [s])
  }
  const out = []
  const meta = new Map()
  const hidden = new Set()
  const placed = new Set()
  for (const s of rows) {
    const g = dupeOf.get(s.id)
    if (!g) {
      out.push(s)
      continue
    }
    if (placed.has(g.key)) continue
    placed.add(g.key)
    const members = shown.get(g.key)
    if (members.length < 2 && !all) {
      out.push(s)
      continue
    }
    const keeper = keeperOf(g)
    const head = members.includes(keeper) ? keeper : members[0]
    const open = all || expanded.value.has(g.key)
    out.push(head)
    meta.set(head.id, { group: g, head: true, count: members.length, open })
    for (const m of members) {
      if (m === head) continue
      if (open) {
        out.push(m)
        meta.set(m.id, { group: g, head: false, count: members.length, open })
      } else hidden.add(m.id)
    }
  }
  return { rows: out, meta, hidden }
})

export const sorted = computed(() => listing.value.rows)

/**
 * What a clean-up of the Duplicates view moves to the Trash: in every group
 * shown, each visible copy but the one kept. Filters narrow it like they
 * narrow the list, and never change which copy is kept: searching for
 * "Downloads" and cleaning up removes the copies in Downloads.
 */
export const cleanupPlan = computed(() => {
  if (filters.scope !== 'duplicates') return []
  const plan = new Map()
  for (const s of listing.value.rows) {
    const m = listing.value.meta.get(s.id)
    if (!m) continue
    let item = plan.get(m.group.key)
    if (!item) plan.set(m.group.key, (item = { keep: keeperOf(m.group).id, remove: [] }))
    if (s.id !== item.keep) item.remove.push(s.id)
  }
  return [...plan.values()].filter((p) => p.remove.length)
})

/* ----------------------------------------------------------------- labels */

/**
 * An instrument as a filter token. The catch-all instrument a family shares
 * its name with ("Keys/Keys") reads as the family; in a family with real
 * instruments under it (Drums: Kick, Snare ...) it is the general remainder.
 */
export function instrumentLabel(id, siblings = 1) {
  const [family, name] = id.split('/')
  if (family === 'Unknown') return 'Unidentified'
  if (name !== family) return name
  return siblings > 1 ? `General ${family.toLowerCase()}` : family
}

export function bpmLabel(lo, hi) {
  if (lo !== null && hi !== null) return lo === hi ? `${lo} BPM` : `${lo}–${hi} BPM`
  if (lo !== null) return `${lo}+ BPM`
  return `Up to ${hi} BPM`
}

export function keyFilterLabel(id) {
  return id === 'none' ? 'No key' : keyName(fromId(id))
}
