<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue'
import {
  SamplePlayer,
  decodePeaks,
  encodeWav,
  peaks,
  renderAtRate,
  timecode,
  toBase64,
} from './audio'
import { stretchBuffer } from './stretch'
import { ALL_KEYS, camelot, fromId, keyColor, keyId, keyLabel, keyName, parseKey, signed } from './keys'
import {
  SORTS,
  allCustomTags,
  applyIdentified,
  applyTags,
  bpmLabel,
  chooseKeeper,
  cleanupPlan,
  clearFilters,
  customTags,
  dupes,
  expanded,
  facets,
  families,
  favorites,
  filtered,
  filters,
  folders,
  identified,
  instrumentLabel,
  keeperOf,
  keyFilterLabel,
  keyMatch,
  listing,
  project,
  removeIds,
  sampleById,
  samples,
  setFavorite,
  setLibrary,
  sorted,
  syncPlan,
  tagsOf,
  toggleExpanded,
  upsert,
  view,
} from './store'
import BpmRange from './components/BpmRange.vue'
import CatalogMap from './components/CatalogMap.vue'
import Icon from './components/Icon.vue'
import InstrumentFacet from './components/InstrumentFacet.vue'
import KeyWheel from './components/KeyWheel.vue'
import Popover from './components/Popover.vue'
import TagEditor from './components/TagEditor.vue'
import TagFacet from './components/TagFacet.vue'

const state = reactive({
  status: 'idle', // idle | listing | analyzing | checking | cleaning | copying
  folder: '', // the folder being scanned, by name
  total: 0,
  done: 0,
  logs: [],
  unread: 0,
  error: null,
  summary: null, // a finished run's outcome, or a folder removal Undo can reverse
  lastScan: null, // the latest clean scan, for the status bar
  loading: true, // until the saved library has been read
  outputFolder: null,
})

const logOpen = ref(false)
const logEl = ref(null)
const searchEl = ref(null)
const tagEditor = ref(null)
const foldersBtn = ref(null)
const exportBtn = ref(null)
const foldersOpen = ref(false)
const exportOpen = ref(false)
const shortcutsBtn = ref(null)
const shortcutsOpen = ref(false)
const confirmRemove = ref(null)
const exportScope = ref('filtered')
const projectBpmEl = ref(null)
const projectKeyEl = ref(null)
const dropping = ref(false) // files are being dragged over the window
const announcement = ref('') // the sample ↑↓ moved to, for screen readers

// Transport preferences: restored from the library's prefs on connect.
const autoPlay = ref(true)
const loopOn = ref(false)
const volume = ref(0.8)
// F, L, T, / and ? as shortcuts. They can be turned off (WCAG 2.1.4): a
// stray letter from dictation or a speech tool should not favorite a sample.
const letterKeys = ref(true)

// The list or the map of the same results, and how the map groups them.
const viewMode = ref('list') // 'list' | 'map'
const mapGroup = ref('sound') // 'sound' | 'key' | 'folder'
const mapMixes = ref(true) // light up only what mixes with the sample playing
const VIEW_MODES = [
  { id: 'list', label: 'List', icon: 'rows' },
  { id: 'map', label: 'Map', icon: 'bubbles' },
]
const MAP_GROUPS = [
  { id: 'sound', label: 'Group by sound' },
  { id: 'key', label: 'Group by key' },
  { id: 'folder', label: 'Group by folder' },
]

let api = null
let pollTimer = null
let summaryTimer = 0

// What the running scan found, for the summary when it finishes. Keyless
// samples that are drums or FX are counted apart: they are why a healthy
// scan can still leave half a folder without a key.
const scanStats = { keyed: 0, bpm: 0, ai: 0, keyless: 0, percussive: 0 }

/* ------------------------------------------------------------------ bridge */

function flushRows(rows) {
  if (rows.length) upsert(rows.splice(0))
}

function applyEvents(events) {
  // Rows arrive one per event but land in one batch: an analysis run
  // delivers thousands of them, and each upsert re-runs the filters.
  const incoming = []
  const returningFavorites = []
  const returningTags = {}
  for (const ev of events) {
    if (ev.type === 'status') {
      state.status = ev.state
      if (ev.folder) state.folder = ev.folder
    } else if (ev.type === 'start') {
      state.total = ev.total
      state.done = 0
      setSummary(null)
      if (ev.folder !== undefined) {
        state.folder = ev.folder
        state.status = 'analyzing'
        Object.assign(scanStats, { keyed: 0, bpm: 0, ai: 0, keyless: 0, percussive: 0 })
      }
    } else if (ev.type === 'row') {
      incoming.push(ev.row)
      state.done = ev.done
      if (parseKey(ev.row.key)) scanStats.keyed++
      else {
        scanStats.keyless++
        if (ev.row.family === 'Drums' || ev.row.family === 'FX') scanStats.percussive++
      }
      if (ev.row.bpm) scanStats.bpm++
      if (ev.row.ai) scanStats.ai++
      // A file that was in the library before brings its favorite and tags.
      if (ev.favorites?.length) returningFavorites.push(...ev.favorites)
      if (ev.tags) Object.assign(returningTags, ev.tags)
    } else if (ev.type === 'fingerprinted') {
      // A sample analyzed before the app took fingerprints, now checked.
      incoming.push(ev.row)
      state.done = ev.done
    } else if (ev.type === 'identify') {
      onIdentify(ev)
    } else if (ev.type === 'added') {
      onAdded(ev)
    } else if (ev.type === 'progress') {
      state.done = ev.done
    } else if (ev.type === 'removed') {
      flushRows(incoming)
      // A sample that left the library (gone from disk, or a copy cleaned
      // up) cannot stay in the dock or in a drag.
      if (ev.paths.includes(focusKey.value)) clearPreview()
      removeIds(ev.paths)
      if (selection.value.size) selection.value = new Set([...selection.value].filter((id) => sampleById(id)))
    } else if (ev.type === 'summary') {
      onSummary(ev)
    } else if (ev.type === 'log') {
      log(ev.message)
    }
  }
  flushRows(incoming)
  if (returningFavorites.length) setFavorite(returningFavorites, true)
  if (Object.keys(returningTags).length) applyTags(returningTags)
}

// Per-file copy chatter goes to the log quietly; problems open it. A problem
// with the one sample being auditioned is already shown in the dock, so it
// only counts on the Log button (`open: false`): a messy library has corrupt
// files, and arrowing past one should not take list height away.
const PROBLEM = /error|fail|could not|couldn't|unavailable|no audio files|unreadable/i

function log(message, { open = true } = {}) {
  state.logs.push(message)
  if (state.logs.length > 1000) state.logs.splice(0, state.logs.length - 1000)
  if (PROBLEM.test(message)) {
    state.unread++
    if (open) logOpen.value = true
  }
}

function onSummary(ev) {
  if (ev.op === 'analyze') {
    const clean = !ev.cancelled && !ev.errors && ev.found !== 0
    state.lastScan = ev
    // A clean scan is good news, said once and then out of the way; a
    // problem stays until it is dismissed.
    setSummary({ ...ev, clean, stats: { ...scanStats } }, clean ? 12000 : 0)
  } else if (ev.op === 'clean') {
    // The kept copies took on what was on the ones that went.
    if (ev.favorites?.length) setFavorite(ev.favorites, true)
    applyTags(ev.tags)
    applyIdentified(ev.identified)
    setSummary(ev)
  } else {
    setSummary(ev)
  }
}

function setSummary(summary, ttl = 0) {
  clearTimeout(summaryTimer)
  state.summary = summary
  if (summary && ttl) summaryTimer = setTimeout(() => (state.summary = null), ttl)
}

// A folder dropped on the window: the backend started the scan on its own,
// so the outcome arrives as an event shaped like add_folder's answer.
function onAdded(res) {
  if (res.ok) {
    state.error = null
    foldersOpen.value = false
    folders.value = res.folders
    state.status = 'listing'
    state.folder = basename(res.folder)
    kickPoll()
  } else {
    state.error = res.error
  }
}

// Acquire the bridge whenever it is available. Called from the poll loop,
// so a slow injection or a failed first call heals on the next tick
// instead of leaving the app permanently disconnected.
async function connect() {
  const bridge = window.pywebview?.api
  if (!bridge) return false
  try {
    const s = await bridge.get_state()
    api = bridge
    window.__API_CONNECTED__ = true
    audio.base = s.audio_base
    audio.token = s.audio_token
    audio.nativeDrag = s.native_drag
    if (s.identify) Object.assign(identifyStatus, s.identify)
    if (state.error === CONNECTING_MSG) state.error = null
    await loadLibrary(s)
    return true
  } catch {
    return false
  }
}

async function loadLibrary(s) {
  let snapshot = null
  try {
    if (s.library_url) {
      const response = await fetch(`${s.library_url}?token=${encodeURIComponent(s.audio_token)}`)
      if (!response.ok) throw new Error(`the library request failed (${response.status})`)
      snapshot = await response.json()
    } else if (api.get_library) {
      snapshot = await api.get_library()
    }
  } catch (error) {
    log(`Could not load the saved library: ${error.message}`)
  }
  if (snapshot) {
    setLibrary(snapshot)
    applyPrefs(snapshot.prefs || {})
  }
  prefsReady = true
  state.loading = false
  if (import.meta.env.DEV && window.__demoBoot) {
    window.__demoBoot({ filters, project, view, select: (id) => selectById(id, false), identify: openIdentify })
  }
}

async function poll() {
  if (!api) {
    await connect()
    return
  }
  try {
    const events = await api.poll_events()
    if (events?.length) applyEvents(events)
  } catch {
    /* bridge briefly unavailable during shutdown */
  }
}

// An idle app has nothing to hear from the backend about until the user asks
// for something, so it listens more slowly; work pulls the rate back up, and
// every action kicks a poll so the first frame of feedback is never late.
function scheduleNextPoll() {
  pollTimer = setTimeout(async () => {
    await poll()
    scheduleNextPoll()
  }, busy.value ? 150 : 600)
}

function kickPoll() {
  clearTimeout(pollTimer)
  poll().finally(scheduleNextPoll)
}

const CONNECTING_MSG = 'Still connecting to the backend — try again in a second.'

function requireApi() {
  if (api) return true
  state.error = CONNECTING_MSG
  connect()
  return false
}

/* ------------------------------------------------------------- preferences */

let prefsReady = false
let prefsTimer = 0

function applyPrefs(p) {
  if (p.project && typeof p.project === 'object') {
    const bpm = Number(p.project.bpm)
    project.bpm = Number.isFinite(bpm) && bpm >= 40 && bpm <= 250 ? Math.round(bpm) : null
    project.key = fromId(p.project.key) ? p.project.key : null
    project.matchTempo = Boolean(p.project.matchTempo)
    project.matchKey = Boolean(p.project.matchKey)
  }
  if (SORTS.some((s) => s.id === p.sortKey) && p.sortKey !== 'fit') view.sortKey = p.sortKey
  if (p.sortDir === 1 || p.sortDir === -1) view.sortDir = p.sortDir
  if (typeof p.autoPlay === 'boolean') autoPlay.value = p.autoPlay
  if (typeof p.loop === 'boolean') loopOn.value = p.loop
  if (typeof p.volume === 'number') volume.value = Math.min(1, Math.max(0, p.volume))
  if (typeof p.halfDouble === 'boolean') filters.halfDouble = p.halfDouble
  if (typeof p.letterKeys === 'boolean') letterKeys.value = p.letterKeys
  if (p.catalogView === 'list' || p.catalogView === 'map') viewMode.value = p.catalogView
  if (MAP_GROUPS.some((g) => g.id === p.mapGroup)) mapGroup.value = p.mapGroup
  if (typeof p.mapMixes === 'boolean') mapMixes.value = p.mapMixes
  if (typeof p.foldCopies === 'boolean') view.fold = p.foldCopies
  state.outputFolder = p.output_base || null
}

const prefs = computed(() => ({
  project: { ...project },
  sortKey: view.sortKey,
  sortDir: view.sortDir,
  autoPlay: autoPlay.value,
  loop: loopOn.value,
  volume: volume.value,
  halfDouble: filters.halfDouble,
  letterKeys: letterKeys.value,
  catalogView: viewMode.value,
  mapGroup: mapGroup.value,
  mapMixes: mapMixes.value,
  foldCopies: view.fold,
}))

watch(prefs, (patch) => {
  if (!prefsReady || !api) return
  clearTimeout(prefsTimer)
  prefsTimer = setTimeout(() => api.set_prefs(patch), 400)
})

/* ----------------------------------------------------------------- folders */

const busy = computed(() => state.status !== 'idle')
const PROGRESS_LABEL = {
  copying: 'Copy progress',
  checking: 'Duplicate check progress',
  cleaning: 'Clean-up progress',
}
const pct = computed(() => (state.total ? Math.round((state.done / state.total) * 100) : 0))
const hasLibrary = computed(() => samples.value.length > 0)

const statusAnnouncement = computed(() => {
  if (state.status === 'listing') return `Scanning ${state.folder}`
  if (state.status === 'analyzing') return `Analyzing ${state.total} files in ${state.folder}`
  if (state.status === 'copying') return `Copying ${state.total} files`
  if (state.status === 'checking') return `Checking ${state.total} samples for duplicates`
  if (state.status === 'cleaning') return `Moving ${state.total} copies to the Trash`
  return ''
})

function basename(path) {
  const parts = String(path || '').split(/[/\\]/).filter(Boolean)
  return parts[parts.length - 1] || path
}

async function addFolder() {
  if (!requireApi()) return
  state.error = null
  foldersOpen.value = false
  const res = await api.add_folder()
  if (res.ok) {
    folders.value = res.folders
    state.status = 'listing'
    state.folder = basename(res.folder)
  } else if (!res.cancelled) {
    state.error = res.error
  }
  kickPoll()
}

async function rescan(folder) {
  if (!requireApi()) return
  state.error = null
  foldersOpen.value = false
  const res = await api.rescan_folder(folder)
  if (res.ok) {
    state.status = 'listing'
    state.folder = basename(folder)
  } else {
    state.error = res.error
  }
  kickPoll()
}

// The prompt replaces the row it asks about, so focus would fall to the page
// and the question would never be read. It moves to Keep, the safe answer,
// which the question describes; Keep hands it back to the row's trash button.
let keepBtn = null
const removeBtnFor = (folder) => document.querySelector(`[data-remove="${CSS.escape(folder)}"]`)

async function askRemove(folder) {
  confirmRemove.value = folder
  await nextTick()
  keepBtn?.focus()
}

async function keepFolder(folder) {
  confirmRemove.value = null
  await nextTick()
  removeBtnFor(folder)?.focus()
}

async function removeFolder(folder) {
  if (!requireApi()) return
  const at = folders.value.indexOf(folder)
  const res = await api.remove_folder(folder)
  confirmRemove.value = null
  if (!res.ok) {
    state.error = res.error
    return
  }
  folders.value = res.folders
  if (res.removed.includes(focusKey.value)) clearPreview()
  removeIds(res.removed)
  selection.value = new Set([...selection.value].filter((id) => sampleById(id)))
  setSummary({ op: 'remove', folder: basename(folder), count: res.removed.length })
  // On to the folder that took its place, or Add folder once none are left.
  await nextTick()
  const next = res.folders[Math.min(at, res.folders.length - 1)]
  ;(next ? removeBtnFor(next) : document.querySelector('.folders-add'))?.focus()
}

async function undoRemove() {
  if (!requireApi()) return
  const res = await api.undo_remove_folder()
  if (!res.ok) {
    state.error = res.error
    return
  }
  setSummary(null)
  folders.value = res.folders
  upsert(res.samples)
  if (res.favorites.length) setFavorite(res.favorites, true)
  applyTags(res.tags)
}

// Per folder: its samples, and how many of them carry the producer's own
// favorites and tags -- what the removal prompt has to be honest about.
const folderCounts = computed(() => {
  const counts = new Map(folders.value.map((f) => [f, { samples: 0, favorites: 0, tagged: 0 }]))
  for (const s of samples.value) {
    for (const f of folders.value) {
      if (s.id.startsWith(f)) {
        const c = counts.get(f)
        c.samples++
        if (favorites.value.has(s.id)) c.favorites++
        if (customTags.value.get(s.id)?.length) c.tagged++
        break
      }
    }
  }
  return counts
})

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function keptLine(f) {
  const c = folderCounts.value.get(f)
  if (!c || (!c.favorites && !c.tagged)) return ''
  const parts = []
  if (c.favorites) parts.push(plural(c.favorites, 'favorite'))
  if (c.tagged) parts.push(`the tags on ${plural(c.tagged, 'sample')}`)
  return `Your ${parts.join(' and ')} are kept and come back if you add the folder again.`
}

