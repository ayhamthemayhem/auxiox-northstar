<script setup>
/**
 * The BPM filter: a histogram of the library's tempos with a two-handle
 * range over it, and the same range as two typed fields for exact values.
 * The bars inside the range are lit, so dragging a handle shows what it is
 * taking in before the list below has finished re-sorting.
 */
import { computed } from 'vue'
import { BPM_MAX, BPM_MIN, BPM_STEP } from '../store'
import Icon from './Icon.vue'

const props = defineProps({
  hist: { type: Uint32Array, required: true },
  min: { type: Number, default: null },
  max: { type: Number, default: null },
  halfDouble: { type: Boolean, default: true },
  projectBpm: { type: Number, default: null },
})
const emit = defineEmits(['update:min', 'update:max', 'update:halfDouble'])

const lo = computed(() => props.min ?? BPM_MIN)
const hi = computed(() => props.max ?? BPM_MAX)
const top = computed(() => Math.max(1, ...props.hist))
const W = props.hist.length * 2
const H = 34

const bars = computed(() =>
  Array.from(props.hist, (n, i) => {
    const from = BPM_MIN + i * BPM_STEP
    const h = n ? Math.max(2, Math.sqrt(n / top.value) * H) : 0
    return { x: i * 2 + 0.3, h, lit: from + BPM_STEP > lo.value && from <= hi.value }
  })
)

const pct = (bpm) => ((bpm - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100

// Tempo landmarks a producer reads a ruler by.
const TICKS = [60, 90, 120, 150, 180]

const active = computed(() => props.min !== null || props.max !== null)

// With half and double time on, the range also catches loops at half and
// twice the tempo; those stretches are ghosted on the rail so the filter's
// reach is visible, not a surprise.
const ghosts = computed(() => {
  if (!active.value || !props.halfDouble) return []
  return [
    [lo.value / 2, hi.value / 2],
    [lo.value * 2, hi.value * 2],
  ]
    .map(([a, b]) => [Math.max(BPM_MIN, a), Math.min(BPM_MAX, b)])
    .filter(([a, b]) => b > a)
})

const nearRange = computed(() => {
  const bpm = props.projectBpm
  return bpm ? [Math.max(BPM_MIN, Math.round(bpm * 0.95)), Math.min(BPM_MAX, Math.round(bpm * 1.05))] : null
})

// A handle dragged all the way out means "no limit on this side", so the
// filter turns off rather than quietly hiding a 210 BPM footwork loop.
function setLo(value) {
  const v = Math.min(Number(value), hi.value)
  emit('update:min', v <= BPM_MIN ? null : v)
}

function setHi(value) {
  const v = Math.max(Number(value), lo.value)
  emit('update:max', v >= BPM_MAX ? null : v)
}

function typed(which, event) {
  const raw = event.target.value.trim()
  if (raw === '') {
    emit(which === 'lo' ? 'update:min' : 'update:max', null)
    return
  }
  const n = Math.round(Number(raw))
  if (!Number.isFinite(n)) {
    event.target.value = which === 'lo' ? props.min ?? '' : props.max ?? ''
    return
  }
  const clamped = Math.min(BPM_MAX, Math.max(BPM_MIN, n))
  if (which === 'lo') setLo(clamped)
  else setHi(clamped)
}

function nearProject() {
  const [a, b] = nearRange.value
  emit('update:min', a)
  emit('update:max', b)
  emit('update:halfDouble', true)
}
</script>

<template>
  <div class="bpm">
    <div class="bpm-plot">
      <div class="bpm-axis" aria-hidden="true">
        <svg class="bpm-hist" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none">
          <rect
            v-for="(bar, i) in bars"
            :key="i"
            :class="{ lit: bar.lit }"
            :x="bar.x"
            :y="H - bar.h"
            width="1.4"
            :height="bar.h"
          />
        </svg>
        <span
          v-if="projectBpm && projectBpm >= BPM_MIN && projectBpm <= BPM_MAX"
          class="bpm-project"
          :style="{ left: `${pct(projectBpm)}%` }"
        ></span>
        <div class="bpm-rail">
          <span
            v-for="([a, b], i) in ghosts"
            :key="i"
            class="bpm-span ghost"
            :style="{ left: `${pct(a)}%`, right: `${100 - pct(b)}%` }"
          ></span>
          <span
            class="bpm-span"
            :class="{ active }"
            :style="{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }"
          ></span>
        </div>
        <span
          v-for="t in TICKS"
          :key="t"
          class="bpm-tick num"
          :style="{ left: `${pct(t)}%` }"
        >{{ t }}</span>
      </div>
      <input
        class="bpm-thumb"
        type="range"
        :min="BPM_MIN"
        :max="BPM_MAX"
        step="1"
        :value="lo"
        aria-label="Minimum BPM"
        :aria-valuetext="min === null ? 'No minimum' : `${min} BPM`"
        @input="setLo($event.target.value)"
      />
      <input
        class="bpm-thumb"
        type="range"
        :min="BPM_MIN"
        :max="BPM_MAX"
        step="1"
        :value="hi"
        aria-label="Maximum BPM"
        :aria-valuetext="max === null ? 'No maximum' : `${max} BPM`"
        @input="setHi($event.target.value)"
      />
    </div>
    <div class="bpm-fields">
      <input
        class="field num-field"
        type="text"
        inputmode="numeric"
        :value="min ?? ''"
        :placeholder="String(BPM_MIN)"
        aria-label="Minimum BPM"
        @change="typed('lo', $event)"
        @keydown.enter="$event.target.blur()"
      />
      <span class="dim" aria-hidden="true">–</span>
      <input
        class="field num-field"
        type="text"
        inputmode="numeric"
        :value="max ?? ''"
        :placeholder="String(BPM_MAX)"
        aria-label="Maximum BPM"
        @change="typed('hi', $event)"
        @keydown.enter="$event.target.blur()"
      />
      <span class="dim">BPM</span>
    </div>
    <div class="chips wrap">
      <!-- On but not filtering is neutral: blue is for a range that is
           actually narrowing the list. -->
      <button
        class="chip mini"
        :class="{ active: halfDouble && active, armed: halfDouble && !active }"
        :aria-pressed="halfDouble ? 'true' : 'false'"
        data-tip="A range also finds loops at half or double its tempo: 70 BPM finds 140 BPM trap loops"
        aria-describedby="tip"
        @click="emit('update:halfDouble', !halfDouble)"
      >
        <Icon v-if="halfDouble" name="check" class="chip-icon" />
        Half &amp; double time
      </button>
      <button
        v-if="nearRange"
        class="chip mini"
        :data-tip="`The project tempo, ${projectBpm} BPM, give or take 5% — with half and double time`"
        aria-describedby="tip"
        @click="nearProject"
      >
        Set {{ nearRange[0] }}–{{ nearRange[1] }} BPM
        <span class="chip-count">project ± 5%</span>
      </button>
    </div>
  </div>
</template>
