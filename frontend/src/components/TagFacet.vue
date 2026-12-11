<script setup>
/**
 * Tags as toggle chips in two groups: the producer's own, and the ones read
 * from folder and file names. Several can be on; "any" widens the list with
 * each one, "all" narrows it.
 */
import { computed, ref } from 'vue'

const props = defineProps({
  counts: { type: Map, required: true },
  selected: { type: Array, required: true },
  custom: { type: Array, required: true }, // every custom tag, most used first
  auto: { type: Array, required: true }, // every folder-derived tag
})
const emit = defineEmits(['toggle'])

const SHOWN = 14
const expanded = ref(false)
const chosen = computed(() => new Set(props.selected))

const byCount = (list) =>
  [...list].sort((a, b) => (props.counts.get(b) || 0) - (props.counts.get(a) || 0) || a.localeCompare(b))

const yours = computed(() => props.custom)
const folderTags = computed(() => {
  const own = new Set(props.custom)
  return byCount(props.auto.filter((t) => !own.has(t)))
})
const folderShown = computed(() => {
  if (expanded.value) return folderTags.value
  // Selected tags stay visible even when they rank below the cut.
  const top = folderTags.value.slice(0, SHOWN)
  const extra = folderTags.value.slice(SHOWN).filter((t) => chosen.value.has(t))
  return [...top, ...extra]
})
const hidden = computed(() => folderTags.value.length - folderShown.value.length)
</script>

<template>
  <div class="tags-facet">
    <div class="tag-group">
      <p class="tag-group-label">Yours</p>
      <div class="chips wrap" v-if="yours.length">
        <button
          v-for="t in yours"
          :key="t"
          class="chip mini"
          :class="{ active: chosen.has(t), zero: !counts.get(t) }"
          :aria-pressed="chosen.has(t) ? 'true' : 'false'"
          @click="emit('toggle', t)"
        >
          {{ t }} <span class="chip-count">{{ (counts.get(t) || 0).toLocaleString() }}</span>
        </button>
      </div>
      <p v-else class="facet-hint">
        Tag a sample in the panel below (press T) to build your own crates.
      </p>
    </div>
    <div class="tag-group" v-if="folderTags.length">
      <p class="tag-group-label">From folder names</p>
      <div class="chips wrap">
        <button
          v-for="t in folderShown"
          :key="t"
          class="chip mini"
          :class="{ active: chosen.has(t), zero: !counts.get(t) }"
          :aria-pressed="chosen.has(t) ? 'true' : 'false'"
          @click="emit('toggle', t)"
        >
          {{ t }} <span class="chip-count">{{ (counts.get(t) || 0).toLocaleString() }}</span>
        </button>
        <button v-if="hidden > 0" class="link-btn" @click="expanded = true">
          {{ hidden }} more
        </button>
        <button v-else-if="expanded && folderTags.length > SHOWN" class="link-btn" @click="expanded = false">
          Fewer
        </button>
      </div>
    </div>
  </div>
</template>