async function cancel() {
  if (!requireApi()) return
  await api.cancel_analysis()
  kickPoll()
}

/* ------------------------------------------------------------------ export */

async function pickOutput() {
  if (!requireApi()) return
  state.outputFolder = await api.select_output_folder()
}

const exportIds = computed(() => {
  if (exportScope.value === 'selection') return [...selection.value]
  if (exportScope.value === 'filtered') return sorted.value.map((s) => s.id)
  return null // the whole library
})

const exportCount = computed(() => exportIds.value?.length ?? samples.value.length)

// The scope the producer most likely means, never one with nothing in it.
watch(exportOpen, (open) => {
  if (!open) return
  exportScope.value =
    selection.value.size > 1 ? 'selection' : filtered.value && sorted.value.length ? 'filtered' : 'all'
})

async function startExport() {
  if (!requireApi()) return
  state.error = null
  const res = await api.start_copy(exportIds.value)
  exportOpen.value = false
  if (!res.ok) state.error = res.error
  kickPoll()
}

async function openOutput() {
  if (!requireApi()) return
  await api.open_output_folder()
}

/* ------------------------------------------------------------- user layer */

function targetIds() {
  if (focusKey.value && selection.value.size > 1 && selection.value.has(focusKey.value)) {
    return [...selection.value]
  }
  return focusKey.value ? [focusKey.value] : [...selection.value]
}

function toggleFavorite(ids, on) {
  if (!ids.length) return
  setFavorite(ids, on)
  api?.set_favorite(ids, on)
}

function favoriteFocused() {
  const ids = targetIds()
  if (!ids.length) return
  toggleFavorite(ids, !ids.every((id) => favorites.value.has(id)))
}

async function addTag(tag) {
  const ids = targetIds()
  if (!ids.length || !api) return
  applyTags(await api.add_tag(ids, tag))
}

async function removeTag(tag) {
  const ids = targetIds()
  if (!ids.length || !api) return
  applyTags(await api.remove_tag(ids, tag))
}

/* -------------------------------------------------------------- duplicates */

const inDupes = computed(() => filters.scope === 'duplicates')
const cleanBtn = ref(null)
const cleanOpen = ref(false)
const cleanCount = computed(() => cleanupPlan.value.reduce((n, p) => n + p.remove.length, 0))

/** A row's place in a group of copies, or null: { group, head, count, open }. */
function metaOf(s) {
  return listing.value.meta.get(s.id) || null
}

function isKept(s) {
  const g = dupes.value.of.get(s.id)
  return Boolean(g) && keeperOf(g).id === s.id
}

