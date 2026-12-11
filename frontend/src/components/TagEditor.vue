<script setup>
/**
 * The focused sample's tags, editable in place: the producer's own as
 * removable chips, folder-derived ones as fixed chips beside them, and a
 * field that adds a tag on Enter (or comma) with the library's existing tags
 * offered as completions. With several samples selected, adding applies to
 * all of them. Backspace in the empty field marks the last tag, and only a
 * second Backspace removes it: a tag is the producer's work, not a typo.
 */
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  custom: { type: Array, required: true },
  auto: { type: Array, required: true },
  suggestions: { type: Array, required: true },
  count: { type: Number, default: 1 }, // how many samples an add applies to
})
const emit = defineEmits(['add', 'remove'])

const draft = ref('')
const input = ref(null)
const armed = ref(false) // the last tag is marked for removal
const last = computed(() => props.custom[props.custom.length - 1])

watch(() => props.custom, () => (armed.value = false))

function commit() {
  const tag = draft.value.replace(/,+$/, '').trim()
  if (tag) emit('add', tag)
  draft.value = ''
}

function onKey(event) {
  if (event.key === 'Backspace' && !draft.value && props.custom.length && props.count === 1) {
    if (armed.value) emit('remove', last.value)
    armed.value = !armed.value
    return
  }
  armed.value = false
  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault()
    commit()
  } else if (event.key === 'Escape') {
    draft.value = ''
    input.value?.blur()
  }
}

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="tag-editor">
    <span
      v-for="t in custom"
      :key="`c-${t}`"
      class="tchip own"
      :class="{ armed: armed && t === last }"
    >
      {{ t }}
      <button class="tchip-x" :aria-label="`Remove tag ${t}`" @click="emit('remove', t)">
        <Icon name="x" />
      </button>
    </span>
    <span
      v-for="t in auto"
      :key="`a-${t}`"
      class="tchip auto"
      title="Read from the folder or file name"
    >{{ t }}</span>
    <input
      ref="input"
      v-model="draft"
      class="tag-input"
      type="text"
      list="tag-suggestions"
      maxlength="32"
      :placeholder="count > 1 ? `Tag ${count} samples…` : 'Add tag…'"
      :aria-label="count > 1 ? `Add a tag to ${count} selected samples` : 'Add a tag'"
      @keydown="onKey"
      @blur="armed = false"
    />
    <span class="sr-only" aria-live="polite">{{ armed ? `Press Backspace again to remove ${last}` : '' }}</span>
    <datalist id="tag-suggestions">
      <option v-for="s in suggestions" :key="s" :value="s"></option>
    </datalist>
  </div>
</template>
