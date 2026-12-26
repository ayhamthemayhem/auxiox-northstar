<script setup>
// One drawn icon set, 16px grid, 1.5px stroke, round joins -- so a sort
// arrow, a disclosure chevron and the transport share one hand, instead of
// whatever triangle glyphs the system font happens to have.
defineProps({ name: { type: String, required: true } })

const PATHS = {
  play: '<path d="M5 3.2 12.6 8 5 12.8Z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" stroke="none"/>',
  loop:
    '<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H11"/><path d="M13 9.5A2.5 2.5 0 0 1 10.5 12H5"/>' +
    '<path d="m9.5 2.2 1.8 1.8-1.8 1.8"/><path d="m6.5 13.8-1.8-1.8 1.8-1.8"/>',
  heart:
    '<path d="M8 13.1S2.6 10 2.6 6.3A2.8 2.8 0 0 1 8 5a2.8 2.8 0 0 1 5.4 1.3C13.4 10 8 13.1 8 13.1Z"/>',
  'heart-fill':
    '<path d="M8 13.1S2.6 10 2.6 6.3A2.8 2.8 0 0 1 8 5a2.8 2.8 0 0 1 5.4 1.3C13.4 10 8 13.1 8 13.1Z" fill="currentColor"/>',
  search: '<circle cx="7" cy="7" r="4.25"/><path d="m10.2 10.2 3.3 3.3"/>',
  plus: '<path d="M8 3.5v9M3.5 8h9"/>',
  folder: '<path d="M2.5 4.5a1 1 0 0 1 1-1h2.8l1.5 1.5h4.7a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1Z"/>',
  export: '<path d="M8 9.5v-7M5.2 5.2 8 2.4l2.8 2.8"/><path d="M3 9v3.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9"/>',
  'chevron-right': '<path d="m6.2 3.8 4.2 4.2-4.2 4.2"/>',
  'chevron-down': '<path d="m3.8 6.2 4.2 4.2 4.2-4.2"/>',
  x: '<path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/>',
  'arrow-up': '<path d="M8 12.5v-9M4.6 6.9 8 3.5l3.4 3.4"/>',
  'arrow-down': '<path d="M8 3.5v9M4.6 9.1 8 12.5l3.4-3.4"/>',
  shuffle:
    '<path d="M2.5 5h1.8c1.3 0 2.1.7 2.8 1.8l1.8 2.4c.7 1.1 1.5 1.8 2.8 1.8h1.8"/>' +
    '<path d="M2.5 11h1.8c1.1 0 1.9-.5 2.5-1.3M9.2 6.3c.6-.8 1.4-1.3 2.5-1.3h1.8"/>' +
    '<path d="m11.8 3.3 1.7 1.7-1.7 1.7M11.8 9.3l1.7 1.7-1.7 1.7"/>',
  tempo: '<path d="M6.2 2.5h3.6l2.7 11H3.5Z"/><path d="M8 10.5 11.6 4.6"/><path d="M5.2 10.5h5.6"/>',
  key: '<path d="M6 12.2V3.6l6.5-1.4v8.5"/><circle cx="4.5" cy="12.2" r="1.6"/><circle cx="11" cy="10.7" r="1.6"/>',
  rescan: '<path d="M13 8a5 5 0 1 1-1.6-3.7"/><path d="M13.2 2.6v3.1h-3.1"/>',
  trash:
    '<path d="M3 4.5h10M6.5 4.5V3h3v1.5"/><path d="m4.5 4.5.6 8.1a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.1"/>',
  reveal:
    '<path d="M9.5 2.5h4v4M13.5 2.5 8 8"/><path d="M12 9.5v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3"/>',
  log: '<path d="M6 4.5h7.5M6 8h7.5M6 11.5h7.5"/><path d="M2.8 4.5h.4M2.8 8h.4M2.8 11.5h.4"/>',
  tag: '<path d="M2.5 3.5v4l6 6 5-5-6-6h-4a1 1 0 0 0-1 1Z"/><circle cx="5.4" cy="5.4" r=".9" fill="currentColor"/>',
  library: '<path d="M2.5 13.5V3M5.5 13.5V3M8.5 13.5l-1.5-10M10.5 3.5l3 9.6"/>',
  check: '<path d="m3.6 8.4 2.9 2.9 5.9-6.6"/>',
  minus: '<path d="M4 8h8"/>',
  wave: '<path d="M2 8v0M4.4 5.5v5M6.8 2.8v10.4M9.2 5v6M11.6 6.6v2.8M14 8v0"/>',
  keys: '<rect x="1.75" y="3.75" width="12.5" height="8.5" rx="1.5"/><path d="M4.6 6.6h.3M7.35 6.6h.3M10.1 6.6h.3M5.2 9.4h5.6"/>',
  rows: '<path d="M2.5 4.25h11M2.5 8h11M2.5 11.75h11"/>',
  bubbles: '<circle cx="8" cy="8" r="5.75"/><circle cx="6.4" cy="9.3" r="2.25"/><circle cx="10" cy="6.5" r="1.4"/>',
  copies:
    '<rect x="5.25" y="5.25" width="8" height="8" rx="1.5"/>' +
    '<path d="M10.75 5.25v-1.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1.5"/>',
  disc: '<circle cx="8" cy="8" r="5.75"/><circle cx="8" cy="8" r="1.5"/><path d="M8 4.3a3.7 3.7 0 0 1 3.7 3.7"/>',
}
</script>

<template>
  <svg
    class="icon"
    viewBox="0 0 16 16"
    aria-hidden="true"
    focusable="false"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    v-html="PATHS[name]"
  ></svg>
</template>