/** Where a copy lives, from its library folder down: what tells copies apart. */
function whereOf(s) {
  const root = folders.value.find((f) => s.path === f || s.path.startsWith(`${f}/`))
  if (!root) return s.path
  const rest = s.path.slice(root.length).replace(/^\//, '')
  return rest ? `${basename(root)}/${rest}` : basename(root)
}

const copyWord = (n) => plural(n, 'copy', 'copies')

const focusGroup = computed(() => (focusRow.value ? dupes.value.of.get(focusRow.value.id) || null : null))
const focusKept = computed(() => Boolean(focusRow.value) && isKept(focusRow.value))

// The fold toggle is offered where there is something to fold or unfold.
const foldable = computed(() => !inDupes.value && dupes.value.copies > 0 && (!view.fold || listing.value.meta.size > 0))

// The map shows what the list shows: folded copies stay out of it.
const mapSamples = computed(() => {
  const hidden = listing.value.hidden
  return hidden.size ? facets.value.visible.filter((s) => !hidden.has(s.id)) : facets.value.visible
})

async function keepCopy(id = focusKey.value) {
  const g = id && dupes.value.of.get(id)
  if (!g) return
  chooseKeeper(g, id)
  // The kept copy leads its group, so the row moves; it stays in view.
  await nextTick()
  const i = focusIndex.value
  if (i !== -1) scrollRowIntoView(i)
}

function toggleFocusFold() {
  const g = focusGroup.value
  if (!g) return
  if (!view.fold) {
    view.fold = true
    return
  }
  toggleExpanded(g)
}

async function checkDuplicates() {
  if (!requireApi()) return
  state.error = null
  const res = await api.check_duplicates()
  if (!res.ok) state.error = res.error
  else if (res.total) state.status = 'checking'
  kickPoll()
}

async function cleanDuplicates() {
  if (!requireApi()) return
  cleanOpen.value = false
  state.error = null
  const res = await api.clean_duplicates(cleanupPlan.value)
  if (!res.ok) state.error = res.error
  else state.status = 'cleaning'
  kickPoll()
}

/** The backend's word on these samples' favorites, tags and song lookups:
    what it lists is set, and every other id given has none. */
function applyUserLayer(layer, ids) {
  const fav = new Set(layer.favorites || [])
  setFavorite(ids.filter((id) => fav.has(id)), true)
  setFavorite(ids.filter((id) => !fav.has(id)), false)
  applyTags(Object.fromEntries(ids.map((id) => [id, layer.tags?.[id] || []])))
  applyIdentified(Object.fromEntries(ids.map((id) => [id, layer.identified?.[id] || null])))
}

async function undoClean() {
  if (!requireApi()) return
  const res = await api.undo_clean()
  if (!res.ok) {
    state.error = res.error
    return
  }
  upsert(res.samples)
  applyUserLayer(res, [...res.samples.map((row) => row.id), ...res.keepers])
  setSummary({ op: 'unclean', restored: res.samples.length, failed: res.failed }, res.failed ? 0 : 8000)
}

/* ---------------------------------------------------------------- identify */

// Song lookups, for clearing a sample. Only ever on request, one sample at
// a time: the one part of the app that goes online (identify.py).
const PITCH_STEPS = [0, -1, 1, -2, 2, -3, 3, -4, 4]
const identifyBtn = ref(null)
const identifyOpen = ref(false)
const identifyStatus = reactive({ configured: false, token_url: 'https://dashboard.audd.io/' })
const lookups = shallowRef(new Map()) // path -> { state: 'working' | 'error', n, of, step, error }
const tokenDraft = ref('')
const tokenForm = ref(false) // changing a token already saved
const tryPitched = ref(false)
const copied = ref(false)
let copiedTimer = 0

const focusLookup = computed(() => (focusKey.value ? lookups.value.get(focusKey.value) || null : null))
const focusResult = computed(() => (focusKey.value ? identified.value.get(focusKey.value) || null : null))
const focusMatch = computed(() => focusResult.value?.match || null)

// The pitched lookups not made yet: a no-match remembers the ones it tried.
const pitchedLeft = computed(() => {
  const tried = focusResult.value && !focusResult.value.match ? focusResult.value.tried || [] : []
  return PITCH_STEPS.filter((s) => !tried.includes(s)).length
})

const identifyView = computed(() => {
  if (!identifyStatus.configured || tokenForm.value) return 'token'
  if (focusLookup.value?.state === 'working') return 'working'
  if (focusMatch.value) return 'match'
  if (focusResult.value) return 'none'
  return 'start'
})

function setLookup(path, job) {
  const next = new Map(lookups.value)
  if (job) next.set(path, job)
  else next.delete(path)
  lookups.value = next
}

function onIdentify(ev) {
  if (ev.state === 'working') {
    const job = lookups.value.get(ev.path)
    setLookup(ev.path, { state: 'working', step: ev.step, of: ev.of, n: (job?.state === 'working' ? job.n : 0) + 1 })
  } else if (ev.state === 'done') {
    setLookup(ev.path, null)
    applyIdentified({ [ev.path]: ev.result })
  } else {
    setLookup(ev.path, { state: 'error', error: ev.error })
  }
}

function openIdentify() {
  if (!focusRow.value) return
  tokenForm.value = false
  copied.value = false
  identifyOpen.value = !identifyOpen.value
}

async function lookUp(pitched) {
  const path = focusKey.value
  if (!path || !requireApi()) return
  setLookup(path, { state: 'working', step: 0, of: pitched ? pitchedLeft.value : 1, n: 0 })
  const res = await api.identify_sample(path, pitched)
  if (!res.ok) {
    if (res.needs_token) identifyStatus.configured = false
    setLookup(path, res.needs_token ? null : { state: 'error', error: res.error })
    return
  }
  const job = lookups.value.get(path)
  if (job?.state === 'working') setLookup(path, { ...job, of: res.lookups })
  kickPoll()
}

async function saveToken() {
  if (!requireApi() || !tokenDraft.value.trim()) return
  Object.assign(identifyStatus, await api.set_identify_token(tokenDraft.value.trim()))
  tokenDraft.value = ''
  tokenForm.value = false
  // A lookup that failed on the old token can be tried again as new.
  if (focusLookup.value?.state === 'error') setLookup(focusKey.value, null)
}

async function forgetToken() {
  if (!requireApi()) return
  Object.assign(identifyStatus, await api.set_identify_token(''))
  tokenDraft.value = ''
  tokenForm.value = false
}

function semitones(n) {
  return `${n} ${n === 1 ? 'semitone' : 'semitones'}`
}

// The step is how far the clip had to move to match the record, so the
// sample sits the same distance the other way from it.
function shiftLine(shift) {
  if (!shift) return ''
  const by = semitones(Math.abs(shift))
  return shift < 0
    ? `Found with the clip moved down ${by}: your sample plays ${by} higher than the record.`
    : `Found with the clip moved up ${by}: your sample plays ${by} lower than the record.`
}

function triedLine(tried = []) {
  const pitched = tried.filter((s) => s !== 0)
  if (!pitched.length) return 'Looked up as recorded.'
  const most = Math.max(...pitched.map(Math.abs))
  return `Looked up as recorded and ${pitched.length} pitched ${pitched.length === 1 ? 'way' : 'ways'}, up to ${semitones(most)} up and down.`
}

function lookupDate(at) {
  return at ? new Date(at * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

const LINKS = [
  ['apple_music', 'Apple Music'],
  ['spotify', 'Spotify'],
  ['song', 'song.link'],
]

function matchLinks(m) {
  return LINKS.filter(([k]) => m?.links?.[k]).map(([k, label]) => ({ k, label, href: m.links[k] }))
}

/** The match as text for a clearance request: what a label or publisher asks. */
function detailsText(s, r) {
  const m = r.match
  const lines = [`${m.title} — ${m.artist}`]
  if (m.album) lines.push(`Release: ${m.album}${m.year ? ` (${m.year})` : ''}`)
  else if (m.year) lines.push(`Released: ${m.year}`)
  if (m.label) lines.push(`Label: ${m.label}`)
  if (m.writers) lines.push(`Written by: ${m.writers}`)
  if (m.isrc) lines.push(`ISRC: ${m.isrc}`)
  if (m.timecode) lines.push(`Sampled from: ${m.timecode} into the recording`)
  if (r.shift) lines.push(`Pitch: the sample plays ${semitones(Math.abs(r.shift))} ${r.shift < 0 ? 'higher' : 'lower'} than the record`)
  lines.push(`Sample file: ${s.file}`)
  for (const link of matchLinks(m)) lines.push(`${link.label}: ${link.href}`)
  return lines.join('\n')
}

async function copyDetails() {
  if (!focusRow.value || !focusResult.value?.match) return
  const text = detailsText(focusRow.value, focusResult.value)
  const back = document.activeElement
  let ok = false
  try {
    await navigator.clipboard.writeText(text)
    ok = true
  } catch {
    // Some webviews keep the async clipboard from a page; the old way works.
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    back?.focus?.()
  }
  if (!ok) {
    state.error = 'Could not copy to the clipboard.'
    return
  }
  copied.value = true
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = false), 2000)
}

/* ------------------------------------------------------------------ filters */

const TYPES = [
  { id: 'all', label: 'All' },
  { id: 'Loop', label: 'Loops' },
  { id: 'One-Shot', label: 'One-shots' },
]

/** A tag clicked anywhere it is shown becomes a filter: the fastest way
    from "this one is good" to "show me more like it". */
function filterByTag(tag) {
  if (!filters.tags.includes(tag)) filters.tags = [...filters.tags, tag]
}

function toggleIn(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

const autoTagList = computed(() => {
  const all = new Set()
  for (const s of samples.value) for (const t of s.autoTags) all.add(t)
  return [...all]
})

const tagSuggestions = computed(() => [...new Set([...allCustomTags.value, ...autoTagList.value])])

// The active filters as removable tokens over the list. A family whose every
// instrument is ticked reads as the family, not as six tokens. The search is
// a filter like any other, so it shows and clears like one.
// Value filters carry their count, the same number the rail shows: a selected
// wheel key gives up its density shading, and this is where its count stays.
const tokens = computed(() => {
  const out = []
  const f = facets.value
  const query = filters.search.trim()
  if (query) out.push({ id: 'search', icon: 'search', label: `“${query}”`, remove: () => (filters.search = '') })
  for (const id of filters.keys) {
    out.push({
      id: `k${id}`,
      label: keyFilterLabel(id),
      count: id === 'none' ? f.keyless : f.keyCounts.get(id) || 0,
      remove: () => (filters.keys = filters.keys.filter((k) => k !== id)),
    })
  }
  if (filters.bpmMin !== null || filters.bpmMax !== null) {
    out.push({
      id: 'bpm',
      label: bpmLabel(filters.bpmMin, filters.bpmMax),
      remove: () => {
        filters.bpmMin = null
        filters.bpmMax = null
      },
    })
  }
  const chosen = new Set(filters.instruments)
  for (const fam of families.value) {
    const ids = fam.instruments.map((i) => i.id)
    const on = ids.filter((id) => chosen.has(id))
    if (!on.length) continue
    if (on.length === ids.length && ids.length > 1) {
      out.push({
        id: `f${fam.family}`,
        label: `All ${fam.family.toLowerCase()}`,
        count: f.familyCounts.get(fam.family) || 0,
        remove: () => (filters.instruments = filters.instruments.filter((i) => !ids.includes(i))),
      })
    } else {
      for (const id of on) {
        out.push({
          id: `i${id}`,
          label: instrumentLabel(id, ids.length),
          count: f.instCounts.get(id) || 0,
          remove: () => (filters.instruments = filters.instruments.filter((i) => i !== id)),
        })
      }
    }
  }
  if (filters.aiOnly) out.push({ id: 'ai', label: 'AI-identified', count: f.aiCount, remove: () => (filters.aiOnly = false) })
  for (const t of filters.tags) {
    out.push({
      id: `t${t}`,
      icon: 'tag',
      label: t,
      count: f.tagCounts.get(t) || 0,
      remove: () => (filters.tags = filters.tags.filter((x) => x !== t)),
    })
  }
  return out
})

// Clear all is one click from losing a stack of six filters, so it can be
// taken back until the next filter change, or for ten seconds.
const cleared = ref(null)
let clearedTimer = 0
let clearing = false

function clearAll() {
  cleared.value = {
    type: filters.type, keys: [...filters.keys], bpmMin: filters.bpmMin, bpmMax: filters.bpmMax,
    instruments: [...filters.instruments], aiOnly: filters.aiOnly, tags: [...filters.tags],
    tagMode: filters.tagMode, search: filters.search,
  }
  clearing = true
  clearFilters()
  clearTimeout(clearedTimer)
  clearedTimer = setTimeout(() => (cleared.value = null), 10000)
}

function undoClear() {
  if (!cleared.value) return
  Object.assign(filters, cleared.value)
  cleared.value = null
}

const hasProject = computed(() => Boolean(project.bpm || project.key))

// The map's outermost bubble is whatever the rail has narrowed to.
const mapRootLabel = computed(() => {
  if (filters.scope === 'favorites') return filtered.value ? 'Favorites, filtered' : 'Favorites'
  if (filters.scope === 'duplicates') return filtered.value ? 'Duplicates, filtered' : 'Duplicates'
  return filtered.value ? 'All results' : 'All samples'
})

function setSort(id) {
  const def = SORTS.find((s) => s.id === id)
  if (!def) return
  if (view.sortKey === id) {
    if (id === 'random') view.seed++
    else view.sortDir = -view.sortDir
    return
  }
  view.sortKey = id
  view.sortDir = def.dir
}

function onSortSelect(event) {
  setSort(event.target.value)
}

const sortHint = computed(() =>
  view.sortKey === 'fit'
    ? 'Keys that mix with the project key, and tempos nearest the project tempo, come first'
    : null
)

// The match toggles need a project value to match. Without one they stay
// reachable and take the producer to the field that is missing.
function toggleMatchTempo() {
  if (!project.bpm) projectBpmEl.value?.focus()
  else project.matchTempo = !project.matchTempo
}

function toggleMatchKey() {
  if (!project.key) projectKeyEl.value?.focus()
  else project.matchKey = !project.matchKey
}

// "Best fit" means nothing without a project; fall back rather than sort by
// a score of zero for everything.
watch(hasProject, (has) => {
  if (!has && view.sortKey === 'fit') setSort('added')
})

function setProjectBpm(event) {
  const raw = event.target.value.trim()
  const n = Math.round(Number(raw))
  if (!raw) project.bpm = null
  else if (Number.isFinite(n) && n >= 40 && n <= 250) project.bpm = n
  event.target.value = project.bpm ?? ''
}

function nudgeProjectBpm(event) {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
  event.preventDefault()
  const step = (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1)
  project.bpm = Math.min(250, Math.max(40, (project.bpm ?? 90) + step))
  event.target.value = project.bpm
}

const KEY_OPTIONS = {
  minor: [...ALL_KEYS].filter((k) => k.mode === 'min').sort((a, b) => a.pc - b.pc),
  major: [...ALL_KEYS].filter((k) => k.mode === 'maj').sort((a, b) => a.pc - b.pc),
}

// What Match key does to a row: nothing when its key already mixes with the
// project key, otherwise the shortest move to one that does (store.keyMatch).
function rowShift(s) {
  return project.matchKey ? keyMatch(s).shift : 0
}

function shiftTitle(s) {
  const { shift, landing } = keyMatch(s)
  return `Plays ${signed(shift)} semitones, in ${keyName(landing, true)}, which mixes with the project key`
}

/* -------------------------------------------------------------------- list */

const COLUMNS = [
  { key: 'file', label: 'Name', sort: 'file' },
  { key: 'wave', label: 'Waveform', sort: null },
  { key: 'type', label: 'Type', sort: 'type' },
  { key: 'instrument', label: 'Instrument', sort: 'instrument' },
  { key: 'key', label: 'Key', sort: 'key' },
  { key: 'bpm', label: 'BPM', sort: 'bpm', num: true },
  { key: 'duration', label: 'Length', sort: 'duration', num: true },
  { key: 'tags', label: 'Tags', sort: null },
]

// The list's own width decides which columns it can afford, not the window's:
// the rail takes a fixed share, and the name column must keep enough room
// to read. Tags go first, then instrument -- the dock repeats both.
const mainEl = ref(null)
const mainW = ref(1200)
const showTags = computed(() => mainW.value >= 980)
const showInstrument = computed(() => mainW.value >= 760)
// The Duplicates view trades the waveform and instrument for where each
// copy lives: copies sound and classify alike, and only their folders
// differ -- which is what choosing the one to keep comes down to.
const WHERE_COLUMN = { key: 'where', label: 'Location', sort: null }
const visibleColumns = computed(() => {
  const cols = COLUMNS.filter((c) => (c.key !== 'tags' || showTags.value) && (c.key !== 'instrument' || showInstrument.value))
  if (!inDupes.value) return cols
  return cols.flatMap((c) => (c.key === 'wave' ? [WHERE_COLUMN] : c.key === 'instrument' ? [] : [c]))
})
// The waveform gives up width before the name does: at the 1280 default the
// list is about 1000px, and every pixel the waveform keeps is name lost.
const tableStyle = computed(() => ({
  '--wave-col': mainW.value < 820 ? '96px' : mainW.value < 1100 ? '112px' : '150px',
}))

// Long names lose their middle, not their end. The end kept is what tells
// two files of one pack apart: the take or variation number before any
// trailing tempo and key ("…11_90bpm_Dmin.wav"), since those two already
// have columns of their own. A name with no such part keeps its last 12.
const TRAILING_FACTS = /(?:[_\-\s]+(?:\d{2,3}\s?bpm|bpm|[A-G](?:#|b|♯|♭)?(?:maj(?:or)?|min(?:or)?|m)?))+$/i
const TAIL_MAX = 24

function nameTail(file) {
  const dot = file.lastIndexOf('.')
  const stem = dot > 0 ? file.slice(0, dot) : file
  const core = stem.replace(TRAILING_FACTS, '')
  const anchor = core.match(/[^_\-\s]+$/)?.[0] || ''
  const tail = file.slice(core.length - anchor.length)
  return tail.length <= TAIL_MAX ? tail : file.slice(-12)
}

const nameCache = new Map()
function nameParts(file) {
  let parts = nameCache.get(file)
  if (!parts) {
    const tail = nameTail(file)
    parts = tail.length < file.length ? [file.slice(0, -tail.length), tail] : [file, '']
    nameCache.set(file, parts)
  }
  return parts
}

const waveCache = new Map()

/** A row's waveform as a mirrored SVG path, built once per sample. */
function wavePath(s) {
  let d = waveCache.get(s.id)
  if (d !== undefined) return d
  const data = decodePeaks(s.peaks)
  if (!data || !data.length) {
    d = 'M0 9.6H128V10.4H0Z'
  } else {
    const n = data.length
    const amp = (i) => Math.max(0.4, (data[i] / 255) * 9.4)
    let top = 'M0 10'
    let bottom = ''
    for (let i = 0; i < n; i++) top += `L${i + 0.5} ${(10 - amp(i)).toFixed(2)}`
    for (let i = n - 1; i >= 0; i--) bottom += `L${i + 0.5} ${(10 + amp(i)).toFixed(2)}`
    d = `${top}L${n} 10${bottom}Z`
  }
  waveCache.set(s.id, d)
  return d
}

function instrumentText(s) {
  if (s.instrument === 'Unknown') return 'Unidentified'
  return s.instrument
}

function lengthText(seconds) {
  return seconds ? timecode(seconds) : '—'
}

/* ------------------------------------------------------------------- audio */

const player = new SamplePlayer()

const audio = reactive({
  base: null,
  token: null,
  nativeDrag: false,
  duration: 0,
  sampleRate: 0,
  channels: 0,
  loading: false,
  syncing: false,
  error: null,
})

const selection = ref(new Set()) // full paths; what a drag carries
const focusKey = ref(null) // the sample loaded in the transport
const playing = ref(false)

const waveEl = ref(null)
const timeEl = ref(null)
const tableWrap = ref(null)
const theadEl = ref(null)
const tbodyEl = ref(null)

// Deliberately outside Vue's reactivity: an AudioBuffer wrapped in a Proxy is
// both pointless (nothing renders its samples) and slow. The playhead too:
// it changes every frame, and a reactive one would re-render the list sixty
// times a second to move one line. draw() writes it to the DOM directly.
let buffer = null
let bars = null
let frame = 0
let previewSeq = 0
let startSeq = 0
let armedKey = null
let scrubbing = false
let position = 0

const focusRow = computed(() => (focusKey.value ? sampleById(focusKey.value) : null))
const focusPlan = computed(() => (focusRow.value ? syncPlan(focusRow.value) : null))

// The Identify panel follows the sample in the dock; a new one starts afresh.
watch(focusKey, () => {
  tryPitched.value = false
  copied.value = false
})

function audioUrl(key) {
  return `${audio.base}?token=${encodeURIComponent(audio.token)}&path=${encodeURIComponent(key)}`
}

function clearPreview() {
  previewSeq++
  stopPlayback()
  selection.value = new Set()
  anchorKey = null
  focusKey.value = null
  buffer = null
  bars = null
  audio.duration = 0
  audio.sampleRate = 0
  audio.channels = 0
  audio.error = null
  audio.loading = false
  draw()
}

async function preview(row, play) {
  const key = row.id
  focusKey.value = key
  audio.error = null

  if (!audio.base) {
    audio.error = 'The preview server is still starting.'
    return
  }

  const seq = ++previewSeq
  stopPlayback()
  audio.loading = true
  try {
    const decoded = await player.load(audioUrl(key), key)
    if (seq !== previewSeq) return // the user has already moved on
    buffer = decoded.buffer
    audio.duration = decoded.buffer.duration
    audio.channels = decoded.buffer.numberOfChannels
    // 0 when the header could not be read; the readout is hidden rather than
    // guessed, since decoded.buffer.sampleRate is the output device's rate.
    audio.sampleRate = decoded.rate
    measure()
    if (play) start(0)
    else draw()
  } catch (err) {
    if (seq !== previewSeq) return
    buffer = null
    bars = null
    audio.duration = 0
    audio.error = 'Could not preview this file — it may be corrupt or unreadable.'
    log(`Preview failed: ${row.file} — ${err.message}`, { open: false })
    draw()
  } finally {
    if (seq === previewSeq) audio.loading = false
  }
}

/** One peak per pixel column, so the waveform is redrawn on resize. */
function measure() {
  if (!buffer || !waveW) return
  bars = peaks(buffer, Math.max(64, Math.floor(waveW)))
  draw()
}

// Stretched copies of recently synced samples, so re-auditioning one -- or
// toggling loop -- does not stretch it again.
const variants = new Map()
const VARIANT_LIMIT = 12

async function playable(row, plan) {
  if (plan.scale === 1) return buffer
  const cacheKey = `${row.id}|${plan.scale.toFixed(5)}`
  const hit = variants.get(cacheKey)
  if (hit) {
    variants.delete(cacheKey)
    variants.set(cacheKey, hit)
    return hit
  }
  const out = await stretchBuffer(player.context(), buffer, plan.scale, row.type === 'Loop')
  variants.set(cacheKey, out)
  if (variants.size > VARIANT_LIMIT) variants.delete(variants.keys().next().value)
  return out
}

async function start(offset) {
  const row = focusRow.value
  if (!buffer || !row) return
  const seq = ++startSeq
  let plan = syncPlan(row)
  let source = buffer
  if (plan.scale !== 1) {
    audio.syncing = true
    try {
      source = await playable(row, plan)
    } catch (err) {
      log(`Sync failed for ${row.file}: ${err.message}`, { open: false })
      audio.error = 'Could not sync this sample — playing it as recorded.'
      plan = { ...plan, rate: 1, scale: 1, active: false }
      source = buffer
    }
    if (seq !== startSeq) return // superseded while stretching
    audio.syncing = false
  }
  player.setLoop(loopOn.value)
  player.setVolume(volume.value)
  player.play(source, offset, { rate: plan.rate, scale: plan.scale })
  playing.value = true
  position = offset
  if (!frame) frame = requestAnimationFrame(tick)
  if (plan.active) prepareSyncedFile(row, source, plan)
}

function stopPlayback() {
  startSeq++
  audio.syncing = false
  player.stop()
  playing.value = false
  position = 0
  if (frame) {
    cancelAnimationFrame(frame)
    frame = 0
  }
}

function tick() {
  position = player.position()
  draw()
  frame = player.playing ? requestAnimationFrame(tick) : 0
}

function togglePlay() {
  if (!buffer) return
  if (playing.value) {
    stopPlayback()
    draw()
  } else {
    start(position < audio.duration ? position : 0)
  }
}

// Enter: hit the pad again, from the top.
function playFromStart() {
  if (!buffer) return
  stopPlayback()
  start(0)
}

function toggleLoop() {
  loopOn.value = !loopOn.value
  player.setLoop(loopOn.value)
}

watch(volume, (v) => player.setVolume(v))

player.onEnded = () => {
  playing.value = false
  position = 0
  draw()
}

// A new tempo or key changes what the focused sample should sound like right
// now, not on the next click.
watch(
  () => [project.bpm, project.key, project.matchTempo, project.matchKey],
  () => {
    if (playing.value) start(player.position())
  }
)

/* -------------------------------------------------------------- synced drag */

// The synced render of the focused sample: what the dock's grip drags when
// tempo or key matching changed the sound. Built in the background as soon
// as a synced sample plays, so it is on disk before the hand reaches the grip.
const syncedFile = reactive({ key: null, path: null, busy: false })

function syncedName(row, plan) {
  const stem = row.file.replace(/\.[^.]+$/, '')
  const parts = []
  if (plan.tempo !== 1 && project.bpm) parts.push(`${project.bpm} BPM`)
  if (plan.shift && plan.landing) parts.push(keyName(plan.landing))
  return `${stem} (${parts.join(', ')}).wav`
}

async function prepareSyncedFile(row, stretched, plan) {
  if (!api?.write_render) return
  const key = `${row.id}|${plan.rate.toFixed(5)}|${plan.scale.toFixed(5)}`
  if (syncedFile.key === key && (syncedFile.path || syncedFile.busy)) return
  syncedFile.key = key
  syncedFile.path = null
  syncedFile.busy = true
  try {
    const baked = await renderAtRate(stretched, plan.rate)
    const path = await api.write_render(syncedName(row, plan), toBase64(encodeWav(baked)))
    if (syncedFile.key === key) syncedFile.path = path
  } catch (err) {
    log(`Could not write the synced render of ${row.file}: ${err.message}`, { open: false })
  } finally {
    if (syncedFile.key === key) syncedFile.busy = false
  }
}

const syncedReady = computed(() => {
  const row = focusRow.value
  const plan = focusPlan.value
  if (!row || !plan?.active || selection.value.size > 1) return false
  const key = `${row.id}|${plan.rate.toFixed(5)}|${plan.scale.toFixed(5)}`
  return syncedFile.key === key && Boolean(syncedFile.path)
})

/* ----------------------------------------------------------------- waveform */

// draw() runs on every animation frame while a sample plays. Everything it
// needs that is not the playhead — the canvas size, the two theme colors — is
// cached here, because reading either from the DOM per frame forces a style
// and layout flush sixty times a second to fetch values that change on resize
// and on theme, and never otherwise.
let waveW = 0
let waveH = 0
let waveIdle = '#000'
let wavePlayed = '#000'

function readWaveColors() {
  const canvas = waveEl.value
  if (!canvas) return
  const style = getComputedStyle(canvas)
  waveIdle = style.getPropertyValue('--wave-idle').trim()
  wavePlayed = style.getPropertyValue('--wave-played').trim()
}

function draw() {
  const fraction = audio.duration ? Math.min(1, position / audio.duration) : 0
  if (timeEl.value) timeEl.value.textContent = timecode(position)
  tbodyEl.value?.style.setProperty('--p', `${(fraction * 100).toFixed(2)}%`)

  const canvas = waveEl.value
  if (!canvas || !waveW || !waveH) return

  const width = waveW
  const height = waveH
  const dpr = window.devicePixelRatio || 1
  if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr)
  if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr)

  const g = canvas.getContext('2d')
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, width, height)

  const middle = height / 2

  if (!bars) {
    g.fillStyle = waveIdle
    g.fillRect(0, middle - 0.5, width, 1) // the transport's resting state
    return
  }

  const head = fraction * width
  const step = width / bars.length
  for (let i = 0; i < bars.length; i++) {
    const x = i * step
    const amplitude = Math.max(1, bars[i] * (height - 6))
    g.fillStyle = x < head ? wavePlayed : waveIdle
    g.fillRect(x, middle - amplitude / 2, Math.max(1, step), amplitude)
  }

  if (position > 0) {
    g.fillStyle = wavePlayed
    g.fillRect(Math.min(width - 1, head), 0, 1, height)
  }
}

function seek(event) {
  const canvas = waveEl.value
  if (!canvas || !audio.duration) return
  const rect = canvas.getBoundingClientRect()
  const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
  position = fraction * audio.duration
  draw()
}

// Scrubbing stops the sound and resumes at the release point, rather than
// restarting the source on every pointer move (which stutters).
function scrubStart(event) {
  if (!buffer) return
  scrubbing = playing.value
  if (playing.value) {
    player.stop()
    playing.value = false
  }
  event.currentTarget.setPointerCapture(event.pointerId)
  seek(event)
}

function scrubMove(event) {
  if (event.buttons) seek(event)
}

function scrubEnd(event) {
  event.currentTarget.releasePointerCapture(event.pointerId)
  if (scrubbing || autoPlay.value) start(position)
  scrubbing = false
}

// Keyboard parity for scrubbing: the waveform is otherwise mouse-only.
function scrub(direction) {
  if (!audio.duration) return
  const step = audio.duration * 0.05
  const to = Math.min(audio.duration, Math.max(0, position + direction * step))
  position = to
  if (playing.value) start(to)
  else draw()
}

/* ---------------------------------------------------------- virtual window */

// A sample library is the large, messy thing this app exists for, so the table
// renders only the rows the scroll port can show. Two spacer rows stand in for
// the rest, which keeps the scrollbar honest about the size of the result set.
const ROW_H = 36 // must match --row-h
const OVERSCAN = 6

const scrollTop = ref(0)
const viewportH = ref(0)
const headH = ref(0)

const rowCount = computed(() => sorted.value.length)

const windowStart = computed(() =>
  Math.max(0, Math.floor((scrollTop.value - headH.value) / ROW_H) - OVERSCAN)
)

const windowEnd = computed(() =>
  Math.min(
    rowCount.value,
    Math.max(
      windowStart.value,
      Math.ceil((scrollTop.value - headH.value + viewportH.value) / ROW_H) + OVERSCAN
    )
  )
)

const windowRows = computed(() => sorted.value.slice(windowStart.value, windowEnd.value))
const padTop = computed(() => windowStart.value * ROW_H)
const padBottom = computed(() => Math.max(0, (rowCount.value - windowEnd.value) * ROW_H))

const focusIndex = computed(() => sorted.value.findIndex((s) => s.id === focusKey.value))

// Exactly one row carries tabindex=0, so the grid is a single tab stop. That
// row is normally the focused one — but it can be scrolled out of the rendered
// window, and a window with no tabbable row drops the whole table out of the
// tab order. The topmost rendered row stands in when that happens.
const tabbableIndex = computed(() => {
  const focused = focusIndex.value
  const inWindow = focused >= windowStart.value && focused < windowEnd.value
  return inWindow ? focused : windowStart.value
})

function measureTable() {
  const wrap = tableWrap.value
  if (!wrap) return
  viewportH.value = wrap.clientHeight
  scrollTop.value = wrap.scrollTop
  headH.value = theadEl.value?.offsetHeight ?? 0
}

function onTableScroll() {
  scrollTop.value = tableWrap.value?.scrollTop ?? 0
  disarm()
}

/** Scroll row `index` just inside the port, clearing the sticky header. */
function scrollRowIntoView(index, center = false) {
  const wrap = tableWrap.value
  if (!wrap) return
  const top = headH.value + index * ROW_H
  let next = wrap.scrollTop
  if (center) next = top - headH.value - (wrap.clientHeight - headH.value - ROW_H) / 2
  else if (top < next + headH.value) next = top - headH.value
  else if (top + ROW_H > next + wrap.clientHeight) next = top + ROW_H - wrap.clientHeight
  next = Math.max(0, next)
  if (next === wrap.scrollTop) return
  wrap.scrollTop = next
  scrollTop.value = next // the scroll event is async; the window must not lag it
}

// A row that has been scrolled to may not be in the DOM until the next render.
async function focusRowAt(index) {
  await nextTick()
  tbodyEl.value?.querySelector(`tr[data-i="${index}"]`)?.focus({ preventScroll: true })
}

// A new filter is a new list: start at the top. A new order of the same list
// (a sort, a project change under "best fit") keeps the sample being
// auditioned in view, so changing the project key does not lose your place.
watch(
  () => [filters.scope, filters.type, filters.keys, filters.bpmMin, filters.bpmMax, filters.halfDouble,
    filters.instruments, filters.aiOnly, filters.tags, filters.tagMode, filters.search],
  () => {
    holdList = false
    if (clearing) clearing = false
    else cleared.value = null // a new filter replaces the one Undo would restore
    if (tableWrap.value) tableWrap.value.scrollTop = 0
    scrollTop.value = 0
  },
  { deep: true }
)

watch(
  () => [view.sortKey, view.sortDir, view.seed, project.bpm, project.key, project.matchKey, project.matchTempo],
  async () => {
    holdList = false
    await nextTick()
    const i = focusIndex.value
    if (i !== -1) scrollRowIntoView(i, true)
    else if (tableWrap.value) {
      tableWrap.value.scrollTop = 0
      scrollTop.value = 0
    }
  }
)

watch(rowCount, async () => {
  await nextTick()
  measureTable()
})

// While a scan streams rows in, new ones can land above the sample being
// auditioned ("recently added" grows at the top). The list holds still under
// the producer instead of sliding: the row being played, or else the top row
// in view, keeps its place on screen. A new filter or order is a new list
// and is left alone (the two watchers above clear `holdList`).
let holdList = true

watch(sorted, (rows, prev) => {
  const hold = holdList
  holdList = true
  const wrap = tableWrap.value
  if (!hold || !busy.value || !prev?.length || !wrap) return
  const top = wrap.scrollTop
  const first = Math.floor(top / ROW_H)
  const shown = Math.ceil((wrap.clientHeight - headH.value) / ROW_H)
  const playingAt = prev.findIndex((x) => x.id === focusKey.value)
  const anchorAt = playingAt >= first && playingAt < first + shown ? playingAt : top > 0 ? first : -1
  if (anchorAt === -1 || !prev[anchorAt]) return
  const id = prev[anchorAt].id
  const now = rows.findIndex((x) => x.id === id)
  if (now === -1 || now === anchorAt) return
  wrap.scrollTop = Math.max(0, top + (now - anchorAt) * ROW_H)
  scrollTop.value = wrap.scrollTop
}, { flush: 'post' })

/* -------------------------------------------------------------- selection */

// What ↑↓ and shift ranges walk: the list in its sort order, or in the map
// the samples of the open bubble, in the order the map draws them.
const mapEl = ref(null)
const mapRows = shallowRef([])
const mapPeek = ref(null) // the key of the dot under the pointer, for the wheel
const browseRows = computed(() => (viewMode.value === 'map' ? mapRows.value : sorted.value))

// Where a shift-click or shift-arrow range starts: the last row picked on
// its own, so extending one way and then the other pivots on the same row.
let anchorKey = null

function selectRow(s, index, event) {
  const key = s.id
  const next = new Set(selection.value)

  if (event.shiftKey && (anchorKey || focusKey.value)) {
    const rows = browseRows.value
    const anchor = rows.findIndex((x) => x.id === (anchorKey || focusKey.value))
    if (anchor !== -1) {
      const [from, to] = anchor < index ? [anchor, index] : [index, anchor]
      for (let i = from; i <= to; i++) next.add(rows[i].id)
      selection.value = next
      preview(s, autoPlay.value)
      return
    }
  }

  if (event.metaKey || event.ctrlKey) {
    if (next.has(key)) {
      next.delete(key)
      selection.value = next
      if (focusKey.value === key) stopPlayback()
      return
    }
    next.add(key)
    selection.value = next
    anchorKey = key
    preview(s, autoPlay.value)
    return
  }

  selection.value = new Set([key])
  anchorKey = key
  preview(s, true) // a deliberate click always makes a sound
}

function selectById(id, play) {
  const s = sampleById(id)
  if (!s) return
  selection.value = new Set([id])
  anchorKey = id
  preview(s, play)
  const i = sorted.value.findIndex((x) => x.id === id)
  if (i !== -1) nextTick(() => scrollRowIntoView(i))
}

/** ↑↓ from the row being auditioned; with `extend` (shift), the selection
    grows from the anchor to the new row instead of moving. */
function moveSelection(delta, takeFocus, extend = false) {
  const rows = browseRows.value
  if (!rows.length) return
  const current = rows.findIndex((x) => x.id === focusKey.value)
  const next =
    current === -1
      ? delta > 0
        ? 0
        : rows.length - 1
      : Math.min(rows.length - 1, Math.max(0, current + delta))

  const s = rows[next]
  const anchor = extend && current !== -1 ? rows.findIndex((x) => x.id === (anchorKey || focusKey.value)) : -1
  if (anchor !== -1) {
    const [from, to] = anchor < next ? [anchor, next] : [next, anchor]
    selection.value = new Set(rows.slice(from, to + 1).map((x) => x.id))
  } else {
    selection.value = new Set([s.id])
    anchorKey = s.id
  }
  preview(s, autoPlay.value)
  scrollRowIntoView(next)
  if (takeFocus) focusRowAt(next)
  // Focus stays where it was, so nothing else tells a screen reader which
  // sample is now playing.
  else announce(s)
}

function announce(s) {
  const facts = [s.file, s.type === 'Loop' ? 'loop' : 'one-shot', instrumentText(s)]
  if (s.key) facts.push(keyName(s.key, true))
  if (s.bpm) facts.push(`${s.bpm} BPM`)
  if (selection.value.size > 1) facts.push(`${selection.value.size} selected`)
  announcement.value = facts.join(', ')
}

/** Into the list from anywhere: the auditioned row, or the first one. Only
    ↓ from search plays on arrival; the skip link is navigation, not audition. */
function focusList(play = false) {
  if (viewMode.value === 'map' && sorted.value.length) {
    mapEl.value?.focus()
    if (play && !focusKey.value && mapRows.value.length) selectById(mapRows.value[0].id, autoPlay.value)
    return
  }
  let i = focusIndex.value
  if (i === -1) {
    if (!sorted.value.length) return
    i = 0
    selectById(sorted.value[0].id, play && autoPlay.value)
  }
  scrollRowIntoView(i)
  focusRowAt(i)
}

/** A dot clicked in the map: a row click, with the open bubble as the list. */
function pickFromMap(s, event) {
  selectRow(s, mapRows.value.indexOf(s), event)
}

// Back to the list, the sample being auditioned is where the eye lands.
watch(viewMode, async (mode) => {
  mapPeek.value = null
  if (mode !== 'list') return
  await nextTick()
  const i = focusIndex.value
  if (i !== -1) scrollRowIntoView(i, true)
})

function selectAll() {
  selection.value = new Set(sorted.value.map((s) => s.id))
}

async function reveal() {
  if (!focusKey.value || !requireApi()) return
  await api.reveal_file(focusKey.value)
}

const FILE_BROWSER = /Mac/.test(navigator.platform) ? 'Finder' : /Win/.test(navigator.platform) ? 'Explorer' : 'the file manager'

/** The grip's keyboard answer: the file a drag would carry, shown where it
    lives -- the synced render when there is one, the sample otherwise. */
async function revealDragTarget() {
  if (!requireApi()) return
  const path = syncedReady.value ? syncedFile.path : focusKey.value
  if (path) await api.reveal_file(path)
}

// The keys every part of the window shares. The grid adds row movement with
// focus; elsewhere the same arrows move the selection without stealing focus.
function commonKey(event, inGrid) {
  const k = event.key
  const mod = event.metaKey || event.ctrlKey || event.altKey
  const letter = letterKeys.value && !mod
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    event.preventDefault()
    moveSelection(k === 'ArrowDown' ? 1 : -1, inGrid, event.shiftKey)
  } else if (k === ' ') {
    event.preventDefault()
    togglePlay()
  } else if (k === 'Enter') {
    event.preventDefault()
    playFromStart()
  } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
    event.preventDefault()
    scrub(k === 'ArrowRight' ? 1 : -1)
  } else if (k === 'Escape') {
    stopPlayback()
    draw()
  } else if (letter && (k === 'l' || k === 'L')) {
    toggleLoop()
  } else if (letter && (k === 'f' || k === 'F')) {
    favoriteFocused()
  } else if (letter && (k === 't' || k === 'T') && focusRow.value) {
    event.preventDefault()
    tagEditor.value?.focus()
  } else if (letter && (k === 'k' || k === 'K') && focusGroup.value) {
    keepCopy()
  } else if ((k === 'a' || k === 'A') && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    selectAll()
  } else {
    return false
  }
  return true
}

