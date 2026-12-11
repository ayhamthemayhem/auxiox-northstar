<script setup>
/**
 * The key filter, drawn as the circle of fifths: majors round the outside,
 * each one's relative minor directly inside it, C major / A minor at the
 * top -- the Camelot wheel producers already mix by.
 *
 * Every segment wears its key's Camelot colour, the same one the key's
 * samples wear in the map, so the wheel is also the map's legend.
 *
 * It doubles as a chart of the library. How strongly a segment shows its
 * colour is how many of the samples left by the other filters are in that
 * key, so the shape of the collection is visible before anything is
 * clicked. Segments are toggles; any number can be on. The project key and
 * the keys that mix with it carry a small mark, and one button selects them.
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  MAJOR_RING,
  MINOR_RING,
  camelot,
  compatibleIds,
  fromId,
  keyColor,
  keyId,
  keyLabel,
  keyName,
} from '../keys'

const props = defineProps({
  counts: { type: Map, required: true }, // key id -> samples
  keyless: { type: Number, default: 0 },
  selected: { type: Array, required: true },
  projectKey: { type: String, default: null },
  // The empty wheel on the first-run screen: the shape of what analysis
  // will fill in, with nothing to click yet.
  preview: { type: Boolean, default: false },
  // A key pointed at elsewhere (a dot in the map): read out and ringed
  // while the wheel itself is not being pointed at.
  peek: { type: String, default: null },
})
const emit = defineEmits(['toggle', 'select'])

const SIZE = 232
const C = SIZE / 2
const R_OUT = 114
const R_MID = 80
const R_IN = 47
const BAND = 3.5

function polar(r, degrees) {
  const t = ((degrees - 90) * Math.PI) / 180
  return [C + r * Math.cos(t), C + r * Math.sin(t)]
}

function arc(rIn, rOut, a0, a1) {
  const [x0, y0] = polar(rOut, a0)
  const [x1, y1] = polar(rOut, a1)
  const [x2, y2] = polar(rIn, a1)
  const [x3, y3] = polar(rIn, a0)
  const f = (n) => n.toFixed(2)
  return (
    `M${f(x0)} ${f(y0)}A${rOut} ${rOut} 0 0 1 ${f(x1)} ${f(y1)}` +
    `L${f(x2)} ${f(y2)}A${rIn} ${rIn} 0 0 0 ${f(x3)} ${f(y3)}Z`
  )
}

// Geometry never changes; it is built once, not per render.
const SEGMENTS = [
  ...MAJOR_RING.map((pc, i) => ({ key: { pc, mode: 'maj' }, i, r0: R_MID, r1: R_OUT })),
  ...MINOR_RING.map((pc, i) => ({ key: { pc, mode: 'min' }, i, r0: R_IN, r1: R_MID })),
].map((seg) => {
  const angle = seg.i * 30
  const minor = seg.key.mode === 'min'
  const [lx, ly] = polar((seg.r0 + seg.r1) / 2, angle)
  const [mx, my] = polar(seg.r1 - (minor ? 6.5 : 7), angle)
  // The band of true key colour along the segment's outer edge, kept clear
  // of the 2px gap between segments.
  const inset = (1.2 / (seg.r1 - BAND - 1)) * (180 / Math.PI)
  return {
    ...seg,
    id: keyId(seg.key),
    minor,
    d: arc(seg.r0, seg.r1, angle - 15, angle + 15),
    band: arc(seg.r1 - 1 - BAND, seg.r1 - 1, angle - 15 + inset, angle + 15 - inset),
    lx,
    ly,
    mx,
    my,
    label: keyLabel(seg.key),
    name: keyName(seg.key, true),
    code: camelot(seg.key),
    color: keyColor(seg.key),
  }
})

const selectedSet = computed(() => new Set(props.selected))
const compatible = computed(() => compatibleIds(fromId(props.projectKey)))
const compatibleSet = computed(() => new Set(compatible.value))
const peak = computed(() => Math.max(1, ...props.counts.values()))
const anyKeySelected = computed(() => props.selected.length > 0)

// The body's strength is the count; the band along each outer edge is the
// key's true colour at full strength, the swatch its dots in the map wear.
// The ramp starts well above zero: a pastel key colour faint over the dark
// well turns to mud and stops reading as its key. It grows by square root
// so one huge key does not flatten the rest. An empty key keeps a trace of
// its colour, so the wheel always reads as the Camelot wheel. A selected
// key is its colour at full strength, and while any key is selected the
// rest step back, so the selection always sits beyond the ramp.
function alpha(seg) {
  if (props.preview) return 0.14
  if (selectedSet.value.has(seg.id)) return 1
  const n = props.counts.get(seg.id) || 0
  const a = n ? 0.36 + 0.54 * Math.sqrt(n / peak.value) : 0.1
  return anyKeySelected.value ? a * 0.45 : a
}

// Labels sit on the key colour mixed into the well. Whether they take the
// window's ink or the dark ink keys carry is measured, not guessed: a pale
// 4A at full strength needs dark text, a faint one in the dark needs light.
const inks = ref(null)

function readInks() {
  const cs = getComputedStyle(document.documentElement)
  const rgb = (name) => hexRgb(cs.getPropertyValue(name).trim())
  inks.value = { well: rgb('--bg'), text: rgb('--text'), onKey: rgb('--on-key') }
}

function hexRgb(hex) {
  const h = hex.replace('#', '')
  const n = Number.parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function luminance([r, g, b]) {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

function darkInk(seg) {
  if (!inks.value) return false
  const a = alpha(seg)
  const c = hexRgb(seg.color)
  const mixed = luminance(inks.value.well.map((w, i) => w + (c[i] - w) * a))
  return contrast(mixed, luminance(inks.value.onKey)) > contrast(mixed, luminance(inks.value.text))
}

const scheme = window.matchMedia('(prefers-color-scheme: dark)')
onMounted(() => {
  readInks()
  scheme.addEventListener('change', readInks)
})
onUnmounted(() => scheme.removeEventListener('change', readInks))

const hover = ref(null)
const focusIndex = ref(0)
const keyboard = ref(false)
// The wheel's own pointer wins; otherwise the key the map is pointing at.
const shown = computed(() => {
  if (hover.value) return hover.value
  return SEGMENTS.some((s) => s.id === props.peek) ? props.peek : null
})

const keyedTotal = computed(() => {
  let n = 0
  for (const v of props.counts.values()) n += v
  return n
})

const readout = computed(() => {
  if (props.preview) return { title: 'No keys yet', sub: 'add a folder' }
  const n = (id) => (id === 'none' ? props.keyless : props.counts.get(id) || 0)
  if (shown.value) {
    const seg = SEGMENTS.find((s) => s.id === shown.value)
    const count = n(seg.id)
    return {
      code: seg.code,
      color: seg.color,
      title: seg.name,
      sub: `${count.toLocaleString()} ${count === 1 ? 'sample' : 'samples'}`,
    }
  }
  const keys = props.selected.filter((id) => id !== 'none')
  if (props.selected.length) {
    const total = props.selected.reduce((sum, id) => sum + n(id), 0)
    const title =
      keys.length === 1 && props.selected.length === 1
        ? keyName(fromId(keys[0]), true)
        : `${props.selected.length} keys`
    return { title, sub: `${total.toLocaleString()} ${total === 1 ? 'sample' : 'samples'}` }
  }
  return { title: 'Any key', sub: `${keyedTotal.value.toLocaleString()} keyed` }
})

function label(seg) {
  const n = props.counts.get(seg.id) || 0
  const parts = [`${seg.name}, ${seg.code}`, `${n} ${n === 1 ? 'sample' : 'samples'}`]
  if (seg.id === props.projectKey) parts.push('project key')
  else if (compatibleSet.value.has(seg.id)) parts.push('mixes with the project key')
  return parts.join(', ')
}

// Plain, not reactive: filled by function refs on every render.
const segEls = []

function move(to) {
  focusIndex.value = to
  segEls[to]?.focus()
}

// Arrows walk the ring (left and right) or hop between rings (up to the
// majors, down to the minors) -- the wheel as a 2 x 12 grid.
function onKey(event, i) {
  const ring = i < 12 ? 0 : 12
  const pos = i % 12
  const k = event.key
  if (k === 'ArrowRight') move(ring + ((pos + 1) % 12))
  else if (k === 'ArrowLeft') move(ring + ((pos + 11) % 12))
  else if (k === 'ArrowUp') move(pos)
  else if (k === 'ArrowDown') move(12 + pos)
  else if (k === 'Home') move(0)
  else if (k === ' ' || k === 'Enter') emit('toggle', SEGMENTS[i].id)
  else return
  event.preventDefault()
  event.stopPropagation()
}

function onFocus(i, event) {
  focusIndex.value = i
  keyboard.value = event.target.matches(':focus-visible')
  hover.value = SEGMENTS[i].id
}

function onBlur() {
  keyboard.value = false
  hover.value = null
}

function selectCompatible() {
  const set = new Set(compatible.value)
  const same = set.size === props.selected.length && props.selected.every((id) => set.has(id))
  emit('select', same ? [] : compatible.value)
}

const compatibleOn = computed(() => {
  const set = compatibleSet.value
  return (
    set.size > 0 &&
    set.size === props.selected.length &&
    props.selected.every((id) => set.has(id))
  )
})
</script>

<template>
  <div class="wheel" :class="{ preview }">
    <svg
      class="wheel-svg"
      :viewBox="`0 0 ${SIZE} ${SIZE}`"
      role="group"
      aria-label="Filter by key"
      @pointerleave="hover = null"
    >
      <circle class="wheel-well" :cx="C" :cy="C" :r="R_OUT" />
      <g
        v-for="(seg, i) in SEGMENTS"
        :key="seg.id"
        :ref="(el) => (segEls[i] = el)"
        class="seg"
        :class="{
          on: selectedSet.has(seg.id),
          empty: !counts.get(seg.id),
          minor: seg.minor,
          'dark-ink': darkInk(seg),
        }"
        :style="{ '--d': alpha(seg).toFixed(3), '--c': seg.color }"
        role="checkbox"
        :aria-checked="selectedSet.has(seg.id) ? 'true' : 'false'"
        :aria-label="label(seg)"
        :tabindex="i === focusIndex ? 0 : -1"
        @click="emit('toggle', seg.id)"
        @pointerenter="hover = seg.id"
        @focus="onFocus(i, $event)"
        @blur="onBlur"
        @keydown="onKey($event, i)"
      >
        <path class="seg-fill" :d="seg.d" />
        <path v-if="!preview && counts.get(seg.id) && !selectedSet.has(seg.id)" class="seg-band" :d="seg.band" />
        <text class="seg-label" :x="seg.lx" :y="seg.ly">{{ seg.label }}</text>
      </g>

      <!-- Outlines and marks above every fill, so a neighbour's gap stroke
           never covers half of a hovered or focused edge. -->
      <g class="seg-overlays" aria-hidden="true">
        <template v-for="(seg, i) in SEGMENTS" :key="seg.id">
          <path
            v-if="shown === seg.id || (keyboard && focusIndex === i)"
            class="seg-ring"
            :class="{ focus: keyboard && focusIndex === i, on: selectedSet.has(seg.id) }"
            :d="seg.d"
          />
          <circle
            v-if="projectKey && compatibleSet.has(seg.id)"
            class="seg-mark"
            :class="{ home: seg.id === projectKey }"
            :cx="seg.mx"
            :cy="seg.my"
            :r="seg.id === projectKey ? 3 : 2.4"
          />
        </template>
      </g>

      <circle class="wheel-hub" :cx="C" :cy="C" :r="R_IN - 4" />
      <template v-if="readout.code">
        <circle class="hub-swatch" :cx="C - readout.code.length * 3.5 - 4" :cy="C - 18" r="3.5" :style="{ fill: readout.color }" />
        <text class="hub-code" :x="C + 5" :y="C - 18">{{ readout.code }}</text>
      </template>
      <text class="hub-title" :x="C" :y="readout.code ? C - 1 : C - 6">{{ readout.title }}</text>
      <text class="hub-sub" :x="C" :y="readout.code ? C + 15 : C + 11">{{ readout.sub }}</text>
    </svg>

    <div class="wheel-foot" v-if="!preview">
      <button
        class="chip mini"
        :class="{ active: selectedSet.has('none') }"
        :aria-pressed="selectedSet.has('none') ? 'true' : 'false'"
        data-tip="Samples analysis gave no key: mostly drums and FX"
        aria-describedby="tip"
        @click="emit('toggle', 'none')"
      >
        No key <span class="chip-count">{{ keyless.toLocaleString() }}</span>
      </button>
      <button
        class="chip mini"
        :class="{ active: compatibleOn }"
        :aria-pressed="compatibleOn ? 'true' : 'false'"
        :disabled="!projectKey"
        :data-tip="
          projectKey
            ? 'Same key, its relative, and a fifth either side: keys Match key plays as recorded'
            : 'Set a project key in the top bar first'
        "
        aria-describedby="tip"
        @click="selectCompatible"
      >
        {{ projectKey ? `Mixes with ${keyLabel(fromId(projectKey))}` : 'Mixes with project' }}
      </button>
    </div>
  </div>
</template>
