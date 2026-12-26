<script setup>
/**
 * A panel anchored under a button: the folder list, the export options.
 * Rendered at the body so no scrolling ancestor can clip it, positioned from
 * the anchor's box, and dismissed by Escape or a press anywhere outside.
 * Focus moves in on open and back to the anchor on close.
 */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  anchor: { type: Object, default: null }, // HTMLElement
  label: { type: String, required: true },
  width: { type: Number, default: 340 },
  // Names what the panel shows. A panel that swaps its content while open
  // (a form, then progress, then a result) is placed again for its new
  // height, and focus that the swap took away comes back inside.
  contentKey: { type: String, default: '' },
})
const emit = defineEmits(['close'])

const panel = ref(null)
const pos = ref({ top: 0, left: 0 })

// Under the anchor, unless the panel would run off the bottom of the window
// and fits above it: an anchor in the status bar opens upward.
function place() {
  const el = props.anchor
  if (!el) return
  const r = el.getBoundingClientRect()
  const margin = 12
  const left = Math.min(window.innerWidth - props.width - margin, Math.max(margin, r.right - props.width))
  const height = panel.value?.offsetHeight ?? 0
  const above = r.top - 6 - height
  const top = r.bottom + 6 + height > window.innerHeight - margin && above >= margin ? above : r.bottom + 6
  pos.value = { top, left }
}

function onPointer(event) {
  if (panel.value?.contains(event.target) || props.anchor?.contains(event.target)) return
  emit('close')
}

const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex="0"]'

// What can take focus right now: a disabled control or one inside a hidden
// row cannot, and focus() on it silently does nothing.
function focusables() {
  return [...(panel.value?.querySelectorAll(FOCUSABLE) ?? [])].filter(
    (el) => !el.disabled && el.getClientRects().length
  )
}

// The panel is teleported to the end of the page, so Tab out of it would
// land in the rail; it cycles inside instead, the way a dialog does.
function onKey(event) {
  if (event.key === 'Tab') {
    const els = focusables()
    if (!els.length) return
    const at = els.indexOf(document.activeElement)
    const next = event.shiftKey ? (at <= 0 ? els.length - 1 : at - 1) : at === els.length - 1 || at === -1 ? 0 : at + 1
    event.preventDefault()
    els[next].focus()
    return
  }
  if (event.key !== 'Escape') return
  event.stopPropagation()
  emit('close')
  props.anchor?.focus()
}

function listen(on) {
  const method = on ? 'addEventListener' : 'removeEventListener'
  document[method]('pointerdown', onPointer, true)
  document[method]('keydown', onKey, true)
  window[method]('resize', place)
}

watch(
  () => props.open,
  async (open) => {
    listen(open)
    if (!open) return
    place()
    await nextTick()
    place() // again, now that the panel has a height to place by
    first()?.focus()
  }
)

// Where focus goes in: the control the panel marks [data-autofocus] (the
// safe answer of a confirmation, the field a form is for), else the chosen
// option of a radio group, else the first control that can take focus.
function first() {
  const els = focusables()
  const marked = els.find((el) => el.hasAttribute('data-autofocus'))
  const chosen = panel.value?.querySelector('input[type="radio"]:checked:not(:disabled)')
  return marked ?? chosen ?? els[0]
}

watch(
  () => props.contentKey,
  async () => {
    if (!props.open) return
    await nextTick()
    place()
    if (!panel.value?.contains(document.activeElement)) first()?.focus()
  }
)

onBeforeUnmount(() => listen(false))
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="panel"
      class="popover"
      role="dialog"
      aria-modal="true"
      :aria-label="label"
      :style="{ top: `${pos.top}px`, left: `${pos.left}px`, width: `${width}px` }"
    >
      <slot />
    </div>
  </Teleport>
</template>