// How the focused control got its focus. Clicked with the mouse, a wheel key,
// a tag chip or a checkbox has done its job, and the keys the status bar
// promises -- ↑↓, Space, Enter, ←→ -- go back to the list instead of
// operating that control again (and silently undoing the filter). Tabbed to,
// a control keeps its own keys.
let lastInput = 'key'
let focusByPointer = false
const SPENT = 'button, select, label, input[type="checkbox"], input[type="radio"], input[type="range"], .seg, .dock-grip'
const LIST_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter'])

function onPointerDownCapture() {
  lastInput = 'pointer'
}

function onFocusIn() {
  focusByPointer = lastInput === 'pointer'
}

function onKeydownCapture(event) {
  lastInput = 'key'
  if (event.key === 'Escape') hideTip()
  if (!focusByPointer || !LIST_KEYS.has(event.key) || event.metaKey || event.ctrlKey || event.altKey) return
  const el = event.target
  if (!el.matches?.(SPENT) || el.closest('.popover')) return
  if (sorted.value.length) {
    if (commonKey(event, Boolean(el.closest('[role="grid"]')))) event.stopPropagation()
  } else if (event.key === ' ' || event.key === 'Enter') {
    // Nothing to play, and the control must still not fire a second time:
    // a filter that just emptied the list would quietly switch itself off.
    event.preventDefault()
    event.stopPropagation()
  }
}

// The keys the grid owns. Bound to the table, not the body, because the column
// headers are inside it: a sort button holding focus must still answer to ↑↓ by
// moving into the rows, or the first Tab into the table is a dead end.
function onGridKey(event) {
  if (!sorted.value.length) return
  // Never steal the keys that operate the focused sort button.
  if (event.target.tagName === 'BUTTON' && (event.key === ' ' || event.key === 'Enter')) return
  commonKey(event, true)
}

// The same keys, but from anywhere else in the window: the transport should
// answer to space while the search field is not focused, without the table
// having to be. Inside the grid, the row handler above has already run.
function onKeydown(event) {
  const el = event.target
  const tag = el.tagName

  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) {
    if (event.key === 'Escape' && tag !== 'SELECT') el.blur()
    return
  }
  if (el.closest?.('.popover')) return
  // Search and the shortcut sheet answer from anywhere, the list included.
  const mod = event.metaKey || event.ctrlKey
  if ((letterKeys.value && event.key === '/' && !mod) || (mod && (event.key === 'f' || event.key === 'F'))) {
    event.preventDefault()
    searchEl.value?.focus()
    searchEl.value?.select()
    return
  }
  if (letterKeys.value && event.key === '?' && !mod && samples.value.length) {
    event.preventDefault()
    shortcutsOpen.value = true
    return
  }
  // The grid has its own handler; the key wheel stops the keys it uses.
  if (el.closest?.('[role="grid"]')) return
  // Never steal the keys that operate a focused control.
  if ((tag === 'BUTTON' || tag === 'A' || tag === 'LABEL') && (event.key === ' ' || event.key === 'Enter')) return
  if (!samples.value.length) return
  commonKey(event, false)
}

// ↓ or Enter in the search box goes to the results: type, then audition.
function onSearchKey(event) {
  if (event.key !== 'ArrowDown' && event.key !== 'Enter') return
  if (!sorted.value.length) return
  event.preventDefault()
  focusList(true)
}

/* ------------------------------------------------------------------- drag */

/** What a drag from `row` should carry: the whole selection, or just the row. */
function dragPaths(row) {
  const key = row.id
  if (selection.value.size > 1 && selection.value.has(key)) {
    return sorted.value.filter((x) => selection.value.has(x.id)).map((x) => x.id)
  }
  return [key]
}

/** The dock's grip carries the synced render when one is ready. */
function dockDragPaths() {
  if (syncedReady.value) return [syncedFile.path]
  return focusRow.value ? dragPaths(focusRow.value) : []
}

/** The grip's tooltip, per row, without walking the selection for each one. */
function gripTitle(s) {
  const many = selection.value.size > 1 && selection.value.has(s.id)
  return `Drag into your DAW — ${many ? `${selection.value.size} samples` : s.file}`
}

// On macOS the grip is shadowed by a native view that runs the real drag, so
// entering a row is what moves that view into place. It is never disarmed on
// row exit: the pointer moving onto the grip means moving onto the native
// view, and tearing it down there would make the grip flicker out from under
// the cursor. Leaving the table, or scrolling the rows out from under it, is
// what retires it.
async function armRow(paths, event) {
  if (!audio.nativeDrag || !api) return
  const grip = event.currentTarget.querySelector('.grip') ?? event.currentTarget
  if (!grip) return
  const rect = grip.getBoundingClientRect()
  armedKey = paths[0]
  // The overlay can only be built once the native view exists. If the backend
  // reports it never will, the grip becomes an ordinary HTML5 drag source.
  const armed = await api.arm_drag(paths, rect.left, rect.top, rect.width, rect.height)
  if (armed === false) audio.nativeDrag = false
}

function disarm() {
  if (!audio.nativeDrag || !api || !armedKey) return
  armedKey = null
  api.disarm_drag()
}

// Windows and Linux webviews can hand a file URI to the drop target directly;
// WKWebView cannot, which is what the native overlay above exists for.
function onDragStart(paths, event) {
  const uris = paths.map((p) => `file://${encodeURI(p.replace(/\\/g, '/'))}`)
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('text/uri-list', uris.join('\r\n'))
  event.dataTransfer.setData('text/plain', paths.join('\n'))
}

/* -------------------------------------------------------------- lifecycle */

let waveObserver = null
let tableObserver = null
let mainObserver = null
let scheme = null

function onRejection(e) {
  log(`UI error: ${e.reason}`)
}

function onSchemeChange() {
  readWaveColors()
  draw()
}

/* -------------------------------------------------------------------- tips */

