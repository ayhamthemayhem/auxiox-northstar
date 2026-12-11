<script setup>
/**
 * Instruments as a two-level checklist: families (Drums, Bass, Keys ...)
 * that open onto their instruments (Kick, Snare, 808 ...). Ticking a family
 * ticks everything in it; a family with some of its instruments ticked shows
 * the mixed state. Counts are what each choice would leave, given the other
 * filters.
 */
import { computed, reactive } from 'vue'
import { instrumentLabel } from '../store'
import Icon from './Icon.vue'

const props = defineProps({
  families: { type: Array, required: true },
  counts: { type: Map, required: true }, // 'Family/Instrument' -> n
  familyCounts: { type: Map, required: true },
  selected: { type: Array, required: true },
})
const emit = defineEmits(['set'])

const open = reactive(new Set())
const chosen = computed(() => new Set(props.selected))

function state(fam) {
  const ids = fam.instruments.map((i) => i.id)
  const on = ids.filter((id) => chosen.value.has(id)).length
  return on === 0 ? 'off' : on === ids.length ? 'on' : 'mixed'
}

function toggleFamily(fam) {
  const ids = fam.instruments.map((i) => i.id)
  const next = new Set(chosen.value)
  if (state(fam) === 'on') ids.forEach((id) => next.delete(id))
  else ids.forEach((id) => next.add(id))
  emit('set', [...next])
}

function toggleOne(id) {
  const next = new Set(chosen.value)
  next.has(id) ? next.delete(id) : next.add(id)
  emit('set', [...next])
}

function toggleOpen(family) {
  open.has(family) ? open.delete(family) : open.add(family)
}

// A family with one instrument (Keys, Guitar) has nothing to open onto.
const single = (fam) => fam.instruments.length === 1
const isOpen = (fam) => open.has(fam.family) || state(fam) === 'mixed'
const familyName = (fam) => (fam.family === 'Unknown' ? 'Unidentified' : fam.family)
</script>

<template>
  <ul class="facet-list" role="list">
    <li v-for="fam in families" :key="fam.family" class="fam">
      <div class="facet-row" :class="{ zero: !familyCounts.get(fam.family) }">
        <button
          v-if="!single(fam)"
          class="disclose"
          :aria-expanded="isOpen(fam) ? 'true' : 'false'"
          :aria-label="`${isOpen(fam) ? 'Hide' : 'Show'} ${familyName(fam)} instruments`"
          @click="toggleOpen(fam.family)"
        >
          <Icon :name="isOpen(fam) ? 'chevron-down' : 'chevron-right'" />
        </button>
        <span v-else class="disclose-pad" aria-hidden="true"></span>
        <label class="check">
          <input
            type="checkbox"
            :checked="state(fam) === 'on'"
            :indeterminate="state(fam) === 'mixed'"
            @change="toggleFamily(fam)"
          />
          <span class="check-box" aria-hidden="true">
            <Icon :name="state(fam) === 'mixed' ? 'minus' : 'check'" />
          </span>
          <span class="check-label">{{ familyName(fam) }}</span>
        </label>
        <span class="count">{{ (familyCounts.get(fam.family) || 0).toLocaleString() }}</span>
      </div>
      <ul v-if="!single(fam) && isOpen(fam)" class="facet-sub" role="list">
        <li
          v-for="inst in fam.instruments"
          :key="inst.id"
          class="facet-row"
          :class="{ zero: !counts.get(inst.id) }"
        >
          <span class="disclose-pad" aria-hidden="true"></span>
          <label class="check">
            <input type="checkbox" :checked="chosen.has(inst.id)" @change="toggleOne(inst.id)" />
            <span class="check-box" aria-hidden="true"><Icon name="check" /></span>
            <span class="check-label">{{ inst.general ? 'General' : instrumentLabel(inst.id) }}</span>
          </label>
          <span class="count">{{ (counts.get(inst.id) || 0).toLocaleString() }}</span>
        </li>
      </ul>
    </li>
  </ul>
</template>