// What a control needs explained (why Match key is waiting, what half and
// double time catches) shows on hover after a beat, and at once on keyboard
// focus: a native `title` reaches neither the keyboard nor, reliably, a screen
// reader. Every [data-tip] control points aria-describedby at the one tip
// element, which always holds the focused control's text, shown or not.
const tipEl = ref(null)
let tipFor = null
let tipTimer = 0

function showTip(el) {
  const box = tipEl.value
  if (!box || !el.isConnected || !el.dataset.tip) return
  box.textContent = el.dataset.tip
  box.hidden = false
  const r = el.getBoundingClientRect()
  const left = Math.min(window.innerWidth - box.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - box.offsetWidth / 2))
  const below = r.bottom + 6
  const top = below + box.offsetHeight > window.innerHeight - 8 ? r.top - 6 - box.offsetHeight : below
  box.style.left = `${left}px`
  box.style.top = `${top}px`
  tipFor = el
}

function hideTip() {
  clearTimeout(tipTimer)
  if (tipEl.value) tipEl.value.hidden = true
  tipFor = null
}

function onTipFocus(event) {
  const el = event.target.closest?.('[data-tip]')
  if (!el) return
  if (tipEl.value) tipEl.value.textContent = el.dataset.tip // read with the focus, set before it
  if (el.matches(':focus-visible')) showTip(el)
}

function onTipOver(event) {
  const el = event.target.closest?.('[data-tip]')
  if (!el || el === tipFor) return
  clearTimeout(tipTimer)
  tipTimer = setTimeout(() => showTip(el), 450)
}

function onTipOut(event) {
  const el = event.target.closest?.('[data-tip]')
  if (el && !el.contains(event.relatedTarget)) hideTip()
}

// Files dragged over the window from Finder or Explorer. The page only shows
// where to drop; the backend receives the drop, because only it can see the
// folder's real path. Without the preventDefault calls a webview opens a
// dropped file in place of the app.
let dragDepth = 0
const carriesFiles = (event) => [...(event.dataTransfer?.types || [])].includes('Files')

function onDragEnter(event) {
  if (!carriesFiles(event)) return
  dragDepth++
  dropping.value = true
}

function onDragOver(event) {
  if (!carriesFiles(event)) return
  event.preventDefault()
  event.dataTransfer.dropEffect = busy.value ? 'none' : 'copy'
}

function onDragLeave(event) {
  if (!carriesFiles(event)) return
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) dropping.value = false
}

function onDrop(event) {
  if (!carriesFiles(event)) return
  event.preventDefault()
  dragDepth = 0
  dropping.value = false
}

onMounted(() => {
  // The poll loop starts unconditionally: nothing about connecting to the
  // bridge may sit in front of it, or one startup hiccup kills all
  // feedback forever.
  scheduleNextPoll()
  window.addEventListener('unhandledrejection', onRejection)
  window.addEventListener('keydown', onKeydownCapture, true)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('pointerdown', onPointerDownCapture, true)
  window.addEventListener('focusin', onFocusIn)
  window.addEventListener('focusin', onTipFocus)
  window.addEventListener('focusout', hideTip)
  window.addEventListener('pointerover', onTipOver)
  window.addEventListener('pointerout', onTipOut)
  window.addEventListener('pointerdown', hideTip, true)
  window.addEventListener('scroll', hideTip, true)
  window.addEventListener('dragenter', onDragEnter)
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('drop', onDrop)

  readWaveColors()
  scheme = window.matchMedia('(prefers-color-scheme: dark)')
  scheme.addEventListener('change', onSchemeChange)

  // Python calls this when a press on the grip turns out to be a click.
  window.__selectSamplePath = (path) => selectById(path, true)
})

onUnmounted(() => {
  clearTimeout(pollTimer)
  clearTimeout(summaryTimer)
  window.removeEventListener('unhandledrejection', onRejection)
  window.removeEventListener('keydown', onKeydownCapture, true)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('pointerdown', onPointerDownCapture, true)
  window.removeEventListener('focusin', onFocusIn)
  window.removeEventListener('focusin', onTipFocus)
  window.removeEventListener('focusout', hideTip)
  window.removeEventListener('pointerover', onTipOver)
  window.removeEventListener('pointerout', onTipOut)
  window.removeEventListener('pointerdown', hideTip, true)
  window.removeEventListener('scroll', hideTip, true)
  window.removeEventListener('dragenter', onDragEnter)
  window.removeEventListener('dragover', onDragOver)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('drop', onDrop)
  scheme?.removeEventListener('change', onSchemeChange)
  waveObserver?.disconnect()
  tableObserver?.disconnect()
  mainObserver?.disconnect()
  player.dispose()
  delete window.__selectSamplePath
})

// The canvas lives in the dock, which only exists once there is a library.
// The bar count is tied to its width, so a resized window means a re-measured
// waveform, not a stretched one. contentRect is read from the observer entry
// rather than the element: it is the one place the size is already known
// without touching layout.
watch(waveEl, (canvas) => {
  waveObserver?.disconnect()
  if (!canvas) return
  waveObserver = new ResizeObserver(([entry]) => {
    waveW = entry.contentRect.width
    waveH = entry.contentRect.height
    if (buffer) measure()
    else draw()
  })
  waveObserver.observe(canvas)
  readWaveColors()
})

watch(mainEl, (el) => {
  mainObserver?.disconnect()
  if (!el) return
  mainObserver = new ResizeObserver(([entry]) => {
    mainW.value = entry.contentRect.width
  })
  mainObserver.observe(el)
})

// The scroll port only exists once there are rows to put in it.
watch(tableWrap, (wrap) => {
  tableObserver?.disconnect()
  if (!wrap) return
  tableObserver = new ResizeObserver(measureTable)
  tableObserver.observe(wrap)
  measureTable()
})

watch(logOpen, async (open) => {
  if (!open) return
  state.unread = 0
  await nextTick()
  if (logEl.value) logEl.value.scrollTop = logEl.value.scrollHeight
})

watch(() => state.logs.length, async () => {
  await nextTick()
  if (logEl.value) logEl.value.scrollTop = logEl.value.scrollHeight
})

// Filtering or sorting moves every row out from under the armed overlay.
watch([sorted, () => audio.nativeDrag], disarm)

const scanLine = computed(() => {
  const s = state.lastScan
  if (!s) return ''
  const parts = [`${s.done.toLocaleString()} analyzed`]
  if (s.reused) parts.push(`${s.reused.toLocaleString()} unchanged`)
  if (s.removed) parts.push(`${s.removed.toLocaleString()} removed`)
  return `Last scan: ${s.folder} — ${parts.join(' · ')}`
})

// What a clean scan found: the moment to show the analysis worked, in the
// facts a producer will sort by.
const scanReport = computed(() => {
  const s = state.summary
  if (!s?.clean) return ''
  const facts = []
  if (s.done) {
    const { keyed, keyless, percussive, bpm, ai } = s.stats
    facts.push(`${plural(s.done, 'sample')} analyzed`, `${keyed.toLocaleString()} with a key`)
    // Said only when true of this folder: drums and FX have no key to find,
    // so a keyless half is usually the kit, not a failure.
    if (keyless) facts.push(`${keyless.toLocaleString()} without one${percussive * 2 > keyless ? ', mostly drums and FX' : ''}`)
    facts.push(`${bpm.toLocaleString()} with a tempo`)
    if (ai) facts.push(`${ai.toLocaleString()} identified by AI`)
  }
  if (s.reused) facts.push(`${s.reused.toLocaleString()} unchanged`)
  if (s.removed) facts.push(`${s.removed.toLocaleString()} no longer on disk`)
  if (s.checked) facts.push(`${plural(s.checked, 'older sample')} checked for duplicates`)
  return s.done || s.removed || s.checked ? facts.join(' · ') : `no changes, ${plural(s.reused, 'sample')} up to date`
})

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'

// The full keyboard map, for the sheet the status bar opens. `letter` rows
// are the single-character shortcuts the producer can switch off.
const SHORTCUTS = [
  { keys: ['↑', '↓'], label: 'Browse the list' },
  { keys: ['⇧↑', '⇧↓'], label: 'Extend the selection' },
  { keys: ['Space'], label: 'Play or stop' },
  { keys: ['Enter'], label: 'Play from the start' },
  { keys: ['←', '→'], label: 'Scrub back or forward' },
  { keys: ['Esc'], label: 'Stop' },
  { keys: ['L'], label: 'Loop on or off', letter: true },
  { keys: ['F'], label: 'Favorite', letter: true },
  { keys: ['T'], label: 'Tag', letter: true },
  { keys: ['K'], label: 'Keep this copy of a duplicate', letter: true },
  { keys: [`${MOD}A`], label: 'Select every result' },
  { keys: ['/'], label: 'Search', letter: true },
  { keys: [`${MOD}F`], label: 'Search' },
  { keys: ['↓'], label: 'From search: go to the results' },
  { keys: ['?'], label: 'Show this list', letter: true },
  { keys: ['[', ']'], label: 'Map: choose a bubble' },
  { keys: ['+', '−'], label: 'Map: open or close a bubble' },
]

const gridKeysText = computed(
  () =>
    'Up and down arrows browse, shift extends the selection, Space plays or stops, Enter plays from the start, left and right arrows scrub' +
    (letterKeys.value ? ', F favorites, T tags, L loops.' : '.')
)

const isDemo = import.meta.env.DEV && Boolean(window.__demoBoot)
</script>

<template>
  <div class="app" :class="{ 'is-empty': !hasLibrary }">
    <button class="skip-link" v-if="hasLibrary" @click="focusList()">Skip to the sample {{ viewMode === 'map' ? 'map' : 'list' }}</button>

    <header class="topbar">
      <div class="brand">
        <Icon name="wave" />
        <span class="brand-name">Auxiox Northstar</span>
      </div>

      <label class="search-box" v-if="hasLibrary">
        <Icon name="search" />
        <input
          ref="searchEl"
          v-model="filters.search"
          type="search"
          placeholder="Search names, folders, tags"
          aria-label="Search samples by name, folder, instrument or tag"
          spellcheck="false"
          autocomplete="off"
          @keydown="onSearchKey"
        />
        <kbd v-if="!filters.search" aria-hidden="true">/</kbd>
      </label>

      <div class="project" role="group" aria-label="Project tempo and key" v-if="hasLibrary">
        <span class="project-label">Project</span>
        <label class="project-bpm">
          <input
            ref="projectBpmEl"
            class="field num-field"
            type="text"
            inputmode="numeric"
            :value="project.bpm ?? ''"
            placeholder="—"
            aria-label="Project tempo in BPM (↑↓ to nudge)"
            @change="setProjectBpm"
            @keydown="nudgeProjectBpm"
            @keydown.enter="$event.target.blur()"
          />
          <span class="unit" aria-hidden="true">BPM</span>
        </label>
        <label class="project-key">
          <span class="sr-only">Project key</span>
          <select ref="projectKeyEl" class="field select" v-model="project.key">
            <option :value="null">No key</option>
            <optgroup label="Minor">
              <option v-for="k in KEY_OPTIONS.minor" :key="keyId(k)" :value="keyId(k)">{{ keyName(k, true) }}</option>
            </optgroup>
            <optgroup label="Major">
              <option v-for="k in KEY_OPTIONS.major" :key="keyId(k)" :value="keyId(k)">{{ keyName(k, true) }}</option>
            </optgroup>
          </select>
        </label>
        <span class="project-divider" aria-hidden="true"></span>
        <button
          class="toggle"
          :class="{ on: project.matchTempo }"
          :aria-pressed="project.matchTempo ? 'true' : 'false'"
          :aria-disabled="project.bpm ? null : 'true'"
          :data-tip="project.bpm ? 'Loops play time-stretched to the project tempo' : 'Type a project tempo first'"
          aria-describedby="tip"
          @click="toggleMatchTempo"
        >
          <Icon name="tempo" /><span class="toggle-text">Match tempo</span><span class="toggle-short" aria-hidden="true">Tempo</span>
        </button>
        <button
          class="toggle"
          :class="{ on: project.matchKey }"
          :aria-pressed="project.matchKey ? 'true' : 'false'"
          :aria-disabled="project.key ? null : 'true'"
          :data-tip="
            project.key
              ? 'Keys that clash move to the nearest key that mixes with the project key. Keys that already mix play as recorded.'
              : 'Choose a project key first'
          "
          aria-describedby="tip"
          @click="toggleMatchKey"
        >
          <Icon name="key" /><span class="toggle-text">Match key</span><span class="toggle-short" aria-hidden="true">Key</span>
        </button>
      </div>

      <div class="top-actions" v-if="hasLibrary">
        <button
          ref="foldersBtn"
          class="btn"
          :aria-expanded="foldersOpen ? 'true' : 'false'"
          title="Library folders"
          @click="foldersOpen = !foldersOpen"
        >
          <Icon name="folder" />
          <span class="btn-text num">{{ folders.length }} {{ folders.length === 1 ? 'folder' : 'folders' }}</span>
        </button>
        <button class="btn" :disabled="busy" title="Add a folder of samples" @click="addFolder">
          <Icon name="plus" /><span class="btn-text">Add folder</span>
        </button>
        <button
          ref="exportBtn"
          class="btn"
          :disabled="busy"
          :aria-expanded="exportOpen ? 'true' : 'false'"
          title="Copy samples into organized folders"
          @click="exportOpen = !exportOpen"
        >
          <Icon name="export" /><span class="btn-text">Export</span>
        </button>
      </div>
    </header>

    <span class="sr-only" aria-live="polite">{{ statusAnnouncement }}</span>
    <span class="sr-only" aria-live="polite">{{ announcement }}</span>

    <div class="strip" v-if="busy || state.summary || state.error">
      <template v-if="busy">
        <span class="strip-label">
          <template v-if="state.status === 'copying'">Copying samples</template>
          <template v-else-if="state.status === 'listing'">Scanning “{{ state.folder }}”</template>
          <template v-else-if="state.status === 'checking'">Checking for duplicates</template>
          <template v-else-if="state.status === 'cleaning'">Moving copies to the Trash</template>
          <template v-else>Analyzing “{{ state.folder }}”</template>
        </span>
        <div
          class="progress"
          :class="{ indeterminate: state.status === 'listing' }"
          role="progressbar"
          :aria-label="PROGRESS_LABEL[state.status] || 'Analysis progress'"
          :aria-valuemin="0"
          :aria-valuemax="100"
          :aria-valuenow="state.status === 'listing' ? null : pct"
        >
          <div class="fill" :style="state.status === 'listing' ? null : { transform: `scaleX(${pct / 100})` }"></div>
        </div>
        <span class="pct num">
          <template v-if="state.status === 'listing'">Finding files…</template>
          <template v-else>{{ state.done.toLocaleString() }} of {{ state.total.toLocaleString() }} · {{ pct }}%</template>
        </span>
        <!-- Neutral, not danger: stopping keeps everything analyzed so far.
             A clean-up is a few renames; it runs to the end, and Undo
             takes it back. -->
        <button class="btn small" v-if="state.status !== 'cleaning'" @click="cancel">Cancel</button>
      </template>

      <template v-else-if="state.summary">
        <span class="strip-msg" role="status">
          <template v-if="state.summary.op === 'remove'">
            Removed “{{ state.summary.folder }}” and its {{ plural(state.summary.count, 'sample') }} from the
            library. The files are still on disk.
          </template>
          <template v-else-if="state.summary.op === 'check'">
            <template v-if="state.summary.cancelled">
              Duplicate check stopped — {{ state.summary.checked.toLocaleString() }} of
              {{ state.summary.total.toLocaleString() }} samples checked.
            </template>
            <template v-else>
              Checked {{ plural(state.summary.checked, 'sample') }} for duplicates.
              {{ dupes.copies ? `The library holds ${copyWord(dupes.copies)} of other samples.` : 'No copies found.' }}
            </template>
            <span class="strip-failed" v-if="!state.summary.cancelled && state.summary.errors">
              {{ state.summary.errors }} could not be read — see the log.
            </span>
          </template>
          <template v-else-if="state.summary.op === 'clean'">
            Moved {{ copyWord(state.summary.moved) }} to the Trash. The kept copies carry their favorites, tags
            and song lookups.
            <span class="strip-failed" v-if="state.summary.failed">{{ state.summary.failed }} could not be moved — see the log.</span>
            <span class="strip-failed" v-if="state.summary.skipped">
              {{ state.summary.skipped }} skipped: changed on disk since they were checked.
            </span>
          </template>
          <template v-else-if="state.summary.op === 'unclean'">
            Put {{ copyWord(state.summary.restored) }} back where {{ state.summary.restored === 1 ? 'it was' : 'they were' }}.
            <span class="strip-failed" v-if="state.summary.failed">{{ state.summary.failed }} could not be put back — see the log.</span>
          </template>
          <template v-else-if="state.summary.clean">
            Scanned “{{ state.summary.folder }}”: <span class="num">{{ scanReport }}</span>.
          </template>
          <template v-else-if="state.summary.op === 'copy'">
            <template v-if="state.summary.cancelled">
              Copy cancelled — {{ state.summary.copied }} of {{ state.summary.total }} samples copied.
            </template>
            <template v-else>
              Copied {{ state.summary.copied.toLocaleString() }} of {{ state.summary.total.toLocaleString() }}
              samples into organized folders. Originals untouched.
            </template>
            <span class="strip-failed" v-if="state.summary.failed">{{ state.summary.failed }} failed — see the log.</span>
          </template>
          <template v-else-if="state.summary.found === 0">
            No audio files in “{{ state.summary.folder }}”. Supported: WAV, AIFF, FLAC, MP3.
          </template>
          <template v-else-if="state.summary.cancelled">
            Scan of “{{ state.summary.folder }}” cancelled — {{ state.summary.done }} of
            {{ state.summary.total }} new samples analyzed and kept.
          </template>
          <template v-else>
            Scanned “{{ state.summary.folder }}”:
            <span class="strip-failed">{{ state.summary.errors }} of {{ state.summary.total }} files could not be read</span>
            — see the log.
          </template>
        </span>
        <button class="btn small" v-if="state.summary.op === 'copy' && state.summary.copied" @click="openOutput">
          Open folder
        </button>
        <button class="btn small" v-if="state.summary.op === 'remove'" :disabled="busy" @click="undoRemove">Undo</button>
        <button class="btn small" v-if="state.summary.op === 'clean' && state.summary.moved" :disabled="busy" @click="undoClean">
          Undo
        </button>
        <button
          class="btn small"
          v-if="state.summary.op === 'check' && dupes.copies && !inDupes"
          @click="filters.scope = 'duplicates'"
        >
          Show duplicates
        </button>
        <button class="icon-btn small" aria-label="Dismiss" @click="setSummary(null)"><Icon name="x" /></button>
      </template>

      <span class="strip-error" v-if="state.error && !busy" role="alert">
        {{ state.error }}
        <button class="icon-btn small" aria-label="Dismiss" @click="state.error = null"><Icon name="x" /></button>
      </span>
    </div>

    <div class="body" v-if="hasLibrary">
      <aside class="rail" aria-label="Filters">
        <nav class="rail-nav" aria-label="Library">
          <button
            class="nav-item"
            :class="{ active: filters.scope === 'all' }"
            :aria-current="filters.scope === 'all' ? 'true' : null"
            @click="filters.scope = 'all'"
          >
            <Icon name="library" /> All samples
            <span class="count">{{ samples.length.toLocaleString() }}</span>
          </button>
          <button
            class="nav-item"
            :class="{ active: filters.scope === 'favorites' }"
            :aria-current="filters.scope === 'favorites' ? 'true' : null"
            @click="filters.scope = 'favorites'"
          >
            <Icon name="heart" /> Favorites
            <span class="count">{{ favorites.size.toLocaleString() }}</span>
          </button>
          <!-- The count is the files the library could do without: every
               copy but the one each sample keeps. -->
          <button
            class="nav-item"
            :class="{ active: inDupes }"
            :aria-current="inDupes ? 'true' : null"
            @click="filters.scope = 'duplicates'"
          >
            <Icon name="copies" /> Duplicates
            <span class="count">{{ dupes.copies.toLocaleString() }}<span class="sr-only"> copies</span></span>
          </button>
        </nav>

        <section class="facet" aria-labelledby="facet-key">
          <header class="facet-head">
            <h2 id="facet-key" class="label">Key</h2>
            <button v-if="filters.keys.length" class="link-btn" @click="filters.keys = []">Clear</button>
          </header>
          <KeyWheel
            :counts="facets.keyCounts"
            :keyless="facets.keyless"
            :selected="filters.keys"
            :project-key="project.key"
            :peek="mapPeek"
            @toggle="(id) => (filters.keys = toggleIn(filters.keys, id))"
            @select="(ids) => (filters.keys = ids)"
          />
        </section>

        <section class="facet" aria-labelledby="facet-bpm">
          <header class="facet-head">
            <h2 id="facet-bpm" class="label">BPM</h2>
            <button
              v-if="filters.bpmMin !== null || filters.bpmMax !== null"
              class="link-btn"
              @click="(filters.bpmMin = null), (filters.bpmMax = null)"
            >
              Clear
            </button>
          </header>
          <BpmRange
            :hist="facets.bpmHist"
            v-model:min="filters.bpmMin"
            v-model:max="filters.bpmMax"
            v-model:halfDouble="filters.halfDouble"
            :project-bpm="project.bpm"
          />
        </section>

        <section class="facet" aria-labelledby="facet-inst">
          <header class="facet-head">
            <h2 id="facet-inst" class="label">Instrument</h2>
            <button v-if="filters.instruments.length" class="link-btn" @click="filters.instruments = []">Clear</button>
          </header>
          <InstrumentFacet
            :families="families"
            :counts="facets.instCounts"
            :family-counts="facets.familyCounts"
            :selected="filters.instruments"
            @set="(ids) => (filters.instruments = ids)"
          />
          <div class="facet-foot">
            <button
              class="chip mini"
              :class="{ active: filters.aiOnly }"
              :aria-pressed="filters.aiOnly ? 'true' : 'false'"
              data-tip="Only samples whose instrument the AI listener named — worth a second listen"
              aria-describedby="tip"
              @click="filters.aiOnly = !filters.aiOnly"
            >
              AI-identified only <span class="chip-count">{{ facets.aiCount.toLocaleString() }}</span>
            </button>
          </div>
        </section>

        <section class="facet" aria-labelledby="facet-tags">
          <header class="facet-head">
            <h2 id="facet-tags" class="label">Tags</h2>
            <div class="seg-control mini" role="radiogroup" aria-label="Match tags" v-if="filters.tags.length > 1">
              <button
                v-for="m in ['any', 'all']"
                :key="m"
                role="radio"
                :aria-checked="filters.tagMode === m ? 'true' : 'false'"
                :class="{ on: filters.tagMode === m }"
                @click="filters.tagMode = m"
              >
                {{ m === 'any' ? 'Any' : 'All' }}
              </button>
            </div>
            <button v-if="filters.tags.length" class="link-btn" @click="filters.tags = []">Clear</button>
          </header>
          <TagFacet
            :counts="facets.tagCounts"
            :selected="filters.tags"
            :custom="allCustomTags"
            :auto="autoTagList"
            @toggle="(t) => (filters.tags = toggleIn(filters.tags, t))"
          />
        </section>
      </aside>

      <main class="main" :class="{ compact: mainW < 1000 }" ref="mainEl">
        <div class="listbar">
          <div class="seg-control" role="radiogroup" aria-label="Sample type">
            <button
              v-for="t in TYPES"
              :key="t.id"
              role="radio"
              :aria-checked="filters.type === t.id ? 'true' : 'false'"
              :class="{ on: filters.type === t.id }"
              @click="filters.type = t.id"
            >
              {{ t.label }}
              <span class="count">{{ (t.id === 'all' ? facets.typeCounts.all : facets.typeCounts[t.id]).toLocaleString() }}</span>
            </button>
          </div>

          <div class="tokens" v-if="tokens.length">
            <button
              v-for="t in tokens"
              :key="t.id"
              class="token"
              :aria-label="`Remove filter: ${t.icon === 'tag' ? 'tag ' : ''}${t.label}`"
              @click="t.remove()"
            >
              <Icon v-if="t.icon" :name="t.icon" class="token-kind" />{{ t.label }}
              <span class="token-count num" v-if="t.count !== undefined">{{ t.count.toLocaleString() }}</span>
              <Icon name="x" />
            </button>
            <button class="link-btn" @click="clearAll">Clear all</button>
          </div>
          <div class="tokens" v-else-if="cleared" role="status">
            <span class="cleared-note">Filters cleared.</span>
            <button class="link-btn" @click="undoClear">Undo</button>
          </div>

          <div class="listbar-end">
            <!-- Quiet while a scan streams rows in: a count read out every
                 150ms is noise, not status. -->
            <span class="result-count num" :aria-live="busy ? 'off' : 'polite'">
              {{ sorted.length.toLocaleString() }} {{ sorted.length === 1 ? 'sample' : 'samples' }}
            </span>
            <!-- The count of folded copies is also the way to list them. -->
            <button
              class="link-btn fold-toggle num"
              v-if="foldable && (!view.fold || listing.hidden.size)"
              :aria-pressed="view.fold ? 'true' : 'false'"
              :data-tip="view.fold
                ? 'Copies of a sample sit folded under the copy kept. Click to list every file.'
                : 'Show each sample once, with its copies folded under it'"
              aria-describedby="tip"
              @click="view.fold = !view.fold"
            >
              {{ view.fold ? `${copyWord(listing.hidden.size)} folded` : 'Fold copies' }}
            </button>
            <label class="sort" v-if="viewMode === 'map'">
              <span class="sr-only">Group the map by</span>
              <select class="field select" v-model="mapGroup">
                <option v-for="g in MAP_GROUPS" :key="g.id" :value="g.id">{{ g.label }}</option>
              </select>
            </label>
            <label class="sort" v-else :title="sortHint">
              <span class="sr-only">Sort by</span>
              <select class="field select" :value="view.sortKey" :aria-description="sortHint" @change="onSortSelect">
                <option
                  v-for="s in SORTS"
                  :key="s.id"
                  :value="s.id"
                  :disabled="s.needsProject && !hasProject"
                >
                  {{ s.label }}
                </option>
              </select>
            </label>
            <button
              v-if="viewMode === 'list' && view.sortKey === 'random'"
              class="icon-btn small"
              aria-label="Shuffle again"
              title="Shuffle again"
              @click="view.seed++"
            >
              <Icon name="shuffle" />
            </button>
            <button
              v-else-if="viewMode === 'list'"
              class="icon-btn small"
              :aria-label="view.sortDir === 1 ? 'Ascending — reverse order' : 'Descending — reverse order'"
              :title="view.sortDir === 1 ? 'Ascending' : 'Descending'"
              @click="view.sortDir = -view.sortDir"
            >
              <Icon :name="view.sortDir === 1 ? 'arrow-up' : 'arrow-down'" />
            </button>
            <div class="seg-control view-switch" role="radiogroup" aria-label="View">
              <button
                v-for="m in VIEW_MODES"
                :key="m.id"
                role="radio"
                :aria-checked="viewMode === m.id ? 'true' : 'false'"
                :class="{ on: viewMode === m.id }"
                @click="viewMode = m.id"
              >
                <Icon :name="m.icon" />
                <span class="view-switch-text">{{ m.label }}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="dupebar" v-if="inDupes && dupes.copies && rowCount">
          <p class="dupebar-text">
            <span class="num">{{ plural(cleanupPlan.length, 'sample') }}</span> with copies ·
            <span class="num">{{ copyWord(cleanCount) }}</span> to clean up. The copy marked Kept stays.
            <template v-if="dupes.unchecked">
              · <span class="num">{{ plural(dupes.unchecked, 'older sample') }}</span> not checked yet.
            </template>
          </p>
          <button
            class="btn small"
            v-if="dupes.unchecked"
            :disabled="busy"
            data-tip="Samples analyzed by an earlier version have no fingerprint yet. Checking reads each file once and changes nothing."
            aria-describedby="tip"
            @click="checkDuplicates"
          >
            Check {{ dupes.unchecked.toLocaleString() }}
          </button>
          <button
            ref="cleanBtn"
            class="btn small danger"
            :disabled="busy || !cleanCount"
            :aria-expanded="cleanOpen ? 'true' : 'false'"
            @click="cleanOpen = !cleanOpen"
          >
            <Icon name="trash" />Move {{ copyWord(cleanCount) }} to the Trash…
          </button>
        </div>

        <p id="list-keys" class="sr-only">{{ gridKeysText }}</p>
        <CatalogMap
          v-if="viewMode === 'map' && rowCount"
          ref="mapEl"
          :samples="mapSamples"
          :group-by="mapGroup"
          :folders="folders"
          :selection="selection"
          :focus-key="focusKey"
          :mix-key="focusRow?.key || null"
          v-model:mixes="mapMixes"
          :root-label="mapRootLabel"
          :busy="busy"
          @pick="pickFromMap"
          @order="(rows) => (mapRows = rows)"
          @peek="(id) => (mapPeek = id)"
        />
        <section class="table-wrap" v-else ref="tableWrap" @scroll.passive="onTableScroll" @pointerleave="disarm">
          <table
            v-if="rowCount"
            role="grid"
            aria-label="Samples"
            aria-describedby="list-keys"
            :style="tableStyle"
            :aria-rowcount="rowCount + 1"
            @keydown="onGridKey"
          >
            <colgroup>
              <col class="col-grip" />
              <col class="col-fav" />
              <col class="col-file" />
              <col class="col-where" v-if="inDupes" />
              <col class="col-wave" v-else />
              <col class="col-type" />
              <col class="col-instrument" v-if="showInstrument && !inDupes" />
              <col class="col-key" />
              <col class="col-bpm" />
              <col class="col-duration" />
              <col class="col-tags" v-if="showTags" />
            </colgroup>
            <thead ref="theadEl">
              <tr>
                <th class="c-grip"><span class="sr-only">Drag to DAW</span></th>
                <th class="c-fav"><span class="sr-only">Favorite</span></th>
                <th
                  v-for="col in visibleColumns"
                  :key="col.key"
                  :class="[`c-${col.key}`, { num: col.num }]"
                  :aria-sort="col.sort && view.sortKey === col.sort ? (view.sortDir === 1 ? 'ascending' : 'descending') : null"
                >
                  <button v-if="col.sort" class="th-btn" @click="setSort(col.sort)">
                    {{ col.label }}
                    <Icon
                      v-if="view.sortKey === col.sort"
                      class="arrow"
                      :name="view.sortDir === 1 ? 'arrow-up' : 'arrow-down'"
                    />
                  </button>
                  <span v-else class="th-text">{{ col.label }}</span>
                </th>
              </tr>
            </thead>
            <tbody ref="tbodyEl">
              <tr class="spacer" v-if="padTop" aria-hidden="true">
                <td :colspan="visibleColumns.length + 2" :style="{ height: `${padTop}px` }"></td>
              </tr>
              <tr
                v-for="(s, i) in windowRows"
                :key="s.id"
                class="row"
                :data-i="windowStart + i"
                :aria-rowindex="windowStart + i + 2"
                :tabindex="windowStart + i === tabbableIndex ? 0 : -1"
                :class="{ selected: selection.has(s.id), focused: focusKey === s.id }"
                :aria-selected="selection.has(s.id) ? 'true' : 'false'"
                @click="selectRow(s, windowStart + i, $event)"
                @pointerenter="armRow(dragPaths(s), $event)"
              >
                <td class="c-grip">
                  <span
                    class="grip"
                    :draggable="!audio.nativeDrag"
                    :title="gripTitle(s)"
                    @dragstart="onDragStart(dragPaths(s), $event)"
                  >
                    <svg viewBox="0 0 10 16" aria-hidden="true">
                      <g fill="currentColor">
                        <circle cx="3" cy="3" r="1.2" /><circle cx="7" cy="3" r="1.2" />
                        <circle cx="3" cy="8" r="1.2" /><circle cx="7" cy="8" r="1.2" />
                        <circle cx="3" cy="13" r="1.2" /><circle cx="7" cy="13" r="1.2" />
                      </g>
                    </svg>
                  </span>
                </td>
                <td class="c-fav">
                  <button
                    class="fav-btn"
                    :class="{ on: favorites.has(s.id) }"
                    tabindex="-1"
                    :aria-pressed="favorites.has(s.id) ? 'true' : 'false'"
                    :aria-label="`Favorite ${s.file}`"
                    @click.stop="toggleFavorite([s.id], !favorites.has(s.id))"
                  >
                    <Icon :name="favorites.has(s.id) ? 'heart-fill' : 'heart'" />
                  </button>
                </td>
                <td class="c-file">
                  <span
                    class="file-name mono"
                    :class="{ 'is-copy': metaOf(s) && !metaOf(s).head }"
                    :title="metaOf(s) ? s.id : s.file"
                  >
                    <Icon v-if="playing && focusKey === s.id" name="play" class="playing-mark" />
                    <span class="sr-only" v-if="playing && focusKey === s.id">Playing: </span>
                    <span class="name-head">{{ nameParts(s.file)[0] }}</span><span class="name-tail">{{ nameParts(s.file)[1] }}</span>
                    <template v-if="metaOf(s)">
                      <!-- Folded copies open from here with the mouse; from the
                           keyboard, from the dock's copies chip. -->
                      <button
                        v-if="metaOf(s).head && !inDupes"
                        class="fold-chip num"
                        tabindex="-1"
                        :aria-expanded="metaOf(s).open ? 'true' : 'false'"
                        :aria-label="`${metaOf(s).open ? 'Fold' : 'Show'} ${copyWord(metaOf(s).count - 1)} of ${s.file}`"
                        :title="`${copyWord(metaOf(s).count - 1)} of this sample elsewhere in the library`"
                        @click.stop="toggleExpanded(metaOf(s).group)"
                      >
                        <Icon :name="metaOf(s).open ? 'chevron-down' : 'chevron-right'" />{{ metaOf(s).count - 1 }}
                      </button>
                      <span class="copy-where" v-if="!inDupes && !metaOf(s).head">
                        <span class="sr-only">in </span><bdi dir="ltr">{{ whereOf(s) }}</bdi>
                      </span>
                    </template>
                  </span>
                </td>
                <td class="c-where" v-if="inDupes" :title="s.path">
                  <span class="where-cell">
                    <span class="where-mark">
                      <span class="kept-mark" v-if="isKept(s)">Kept</span>
                      <button v-else class="keep-btn" tabindex="-1" @click.stop="keepCopy(s.id)">Keep this</button>
                    </span>
                    <bdi class="where-path mono" dir="ltr">{{ whereOf(s) }}</bdi>
                  </span>
                </td>
                <td class="c-wave" v-else>
                  <span class="row-wave">
                    <svg viewBox="0 0 128 20" preserveAspectRatio="none" aria-hidden="true">
                      <path :d="wavePath(s)" />
                    </svg>
                    <svg
                      v-if="focusKey === s.id"
                      class="played"
                      viewBox="0 0 128 20"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path :d="wavePath(s)" />
                    </svg>
                  </span>
                </td>
                <td class="c-type">
                  <span class="tag" :class="s.type === 'Loop' ? 'loop' : 'oneshot'">
                    {{ s.type === 'Loop' ? 'Loop' : 'One-shot' }}
                  </span>
                </td>
                <td class="c-instrument" v-if="showInstrument && !inDupes">
                  <span class="cell-text" :class="{ dim: s.instrument === 'Unknown' }">{{ instrumentText(s) }}</span>
                  <span class="tag ai" v-if="s.ai" title="Identified by the AI listener">AI</span>
                </td>
                <td class="c-key">
                  <template v-if="s.key">
                    <span class="key-dot" :style="{ '--key': keyColor(s.key) }" :title="camelot(s.key)"></span>{{ keyName(s.key) }}
                    <span class="shift num" v-if="rowShift(s)" :title="shiftTitle(s)">
                      {{ signed(rowShift(s)) }}
                    </span>
                  </template>
                  <template v-else><span class="dim" aria-hidden="true">—</span><span class="sr-only">no key</span></template>
                </td>
                <td class="c-bpm num">
                  <template v-if="s.bpm">{{ s.bpm }}</template>
                  <template v-else><span class="dim" aria-hidden="true">—</span><span class="sr-only">no BPM</span></template>
                </td>
                <td class="c-duration num">{{ lengthText(s.duration) }}</td>
                <td class="c-tags" v-if="showTags">
                  <button
                    v-for="t in tagsOf(s).slice(0, 2)"
                    :key="t"
                    class="tchip mini"
                    :class="{ own: customTags.get(s.id)?.includes(t), active: filters.tags.includes(t) }"
                    tabindex="-1"
                    :title="filters.tags.includes(t) ? `Filtering by ${t}` : `Show samples tagged ${t}`"
                    @click.stop="filterByTag(t)"
                  >{{ t }}</button>
                  <span class="tag-more num" v-if="tagsOf(s).length > 2">+{{ tagsOf(s).length - 2 }}</span>
                </td>
              </tr>
              <tr class="spacer" v-if="padBottom" aria-hidden="true">
                <td :colspan="visibleColumns.length + 2" :style="{ height: `${padBottom}px` }"></td>
              </tr>
            </tbody>
          </table>

          <div class="empty" v-else>
            <div class="empty-state" v-if="inDupes && !dupes.copies">
              <Icon name="copies" class="empty-icon" />
              <template v-if="dupes.unchecked">
                <h2>No duplicates found yet</h2>
                <p>
                  {{ plural(dupes.unchecked, 'sample') }} analyzed by an earlier version of the app
                  {{ dupes.unchecked === 1 ? 'has' : 'have' }} not been checked. Checking reads each file once and
                  changes nothing.
                </p>
                <button class="btn" :disabled="busy" @click="checkDuplicates">
                  Check {{ plural(dupes.unchecked, 'sample') }}
                </button>
              </template>
              <template v-else>
                <h2>No duplicates</h2>
                <p>
                  Every sample in the library is the only copy of its audio. A copy is the same file, or the same
                  audio saved in another format, like a WAV and its FLAC.
                </p>
                <button class="btn" @click="filters.scope = 'all'">Show all samples</button>
              </template>
            </div>
            <div class="empty-state" v-else-if="filters.scope === 'favorites' && !favorites.size">
              <Icon name="heart" class="empty-icon" />
              <h2>No favorites yet</h2>
              <p>Press F or click the heart on a sample to keep it here.</p>
              <button class="btn" @click="filters.scope = 'all'">Show all samples</button>
            </div>
            <div class="empty-state" v-else-if="tokens.length === 1 && tokens[0].id === 'search'">
              <h2>No samples match {{ tokens[0].label }}</h2>
              <p>Search looks in file names, folder names, instruments and tags.</p>
              <button class="btn" @click="filters.search = ''">Clear the search</button>
            </div>
            <div class="empty-state" v-else>
              <h2>Nothing matches these filters</h2>
              <p v-if="tokens.length">Remove one to see more:</p>
              <p v-else>
                No {{ filters.type === 'Loop' ? 'loops' : 'one-shots' }}{{
                  filters.scope === 'favorites' ? ' among your favorites' : inDupes ? ' with copies' : ' in the library'
                }}.
              </p>
              <div class="tokens center" v-if="tokens.length">
                <button
                  v-for="t in tokens"
                  :key="t.id"
                  class="token"
                  :aria-label="`Remove filter: ${t.icon === 'tag' ? 'tag ' : ''}${t.label}`"
                  @click="t.remove()"
                >
                  <Icon v-if="t.icon" :name="t.icon" class="token-kind" />{{ t.label }}
                  <span class="token-count num" v-if="t.count !== undefined">{{ t.count.toLocaleString() }}</span>
                  <Icon name="x" />
                </button>
              </div>
              <button class="btn" @click="clearAll">Clear all filters</button>
            </div>
          </div>
        </section>
      </main>
    </div>

    <main class="onboard" v-else>
      <div class="empty-state" v-if="state.loading">
        <p class="dim">Opening your library…</p>
      </div>
      <div class="empty-state" v-else-if="busy">
        <svg class="empty-wave" viewBox="0 0 48 24" aria-hidden="true">
          <g fill="currentColor">
            <rect x="2" y="9" width="3" height="6" rx="1.5" />
            <rect x="9" y="5" width="3" height="14" rx="1.5" />
            <rect x="16" y="1" width="3" height="22" rx="1.5" />
            <rect x="23" y="7" width="3" height="10" rx="1.5" />
            <rect x="30" y="3" width="3" height="18" rx="1.5" />
            <rect x="37" y="8" width="3" height="8" rx="1.5" />
            <rect x="44" y="10" width="3" height="4" rx="1.5" />
          </g>
        </svg>
        <h2>Scanning “{{ state.folder }}”</h2>
        <p>Samples appear here as they finish analyzing.</p>
      </div>
      <div class="empty-state first-run" v-else>
        <!-- The map the library will be browsed by, before there is anything
             on it: analysis fills these keys in. -->
        <div class="onboard-wheel" inert aria-hidden="true">
          <KeyWheel :counts="new Map()" :keyless="0" :selected="[]" preview />
        </div>
        <h2>Build your sample library</h2>
        <p>
          Add a folder of samples. Each one is analyzed on this computer for BPM, key,
          instrument, and loop or one-shot, then saved here so the library opens
          instantly next time.
        </p>
        <button class="btn primary" @click="addFolder"><Icon name="plus" /> Add a sample folder</button>
        <p class="empty-meta">
          Or drop a folder anywhere in this window. Originals are never moved or modified.
          WAV, AIFF, FLAC, MP3.
        </p>
      </div>
    </main>

    <section class="dock" v-if="hasLibrary" aria-label="Sample preview">
      <div class="dock-head" :class="{ crowded: focusGroup || focusMatch }">
        <template v-if="focusRow">
          <button
            class="fav-btn dock-fav"
            :class="{ on: favorites.has(focusRow.id) }"
            :aria-pressed="favorites.has(focusRow.id) ? 'true' : 'false'"
            :aria-label="`Favorite ${focusRow.file} (F)`"
            @click="favoriteFocused"
          >
            <Icon :name="favorites.has(focusRow.id) ? 'heart-fill' : 'heart'" />
          </button>
          <span class="dock-name mono" :title="focusKey">
            <span class="name-head">{{ nameParts(focusRow.file)[0] }}</span><span class="name-tail">{{ nameParts(focusRow.file)[1] }}</span>
          </span>
          <span
            class="sync-chip"
            v-if="focusIndex === -1 && listing.hidden.has(focusRow.id)"
            title="This copy is folded under the copy kept; ↑ and ↓ continue from the top of the list"
          >Folded copy</span>
          <span
            class="sync-chip"
            v-else-if="focusIndex === -1"
            title="The filters hide this sample; ↑ and ↓ continue from the top of the list"
          >Not in current filter</span>
          <span class="tag" :class="focusRow.type === 'Loop' ? 'loop' : 'oneshot'">
            {{ focusRow.type === 'Loop' ? 'Loop' : 'One-shot' }}
          </span>
          <!-- Instrument, key and tempo stay at every width: they are what a
               narrow list drops. Length and format give way first. -->
          <span class="dock-facts">
            <span :class="{ dim: focusRow.instrument === 'Unknown' }">{{ instrumentText(focusRow) }}</span>
            <span class="sep" aria-hidden="true">·</span>
            <span class="dock-key" v-if="focusRow.key">
              <span class="key-dot" :style="{ '--key': keyColor(focusRow.key) }"></span>{{ keyName(focusRow.key, true) }}
              <span class="dock-code">{{ camelot(focusRow.key) }}</span>
            </span>
            <span v-else>no key</span>
            <span class="sep" aria-hidden="true">·</span>
            <span class="num">{{ focusRow.bpm ? `${focusRow.bpm} BPM` : 'no BPM' }}</span>
            <template v-if="audio.duration">
              <span class="sep fact-extra" aria-hidden="true">·</span>
              <span class="num fact-extra">{{ timecode(audio.duration) }}</span>
              <template v-if="audio.sampleRate">
                <span class="sep fact-extra" aria-hidden="true">·</span>
                <span class="num fact-extra">{{ (audio.sampleRate / 1000).toFixed(1) }} kHz</span>
              </template>
              <span class="sep fact-extra" aria-hidden="true">·</span>
              <span class="fact-extra">{{ audio.channels === 1 ? 'mono' : 'stereo' }}</span>
            </template>
          </span>
          <span class="sync-chip" v-if="audio.syncing">Syncing…</span>
          <span
            class="sync-chip on"
            v-else-if="focusPlan?.active"
            data-tip="Playing matched to the project. The original file is unchanged."
          >
            <template v-if="focusPlan.tempo !== 1">{{ Math.round(focusPlan.effective) }} → {{ project.bpm }} BPM</template>
            <template v-if="focusPlan.tempo !== 1 && (focusPlan.shift || focusPlan.mixes)"> · </template>
            <template v-if="focusPlan.shift">{{ signed(focusPlan.shift) }} st → {{ keyLabel(focusPlan.landing) }}</template>
            <template v-else-if="focusPlan.mixes">key as is</template>
          </span>
          <span
            class="sync-chip"
            v-else-if="focusPlan?.mixes"
            data-tip="This key already mixes with the project key, so Match key leaves it as recorded"
          >Key mixes as is</span>
          <template v-if="focusGroup">
            <button
              v-if="!inDupes && view.fold"
              class="sync-chip chip-btn"
              :aria-expanded="expanded.has(focusGroup.key) ? 'true' : 'false'"
              :data-tip="`The same audio elsewhere in your library. ${expanded.has(focusGroup.key) ? 'Fold them' : 'List them'} under this row.`"
              aria-describedby="tip"
              @click="toggleFocusFold"
            >
              <Icon name="copies" />+{{ copyWord(focusGroup.members.length - 1) }}
            </button>
            <span v-else-if="!inDupes" class="sync-chip" data-tip="The same audio elsewhere in your library" aria-describedby="tip">
              <Icon name="copies" />+{{ copyWord(focusGroup.members.length - 1) }}
            </span>
            <span
              v-else-if="focusKept"
              class="sync-chip"
              data-tip="Clean up keeps this file and moves the other copies to the Trash"
              aria-describedby="tip"
            ><Icon name="check" />Kept copy</span>
            <button
              v-else
              class="sync-chip chip-btn"
              data-tip="Keep this file instead of the copy marked Kept. Shortcut: K"
              aria-describedby="tip"
              @click="keepCopy()"
            >
              Keep this copy
            </button>
          </template>
          <button
            v-if="focusMatch"
            class="sync-chip chip-btn match-chip"
            :data-tip="`Sampled from “${focusMatch.title}” by ${focusMatch.artist}. Open the details for clearing it.`"
            aria-describedby="tip"
            @click="openIdentify"
          >
            <Icon name="disc" /><span class="match-chip-text">{{ focusMatch.title }} · {{ focusMatch.artist }}</span>
          </button>
        </template>
        <span class="dock-name dim" v-else>No sample selected</span>

        <div class="dock-tools">
          <span class="dock-hint num" v-if="selection.size > 1">{{ selection.size }} selected</span>
          <!-- A drag needs a pointer. From the keyboard the grip still answers:
               Enter shows the file it would carry, ready to drag from there. -->
          <span
            class="grip dock-grip"
            v-if="focusRow"
            role="button"
            tabindex="0"
            :draggable="!audio.nativeDrag"
            :data-tip="`${syncedReady ? 'Drag the synced render into your DAW' : 'Drag into your DAW'}. From the keyboard, Enter shows the file in ${FILE_BROWSER}.`"
            aria-describedby="tip"
            @dragstart="onDragStart(dockDragPaths(), $event)"
            @pointerenter="armRow(dockDragPaths(), $event)"
            @keydown.enter.prevent.stop="revealDragTarget"
            @keydown.space.prevent.stop="revealDragTarget"
          >
            <svg viewBox="0 0 10 16" aria-hidden="true">
              <g fill="currentColor">
                <circle cx="3" cy="3" r="1.2" /><circle cx="7" cy="3" r="1.2" />
                <circle cx="3" cy="8" r="1.2" /><circle cx="7" cy="8" r="1.2" />
                <circle cx="3" cy="13" r="1.2" /><circle cx="7" cy="13" r="1.2" />
              </g>
            </svg>
            <span class="grip-label">
              {{ syncedReady ? 'Drag synced' : focusPlan?.active && syncedFile.busy ? 'Rendering…' : 'Drag to DAW' }}
            </span>
          </span>
          <!-- Never automatic: most of a library is drums and the
               producer's own sounds, and a lookup sends audio out. -->
          <button
            ref="identifyBtn"
            class="btn"
            v-if="focusRow"
            :aria-expanded="identifyOpen ? 'true' : 'false'"
            data-tip="Find the song this sample came from, for clearing it"
            aria-describedby="tip"
            @click="openIdentify"
          >
            <Icon name="disc" /><span class="btn-text">{{ focusLookup?.state === 'working' ? 'Identifying…' : 'Identify' }}</span>
          </button>
          <button class="btn" v-if="focusRow" @click="reveal"><Icon name="reveal" /><span class="btn-text">Reveal</span></button>
        </div>
      </div>

      <div class="dock-transport">
        <button
          class="icon-btn"
          :disabled="!audio.duration"
          :aria-label="playing ? 'Stop' : 'Play'"
          @click="togglePlay"
        >
          <Icon :name="playing ? 'stop' : 'play'" />
        </button>
        <button
          class="icon-btn"
          :class="{ on: loopOn }"
          :aria-pressed="loopOn ? 'true' : 'false'"
          aria-label="Loop playback (L)"
          @click="toggleLoop"
        >
          <Icon name="loop" />
        </button>

        <!-- Decorative: the position it draws is also stated as text beside it,
             and ← / → scrub without a pointer. -->
        <!-- A preview that fails says so where the waveform would be, cut to
             one line, with the way on: the panel never widens for it. -->
        <div class="wave-wrap">
          <canvas
            class="wave"
            ref="waveEl"
            aria-hidden="true"
            title="Click to scrub — or use ← and →"
            @pointerdown="scrubStart"
            @pointermove="scrubMove"
            @pointerup="scrubEnd"
          ></canvas>
          <div class="wave-msg" v-if="audio.error" role="alert">
            <span class="wave-msg-text" :title="audio.error">{{ audio.error }}</span>
            <button class="btn small" v-if="sorted.length > 1" @click="moveSelection(1, false)">Next sample</button>
          </div>
        </div>

        <span class="time num dim" v-if="audio.loading">Decoding…</span>
        <span class="time num" v-else-if="audio.duration">
          <span ref="timeEl">0:00.00</span> <span class="dim">/ {{ timecode(audio.duration) }}</span>
        </span>
        <span class="time dim" v-else></span>

        <!-- A browsing preference, not a change to the sound: on is neutral,
             so the dock's blue stays with the playhead and the sync pill. -->
        <button
          class="toggle"
          :class="{ armed: autoPlay }"
          :aria-pressed="autoPlay ? 'true' : 'false'"
          data-tip="Play each sample as you arrow through the list"
          aria-describedby="tip"
          @click="autoPlay = !autoPlay"
        >
          <Icon name="play" />Auto-play
        </button>
        <label class="volume">
          <span class="sr-only">Preview volume</span>
          <input type="range" min="0" max="1" step="0.01" v-model.number="volume" />
        </label>
      </div>

      <div class="dock-tags" v-if="focusRow">
        <Icon name="tag" class="dock-tags-icon" />
        <TagEditor
          ref="tagEditor"
          :custom="customTags.get(focusRow.id) || []"
          :auto="focusRow.autoTags"
          :suggestions="tagSuggestions"
          :count="targetIds().length"
          @add="addTag"
          @remove="removeTag"
        />
        <span class="dock-path mono" :title="focusRow.path"><bdi dir="ltr">{{ focusRow.path }}</bdi></span>
      </div>
      <!-- Holds the tag row's height before anything is picked, so the first
           selection does not push the list up. -->
      <div class="dock-tags" v-else aria-hidden="true"></div>
    </section>

    <section class="log" v-show="logOpen" aria-label="Log">
      <div class="log-body" id="log-body" ref="logEl">
        <div v-for="(line, i) in state.logs" :key="i">{{ line }}</div>
        <div v-if="!state.logs.length" class="dim">Nothing logged yet.</div>
      </div>
    </section>

    <footer class="statusbar">
      <span class="num" v-if="hasLibrary">
        {{ samples.length.toLocaleString() }} samples · {{ folders.length }}
        {{ folders.length === 1 ? 'folder' : 'folders' }}
      </span>
      <span class="status-scan" v-if="scanLine">{{ scanLine }}</span>
      <span class="status-demo" v-if="isDemo">Demo library — synthetic samples</span>
      <button
        v-if="hasLibrary"
        ref="shortcutsBtn"
        class="hints"
        :aria-expanded="shortcutsOpen ? 'true' : 'false'"
        aria-label="Keyboard shortcuts"
        @click="shortcutsOpen = !shortcutsOpen"
      >
        <span class="hint-keys" aria-hidden="true">
          <kbd>↑</kbd><kbd>↓</kbd> browse <kbd>Space</kbd> play
          <template v-if="letterKeys"><kbd>F</kbd> favorite <kbd>T</kbd> tag</template>
        </span>
        <span class="hint-more" aria-hidden="true"><Icon name="keys" /> Shortcuts</span>
      </button>
      <button
        class="log-btn"
        :aria-expanded="logOpen ? 'true' : 'false'"
        aria-controls="log-body"
        @click="logOpen = !logOpen"
      >
        <Icon name="log" /> Log
        <span class="badge num" v-if="state.unread">{{ state.unread }}</span>
      </button>
    </footer>

    <Popover :open="foldersOpen" :anchor="foldersBtn" label="Library folders" :width="400" @close="foldersOpen = false">
      <div class="pop-head">
        <h2>Library folders</h2>
        <p>Scanned on this computer. Rescan picks up new and changed files.</p>
      </div>
      <ul class="folder-list" role="list">
        <li v-for="f in folders" :key="f" class="folder-item">
          <template v-if="confirmRemove === f">
            <p class="folder-confirm" id="folder-confirm">
              <strong>Remove “{{ basename(f) }}” from the library?</strong>
              Its {{ plural(folderCounts.get(f)?.samples || 0, 'sample') }} leave the list; the files stay
              on disk. {{ keptLine(f) }}
            </p>
            <div class="folder-actions confirm-actions">
              <button class="btn danger small" aria-describedby="folder-confirm" @click="removeFolder(f)">Remove</button>
              <button
                class="btn small"
                :ref="(el) => (keepBtn = el)"
                aria-describedby="folder-confirm"
                @click="keepFolder(f)"
              >
                Keep
              </button>
            </div>
          </template>
          <template v-else>
            <div class="folder-main">
              <span class="folder-name">{{ basename(f) }}</span>
              <span class="folder-path mono" :title="f"><bdi dir="ltr">{{ f }}</bdi></span>
            </div>
            <span class="count num">{{ (folderCounts.get(f)?.samples || 0).toLocaleString() }}</span>
            <div class="folder-actions">
              <button class="icon-btn small" :disabled="busy" :aria-label="`Rescan ${basename(f)}`" title="Rescan" @click="rescan(f)">
                <Icon name="rescan" />
              </button>
              <button
                class="icon-btn small"
                :disabled="busy"
                :data-remove="f"
                :aria-label="`Remove ${basename(f)} from the library`"
                title="Remove from library"
                @click="askRemove(f)"
              >
                <Icon name="trash" />
              </button>
            </div>
          </template>
        </li>
      </ul>
      <div class="pop-foot">
        <button class="btn folders-add" :disabled="busy" @click="addFolder"><Icon name="plus" /> Add folder</button>
      </div>
    </Popover>

    <Popover :open="exportOpen" :anchor="exportBtn" label="Export samples" :width="380" @close="exportOpen = false">
      <div class="pop-head">
        <h2>Copy into organized folders</h2>
        <p>
          Loops go to Loops / family / BPM / key, one-shots to One Shots / family /
          instrument, with BPM and key added to the file names. Originals are never
          moved or modified, and nothing in the destination is overwritten: a name
          already there gets _1, _2… added.
        </p>
      </div>
      <fieldset class="radio-list">
        <legend class="sr-only">What to copy</legend>
        <label :class="{ disabled: !filtered || !sorted.length }">
          <input type="radio" value="filtered" v-model="exportScope" :disabled="!filtered || !sorted.length" />
          <span>Current results</span>
          <span class="count num">{{ sorted.length.toLocaleString() }}</span>
        </label>
        <label :class="{ disabled: selection.size < 2 }">
          <input type="radio" value="selection" v-model="exportScope" :disabled="selection.size < 2" />
          <span>Selected samples</span>
          <span class="count num">{{ selection.size.toLocaleString() }}</span>
        </label>
        <label>
          <input type="radio" value="all" v-model="exportScope" />
          <span>Whole library</span>
          <span class="count num">{{ samples.length.toLocaleString() }}</span>
        </label>
      </fieldset>
      <div class="dest">
        <span class="label">Destination</span>
        <span class="dest-path mono" :class="{ dim: !state.outputFolder }" :title="state.outputFolder || ''">
          <bdi dir="ltr">{{ state.outputFolder || 'No folder chosen' }}</bdi>
        </span>
        <button class="btn small" @click="pickOutput">{{ state.outputFolder ? 'Change…' : 'Choose…' }}</button>
      </div>
      <div class="pop-foot">
        <button class="btn primary" :disabled="!state.outputFolder || !exportCount" @click="startExport">
          Copy {{ exportCount.toLocaleString() }} {{ exportCount === 1 ? 'sample' : 'samples' }}
        </button>
      </div>
    </Popover>

    <Popover :open="shortcutsOpen" :anchor="shortcutsBtn" label="Keyboard shortcuts" :width="320" @close="shortcutsOpen = false">
      <div class="pop-head">
        <h2>Keyboard shortcuts</h2>
        <p>Everywhere in the window except while you type in a field.</p>
      </div>
      <dl class="keymap">
        <div v-for="s in SHORTCUTS" :key="s.keys.join() + s.label" :class="{ off: s.letter && !letterKeys }">
          <dt><kbd v-for="k in s.keys" :key="k">{{ k }}</kbd></dt>
          <dd>{{ s.label }}</dd>
        </div>
      </dl>
      <label class="check keymap-toggle">
        <input type="checkbox" v-model="letterKeys" />
        <span class="check-box" aria-hidden="true"><Icon name="check" /></span>
        <span class="check-label">
          Single-letter shortcuts
          <span class="keymap-note">Turn off if dictation or another tool types into the window.</span>
        </span>
      </label>
    </Popover>

    <Popover :open="cleanOpen" :anchor="cleanBtn" label="Move copies to the Trash" :width="380" @close="cleanOpen = false">
      <div class="pop-head">
        <h2>Move {{ copyWord(cleanCount) }} to the Trash?</h2>
        <p>
          In each group the copy marked Kept stays where it is and takes on the others’ favorites, tags and song
          lookups. A DAW project that used a copy you remove will ask where it went.
        </p>
        <p v-if="filtered">Only the copies in this filtered list are moved.</p>
        <p>Undo puts them back until you quit. After that they wait in the Trash until you empty it.</p>
      </div>
      <div class="pop-foot">
        <button class="btn" data-autofocus @click="cleanOpen = false">Cancel</button>
        <button class="btn danger" :disabled="busy || !cleanCount" @click="cleanDuplicates">Move to the Trash</button>
      </div>
    </Popover>

    <Popover
      :open="identifyOpen && Boolean(focusRow)"
      :anchor="identifyBtn"
      label="Identify the song"
      :width="380"
      :content-key="identifyView"
      @close="identifyOpen = false"
    >
      <template v-if="identifyView === 'token'">
        <div class="pop-head">
          <h2>Find the song a sample came from</h2>
          <p>
            For clearing a sample: Identify looks a clip up in AudD’s catalog of recorded music and shows the song,
            its writers, label and ISRC. It needs an AudD API token of your own.
          </p>
        </div>
        <p class="pop-note">
          This is the only part of the app that goes online. A lookup sends the first 20 seconds of the sample you
          chose, as a mono clip, to AudD with your token, and only when you press Look up.
        </p>
        <form class="token-form" @submit.prevent="saveToken">
          <label class="token-field">
            <span class="label">AudD API token</span>
            <input
              class="field"
              type="password"
              v-model="tokenDraft"
              autocomplete="off"
              spellcheck="false"
              placeholder="Paste your token"
              data-autofocus
            />
          </label>
          <p class="pop-note">
            Get one at <a class="pop-link" :href="identifyStatus.token_url" target="_blank" rel="noopener noreferrer">dashboard.audd.io</a>.
            It is kept on this computer, in the app’s data folder.
          </p>
          <div class="pop-foot">
            <button type="button" class="btn danger foot-start" v-if="identifyStatus.configured" @click="forgetToken">
              Remove token
            </button>
            <button type="button" class="btn" v-if="tokenForm" @click="tokenForm = false">Cancel</button>
            <button type="submit" class="btn primary" :disabled="!tokenDraft.trim()">Save token</button>
          </div>
        </form>
      </template>

      <template v-else-if="identifyView === 'working'">
        <div class="pop-head" role="status">
          <h2>Looking up…</h2>
          <p class="num">
            Lookup {{ Math.max(1, focusLookup.n) }} of {{ focusLookup.of }}:
            {{ focusLookup.step ? `the clip moved ${focusLookup.step < 0 ? 'down' : 'up'} ${semitones(Math.abs(focusLookup.step))}` : 'the clip as recorded' }}.
          </p>
        </div>
        <div class="progress indeterminate" aria-hidden="true"><div class="fill"></div></div>
        <div class="pop-foot">
          <span class="pop-foot-note">It carries on if you close this.</span>
          <button class="btn" data-autofocus @click="identifyOpen = false">Close</button>
        </div>
      </template>

      <template v-else-if="identifyView === 'match'">
        <div class="pop-head">
          <span class="label">Match</span>
          <h2 class="match-title">{{ focusMatch.title }}</h2>
          <p class="match-artist">{{ focusMatch.artist }}</p>
        </div>
        <dl class="match-facts">
          <div v-if="focusMatch.album || focusMatch.year">
            <dt>Release</dt>
            <dd>
              {{ focusMatch.album }}<template v-if="focusMatch.album && focusMatch.year"> · </template><span class="num">{{ focusMatch.year }}</span>
            </dd>
          </div>
          <div v-if="focusMatch.label"><dt>Label</dt><dd>{{ focusMatch.label }}</dd></div>
          <div v-if="focusMatch.writers"><dt>Written by</dt><dd>{{ focusMatch.writers }}</dd></div>
          <div v-if="focusMatch.isrc"><dt>ISRC</dt><dd class="mono selectable">{{ focusMatch.isrc }}</dd></div>
          <div v-if="focusMatch.timecode"><dt>In the record</dt><dd class="num">at {{ focusMatch.timecode }}</dd></div>
        </dl>
        <p class="pop-note" v-if="focusResult.shift">{{ shiftLine(focusResult.shift) }}</p>
        <div class="match-links" v-if="matchLinks(focusMatch).length">
          <a
            v-for="l in matchLinks(focusMatch)"
            :key="l.k"
            class="btn small"
            :href="l.href"
            target="_blank"
            rel="noopener noreferrer"
          >{{ l.label }}<Icon name="reveal" /></a>
        </div>
        <p class="pop-error" role="alert" v-if="focusLookup?.state === 'error'">{{ focusLookup.error }}</p>
        <p class="pop-note">
          Looked up {{ lookupDate(focusResult.at) }}<template v-if="focusResult.checked_again">; a lookup on
          {{ lookupDate(focusResult.checked_again) }} found nothing, so this is the earlier match</template>.
          A match is a lead, not a clearance: confirm who owns the recording and the song with the label and
          publisher.
        </p>
        <div class="pop-foot">
          <button class="btn" @click="lookUp(false)">Look up again</button>
          <button class="btn" data-autofocus @click="copyDetails">{{ copied ? 'Copied' : 'Copy details' }}</button>
        </div>
      </template>

      <template v-else>
        <div class="pop-head">
          <h2>{{ identifyView === 'none' ? 'No match' : 'Identify this sample' }}</h2>
          <p v-if="identifyView === 'none'">
            AudD found no song in this clip. {{ triedLine(focusResult.tried) }}
            <template v-if="pitchedLeft">If you pitched the sample, a pitched lookup may still find it.</template>
          </p>
          <p v-else>
            Looks the sample up in AudD’s catalog of recorded music, to find the song it came from for clearing it.
            Drums and sounds you made yourself won’t match anything.
          </p>
        </div>
        <p class="pop-error" role="alert" v-if="focusLookup?.state === 'error'">{{ focusLookup.error }}</p>
        <label class="check" v-if="identifyView === 'start'">
          <input type="checkbox" v-model="tryPitched" />
          <span class="check-box" aria-hidden="true"><Icon name="check" /></span>
          <span class="check-label">
            Also try pitched versions
            <span class="keymap-note">For a chop you pitched: up to 8 more lookups, 4 semitones each way, until one matches.</span>
          </span>
        </label>
        <div class="pop-foot">
          <button class="link-btn foot-start" @click="tokenForm = true">Change token</button>
          <button v-if="identifyView === 'none' && pitchedLeft" class="btn primary" data-autofocus @click="lookUp(true)">
            Try pitched versions ({{ pitchedLeft }} lookups)
          </button>
          <button v-else class="btn primary" data-autofocus @click="lookUp(identifyView === 'start' && tryPitched)">
            {{ identifyView === 'none' ? 'Look up again' : tryPitched ? 'Look up (up to 9 lookups)' : 'Look up' }}
          </button>
        </div>
      </template>
    </Popover>

    <div id="tip" ref="tipEl" class="tip" role="tooltip" hidden></div>

    <div class="drop-zone" v-if="dropping" aria-hidden="true">
      <div class="drop-frame">
        <Icon name="folder" class="drop-icon" />
        <p class="drop-title">{{ busy ? 'Wait for the current scan to finish' : 'Drop a folder to add it to the library' }}</p>
        <p class="drop-sub">Analyzed on this computer. Originals are never moved or modified.</p>
      </div>
    </div>
  </div>
</template>
