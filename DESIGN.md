---
name: Auxiox Northstar
description: A precise, calm, studio-grade desktop tool for analyzing and organizing audio sample libraries.
colors:
  signal-blue: "#4f8cff"
  signal-blue-solid: "#2a66d8"
  signal-blue-solid-hover: "#2357bd"
  signal-blue-soft: "#4f8cff29"
  signal-blue-soft-hover: "#4f8cff3d"
  signal-blue-text: "#7cacff"
  on-accent: "#ffffff"
  vault-black: "#12141a"
  raised-slate: "#1a1d26"
  hover-slate: "#21252f"
  hairline: "#2a2f3a"
  ink: "#e6e9ef"
  dim-ink: "#8b93a3"
  loop-green: "#35c48d"
  loop-green-soft: "#35c48d24"
  loop-green-text: "#4fd4a0"
  meter-amber: "#e0a63f"
  meter-amber-soft: "#e0a63f24"
  meter-amber-text: "#eab868"
  alert-red: "#e87070"
  hairline-strong: "#3d4453"
  icon-dim: "#687386"
  separator: "#4d5768"
  wave-idle: "#687386"
  wave-played: "#4f8cff"
  histogram-idle: "#323845"
  histogram-lit: "#8b93a3"
  on-key: "#12141a"
  key-rim: "#00000000"
  camelot-1a: "#56f1da"
  camelot-1b: "#01edca"
  camelot-2a: "#7df2aa"
  camelot-2b: "#3cee81"
  camelot-3a: "#aef589"
  camelot-3b: "#86f24f"
  camelot-4a: "#e8daa1"
  camelot-4b: "#dfca73"
  camelot-5a: "#febfa7"
  camelot-5b: "#ffa07c"
  camelot-6a: "#fdafb7"
  camelot-6b: "#ff8894"
  camelot-7a: "#fdaacc"
  camelot-7b: "#ff81b4"
  camelot-8a: "#f2abe4"
  camelot-8b: "#ee82d9"
  camelot-9a: "#ddb4fd"
  camelot-9b: "#ce8fff"
  camelot-10a: "#becdfd"
  camelot-10b: "#9fb6ff"
  camelot-11a: "#8ee4f9"
  camelot-11b: "#56d9f9"
  camelot-12a: "#55f0f0"
  camelot-12b: "#00ebeb"
typography:
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 650
    lineHeight: 1.3
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    fontSize: "11px"
    fontWeight: 650
    lineHeight: 1.4
    letterSpacing: "0.05em"
  data:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace"
    fontSize: "11.5px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  control: "8px"
  panel: "10px"
  pill: "99px"
  control-sm: "6px"
  mark: "4px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "16px"
  rail-width: "272px"
  row-height: "36px"
components:
  button-secondary:
    backgroundColor: "{colors.raised-slate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
  button-secondary-hover:
    backgroundColor: "{colors.hover-slate}"
    textColor: "{colors.ink}"
  button-primary:
    backgroundColor: "{colors.signal-blue-solid}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.control}"
    padding: "7px 14px"
  chip:
    backgroundColor: "#00000000"
    textColor: "{colors.dim-ink}"
    rounded: "{rounded.pill}"
    padding: "4px 11px"
  chip-active:
    backgroundColor: "{colors.signal-blue-soft}"
    textColor: "{colors.signal-blue-text}"
    rounded: "{rounded.pill}"
    padding: "4px 11px"
  chip-armed:
    backgroundColor: "{colors.hover-slate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  input-search:
    backgroundColor: "{colors.raised-slate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "6px 11px"
  tag-loop:
    backgroundColor: "{colors.loop-green-soft}"
    textColor: "{colors.loop-green-text}"
    rounded: "{rounded.pill}"
    padding: "1.5px 8px"
  tag-oneshot:
    backgroundColor: "{colors.signal-blue-soft}"
    textColor: "{colors.signal-blue-text}"
    rounded: "{rounded.pill}"
    padding: "1.5px 8px"
  top-bar:
    backgroundColor: "{colors.raised-slate}"
    textColor: "{colors.ink}"
    height: "52px"
    padding: "8px 14px"
  filter-rail:
    backgroundColor: "{colors.raised-slate}"
    textColor: "{colors.ink}"
    width: "{spacing.rail-width}"
    padding: "10px 14px 28px"
  list-well:
    backgroundColor: "{colors.vault-black}"
    textColor: "{colors.ink}"
  list-row:
    textColor: "{colors.ink}"
    height: "{spacing.row-height}"
    padding: "0 10px"
  list-row-hover:
    backgroundColor: "{colors.hover-slate}"
  list-row-selected:
    backgroundColor: "{colors.signal-blue-soft}"
  list-row-selected-hover:
    backgroundColor: "{colors.signal-blue-soft-hover}"
  dock:
    backgroundColor: "{colors.raised-slate}"
    textColor: "{colors.ink}"
    padding: "9px 14px 10px"
  status-bar:
    backgroundColor: "{colors.vault-black}"
    textColor: "{colors.dim-ink}"
    height: "30px"
    padding: "0 10px 0 14px"
  nav-item:
    backgroundColor: "#00000000"
    textColor: "{colors.ink}"
    rounded: "{rounded.control-sm}"
    height: "30px"
    padding: "0 8px"
  nav-item-active:
    backgroundColor: "{colors.hover-slate}"
    textColor: "{colors.ink}"
  search-well:
    backgroundColor: "{colors.vault-black}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 8px 0 30px"
  field:
    backgroundColor: "{colors.raised-slate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control-sm}"
    height: "26px"
    padding: "0 7px"
  segmented-control:
    backgroundColor: "{colors.vault-black}"
    rounded: "{rounded.control}"
    padding: "2px"
  segmented-option:
    backgroundColor: "#00000000"
    textColor: "{colors.dim-ink}"
    rounded: "{rounded.control-sm}"
    height: "26px"
    padding: "0 10px"
  segmented-option-on:
    backgroundColor: "{colors.hover-slate}"
    textColor: "{colors.ink}"
  toggle:
    backgroundColor: "#00000000"
    textColor: "{colors.dim-ink}"
    rounded: "{rounded.control-sm}"
    height: "26px"
    padding: "0 9px"
  toggle-on:
    backgroundColor: "{colors.signal-blue-soft}"
    textColor: "{colors.signal-blue-text}"
  icon-button:
    backgroundColor: "{colors.vault-black}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    size: "32px"
  icon-button-small:
    rounded: "{rounded.control-sm}"
    size: "26px"
  checkbox:
    backgroundColor: "{colors.vault-black}"
    rounded: "{rounded.mark}"
    size: "14px"
  checkbox-checked:
    backgroundColor: "{colors.signal-blue-solid}"
    textColor: "{colors.on-accent}"
  facet-row:
    textColor: "{colors.ink}"
    height: "28px"
  filter-token:
    backgroundColor: "{colors.signal-blue-soft}"
    textColor: "{colors.signal-blue-text}"
    rounded: "{rounded.pill}"
    height: "24px"
    padding: "0 6px 0 10px"
  tag-chip:
    backgroundColor: "#00000000"
    textColor: "{colors.dim-ink}"
    rounded: "{rounded.pill}"
    height: "20px"
    padding: "0 8px"
  tag-chip-own:
    backgroundColor: "{colors.hover-slate}"
    textColor: "{colors.ink}"
  tag-input:
    backgroundColor: "#00000000"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "22px"
    width: "132px"
    padding: "0 10px"
  sync-pill:
    backgroundColor: "#00000000"
    textColor: "{colors.dim-ink}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  sync-pill-on:
    backgroundColor: "{colors.signal-blue-soft}"
    textColor: "{colors.signal-blue-text}"
  fold-chip:
    backgroundColor: "#00000000"
    textColor: "{colors.dim-ink}"
    rounded: "{rounded.pill}"
    height: "18px"
    padding: "0 7px 0 3px"
  kept-mark:
    backgroundColor: "{colors.hover-slate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "18px"
    padding: "0 8px"
  keep-button:
    backgroundColor: "#00000000"
    textColor: "{colors.dim-ink}"
    rounded: "{rounded.pill}"
    height: "18px"
    padding: "0 8px"
  popover:
    backgroundColor: "{colors.raised-slate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "14px"
  key-wheel:
    size: "232px"
  key-dot:
    rounded: "{rounded.pill}"
    size: "8px"
  catalog-map:
    backgroundColor: "{colors.vault-black}"
    textColor: "{colors.ink}"
  map-crumb:
    backgroundColor: "#00000000"
    textColor: "{colors.dim-ink}"
    rounded: "{rounded.control-sm}"
    height: "24px"
    padding: "0 6px"
  map-crumb-current:
    textColor: "{colors.ink}"
  map-tip:
    backgroundColor: "{colors.raised-slate}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control-sm}"
    padding: "6px 9px"
  bpm-histogram-bar:
    backgroundColor: "{colors.histogram-idle}"
  bpm-histogram-bar-lit:
    backgroundColor: "{colors.histogram-lit}"
---

# Design System: Auxiox Northstar

## 1. Overview

**Creative North Star: "The Sample Vault"**

Auxiox Northstar's interface is an organized archive: clean shelves, clear labels, everything findable. The user hands over a messy folder of audio and the vault presents it back as ordered, trustworthy rows — BPM, key, instrument, loop or one-shot — each fact legible at a glance. The system is dark-first (a calm, near-black work surface suited to studio environments) with a full light-mode counterpart driven by `prefers-color-scheme`, and it is dense on purpose: a 13px base size, compact controls, and a sticky-header data table are the core of the product, not a compromise.

The philosophy is quiet and machined. Controls feel milled from the surface — compact, precisely bordered, nothing shouting. Color is Restrained: one accent (Signal Blue) reserved for primary actions and active state, plus a small semantic vocabulary (green for loops, amber for AI-derived results, red for errors). The one sanctioned exception is the standard Camelot key colours, a rainbow worn by musical keys and nothing else, so a key reads the same on the wheel, in the map, in a row and in the dock. The system explicitly rejects consumer music-app flash, dated engineer-GUI clutter, and generic AI-tool sparkle — per PRODUCT.md, this is a work tool that should feel like reliable studio gear.

**Key Characteristics:**
- Dark-first, with a paired light theme; both defined as CSS custom properties on `:root`
- Flat surfaces; depth is tonal (three-layer background ramp) plus 1px hairline borders
- One accent used sparingly; semantic soft-tint pills for status
- The Camelot key colours as the only rainbow, worn by keys only
- Compact, information-dense layout tuned for a desktop window
- System font stack; tabular numerals and monospace for data columns

## 2. Colors

A restrained dark palette of layered slates with one blue accent and three semantic status hues, all mirrored in light mode, plus the Camelot key colours, which belong to keys alone.

### Primary
Signal Blue does two different jobs, and they need two different values.

- **Signal Blue** (#4f8cff dark / #2f6fe4 light): the *outline* accent — active filter chips, focused input borders, sort arrows, focus rings, the "one-shot" tag, and the tint behind Signal Blue text. Never decoration. It never carries white text.
- **Signal Blue Solid** (#2a66d8, both themes): the *filled* accent — the only value allowed under On-Accent white. The outline accent under white is 3.2:1, below AA; this is 5.3:1. Used by the primary button and the brand badge.
- **Signal Blue Solid Hover / Active** (#2357bd / #204fb0): filled-accent interaction states. They step **down**, away from the label, so contrast rises on hover instead of collapsing.
- **Signal Blue Soft** (rgba(79,140,255,0.16)): the accent's tint layer for selected/active fills behind Signal Blue text. **Soft Hover** (0.24) is the selected row's hover.
- **On-Accent** (#ffffff): text and glyphs sitting on a Signal Blue Solid fill.

### Neutral
- **Vault Black** (#12141a): the body background; the calm base surface of the vault.
- **Raised Slate** (#1a1d26): raised layer — cards, table, buttons, inputs, log panel.
- **Hover Slate** (#21252f): interaction layer — row and button hover states.
- **Hairline** (#2a2f3a): 1px borders that delineate every panel and control.
- **Ink** (#e6e9ef): primary text.
- **Dim Ink** (#8b93a3): secondary text — column headers, metadata, placeholder-level info. Reserved for genuinely secondary content, never body copy.
- **Hairline Strong** (`--border-strong`; #3d4453 dark / #b9c0cc light): the hairline that has to read against a raised surface it sits on or floats over — the popover edge, checkbox outlines, the dashed tag-input outline, a field's hover border, and the scrollbar thumb on hover. It clears 3:1 on Raised Slate, where plain Hairline does not. Not a replacement for Hairline on ordinary panel edges.
- **Icon Dim** (#687386 dark / #858da0 light): non-text glyphs that must stay perceivable — the drag grip, an unset heart. Above 3:1, never used for text.
- **Separator** (#4d5768 dark / #aeb6c3 light): the dot between facts in the dock's fact line. Decorative punctuation, and the only ink in the system allowed below 3:1.

### Tertiary (semantic status)
- **Loop Green** (#35c48d): the "loop" classification hue; tag text uses its brightened text variant (#4fd4a0 dark / #0b6747 light) on the 14% soft tint.
- **Meter Amber** (#e0a63f): the "AI" provenance hue; tag text uses its text variant (#eab868 dark / #74510c light) on the 14% soft tint.
- **Alert Red** (#e87070 dark / #b13a3a light): errors, the danger button variant, and a tag marked for removal. Text and border only; never a filled surface.

Each status hue ships as a pair: the base hue for fills/borders and a `-text` variant tuned to ≥4.5:1 on the soft tint in both themes — measured over every row state the tag can sit on, selected-and-hovered included, not only over the body. That is why the light `-text` values are darker than their hue suggests (Signal Blue Text light is #2253b8). Tag and active-chip text always use the `-text` variant.

### Data Inks
Colors that draw the collection itself rather than the chrome. Each ships a dark and a light value on `:root`.

- **Wave Idle** (#687386 dark / #858da0 light): the unplayed trace of every waveform, in rows and in the dock. Quieter than body text but above 3:1, because the trace is information.
- **Wave Played** (#4f8cff dark / #2f6fe4 light): the played portion of a waveform; it tracks Signal Blue in both themes, so playback position is the blue the eye lands on.
- **Histogram Idle** (#323845 dark / #d5dae2 light): BPM histogram bars outside the chosen range.
- **Histogram Lit** (#8b93a3 dark / #5a6270 light): BPM histogram bars inside the chosen range, and the range span on the ruler when no range filter is active. Lit is Dim Ink, not blue; the blue belongs to the active span.
- **Map Group Tint** (`--map-group-tint`; 0.04 dark / 0.045 light): the opacity of the Ink wash a catalog-map bubble takes per level of nesting, so depth reads as the wash deepening, without a colour per level.

### Key Colours (Camelot)
The standard Camelot wheel colours that Mixed In Key and the DJ tools after it print, defined once in `keys.js` (`keyColor`): a rainbow round the dial from 1 (aqua) through green, gold, salmon, pink, violet and periwinkle to 12 (cyan), each minor (A) a paler tint of its relative major (B). Values are the `camelot-*` tokens (1A–12B). They are a standard, so they are **identical in both themes**; what changes per theme is what sits on and around them.
- **Where they appear:** only on a key — catalog-map dots, key-wheel segments, the 8px key dot in the row's key cell and in the dock, the hub swatch, the map tooltip's key dot. A sample with no key draws in Wave Idle.
- **On-Key** (`--on-key`; #12141a dark / #1c2230 light): the ink for text and rings on a key colour. The colours are all pale, so it is dark in both themes.
- **Key Rim** (`--key-rim`; transparent dark / rgba(28,34,48,0.32) light): a 1px edge on key dots and swatches where the pale window would swallow the pastel keys. The dark window needs none.
- **Map Key Tint** (`--map-key-tint`; 0.1 dark / 0.2 light): the opacity of a key bubble's wash of its own colour in the catalog map.

### Named Rules
**The Signal Rule.** Signal Blue appears only where it carries state or invites the primary action — one primary button, the active chip, the focused field, the sort indicator, sync state, the keyboard target (the map's chosen bubble included). If a screen is more than ~10% blue, something is decorated, not designed.

**The Key Colour Rule.** The Camelot colours are the one rainbow in the system, and only a musical key may wear one. Never use them for status, categories, instruments, tags or decoration, and never tint chrome with them. Wherever a key colour carries meaning, its Camelot code or key name is in reach (beside the dot, in the hub, inside a dot big enough to hold it, on the key bubble), so a key is never told by colour alone.

**The Soft-Tint Rule.** Status color is always a pair: the hue's `-text` variant for text on its own ~14% tint fill. Never full-saturation fills, never colored text on an unrelated background, never a text/tint combination below 4.5:1.

**The No-Brightness Rule.** Hover and active states are tokens, never `filter: brightness()`. A brightness filter has one direction and this system has two themes: brightening reads as "lighter" in dark mode and as "washed out" in light, it drags the element's *text* along with its background, and on a filled accent it moves the surface toward the white label and destroys the contrast the fill was chosen for. Every interactive surface ships an explicit hover value per theme.

## 3. Typography

**Body Font:** system sans stack (-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)
**Label/Mono Font:** ui-monospace ('SF Mono', Menlo, monospace) for file names and data

**Character:** One family, tightly tuned. The native system sans keeps the app feeling like proper desktop software on every OS; hierarchy comes from weight (400–700) and small size steps, not from scale drama.

### Hierarchy
- **Title** (650, 13px, 1.3): the app name in the top bar — deliberately modest, the size of the controls beside it. The only text larger is a 15px/650 heading where the window has nothing else to say: the first-run and no-results states, the drop target.
- **Body** (400, 13px, 1.5): the base size for controls and general text; table cells run 12.5px.
- **Label** (650, 11px, 0.05em tracking, uppercase): table column headers only.
  - *Extended use:* the same Label voice now also heads the filter rail's facets (KEY, BPM, INSTRUMENT, TAGS), the export popover's destination, and the PROJECT label at the front of the top bar's project cluster. Each labels a column or group of data, the job the table header already does. It never sits above a headline or a section as decoration.
- **Data** (400, 11.5px mono): file names and paths; numeric columns (BPM, duration) use `font-variant-numeric: tabular-nums` so values align.

### Named Rules
**The Tabular Rule.** Every number a user might compare down a column — BPM, duration, counts, percentages — renders in tabular numerals. Jittering digits read as imprecision, and precision is the product.

## 4. Elevation

This system is flat by doctrine: no box-shadows anywhere. Depth is conveyed tonally through the three-layer background ramp — Vault Black (base) → Raised Slate (panels, controls) → Hover Slate (interaction) — with 1px Hairline borders marking every edge. A control reads as "on top" because it is one step lighter and cleanly outlined, the way a module sits in a rack.

Floating surfaces follow the same doctrine. A popover is Raised Slate with a Hairline Strong edge and a 10px radius, with no shadow; the stronger edge does the separating a shadow would.

### Named Rules
**The No-Shadow Rule.** Shadows are prohibited. If a new surface needs separation, give it the next background step and a Hairline border. If tonal layering can't separate it, the layout is too deep.

## 5. Components

Quiet and machined: compact, precisely bordered controls that feel milled from the surface.

### Buttons
- **Shape:** gently rounded (8px radius), compact padding (7px 14px), 12.5px medium text (weight 550)
- **Secondary (default):** Raised Slate fill, Hairline border, Ink text
- **Primary:** Signal Blue **Solid** fill and border, white text — one per screen: "Add a sample folder" on the first-run screen, "Copy N samples" in Export
- **Danger:** transparent fill, Alert Red text and border
- **Hover:** secondary steps to Hover Slate with a Dim Ink border; primary steps to Signal Blue Solid Hover; both over a 120ms ease
- **Focus:** 2px Signal Blue outline, 2px offset, via `:focus-visible` (keyboard only)
- **Disabled:** 45% opacity, cursor reverts

### Chips (filter pills)
- **Style:** pill-shaped (99px radius), transparent with Hairline border, Dim Ink text, 12px
- **Active:** Signal Blue Soft fill, Signal Blue border, Signal Blue Text, weight 600
- **On but not filtering** (a setting such as Half & double time before any range exists): Hover Slate fill, Ink text, a 12px check

### Cards / Containers
- **Corner Style:** 10px radius on panels (table wrap, log panel)
- **Background:** Raised Slate on Vault Black
- **Shadow Strategy:** none — see Elevation
- **Border:** 1px Hairline on every panel
- **Internal Padding:** compact 8–14px steps

### Inputs / Fields
- **Style:** 1px Hairline border, 12.5px text, one tonal step off the pane. Two sizes, two radii: the 32px search well at 8px (`rounded.control`), and 26px fields and selects at 6px (`rounded.control-sm`). Details under Wells, Fields and Selects.
- **Focus:** border shifts to Signal Blue; no glow, no ring

### Status Tags
The signature component: classification results as tiny pills (1.5px 8px padding, 11px text, weight 650; 11px is the floor for functional text, and these are the main type label on every row). Loop Green pill for loops, Signal Blue pill for one-shots, Meter Amber pill marking AI-derived values. Each hue's `-text` variant on the matching ~14% soft tint, per the Soft-Tint Rule.

### Data Table
The heart of the vault: sticky uppercase Label headers (clickable to sort, Signal Blue arrow on the active column), 12.5px cells, hairline row separators, Hover Slate row hover, mono file names, tabular-nums numeric columns. Ellipsized paths use `direction: rtl` so the file name — the part users care about — stays visible. Long file names are cut in the middle, not at the end. The end that always shows starts at the part that tells two files of one pack apart — the take or variation number — and runs on through any trailing tempo and key to the extension ("…11_90bpm_Dmin.wav", "…Take07.wav"). Tempo and key have columns of their own, so a cut that kept only them would make every take look the same. A name with no such part keeps its last 12 characters. The same split applies to the dock's name. Columns are sized so the name keeps its room: at the 1280 default the row waveform is 112px (150px from an 1100px list, 96px under 820px). The key cell (106px) leads with the key's 8px Key Dot, 6px before the key name, its Camelot code in the `title`.

**Keyboard.** ↑↓ browse, Shift extends the selection from an anchor row, Space plays or stops, Enter plays from the start, ←→ scrub. A filter control clicked with the mouse hands these keys back to the list; tabbed to, it keeps them. K keeps the focused copy of a duplicate. Single-letter shortcuts (F, K, L, T, /, ?) can be switched off in the keyboard map.

### Progress
An 8px pill-shaped track (Raised Slate, Hairline border). Determinate fills with solid Signal Blue via `transform: scaleX()` (never `width` — no layout animation); indeterminate slides a 30% segment over a 1.1s alternating ease. Under `prefers-reduced-motion`, the sweep is replaced by a static dimmed full track. Percentage readout in tabular-nums Dim Ink.

### App Shell
The library window is a column of full-bleed panes, edge to edge, divided only by 1px Hairlines; no pane floats as a card inside the window.
- **Top bar** (min 52px, Raised Slate, Hairline bottom edge): app name, the search well, the project cluster, then the top actions (secondary buttons) pushed to the right.
- **Filter rail** (272px, `--rail-w`; Raised Slate, Hairline right edge; scrolls on its own): library nav, then facets — key wheel, BPM ruler, instruments, tags — each a block of 14px/16px vertical padding under a Label heading, separated by Hairlines.
- **List well** (Vault Black): the list bar (type segmented control, filter tokens, count, sort, then the List / Map switch) over the table or the Catalog Map. In map mode the sort select becomes "Group by sound / key / folder". Header row 32px on Vault Black; rows a fixed 36px (`--row-h`), because the virtualized list measures in whole rows and every cell is nowrap.
- **Dock** (Raised Slate, Hairline top edge): the selected sample's name (12.5px mono, weight 600, a step above the rows), fact line (the key as Key Dot, key name and its Camelot code at weight 600), actions, scrub waveform transport (48px) and tag editor. Its height never changes with the selection — the tag row holds its place before anything is picked — so the first pick does not push the list. The Drag to DAW grip is a Tab stop: a drag needs a pointer, so from the keyboard Enter shows the file it would carry in Finder or Explorer.
- **Status bar** (30px, Vault Black, Hairline top edge, 11.5px Dim Ink): counts, keyboard hints as `kbd` keys inside a button that opens the keyboard map, the log toggle.
- **Status strip** (under the top bar, only when there is news): scan and copy progress, with a neutral Cancel (stopping keeps what was analyzed, so it is not a danger action); a clean scan's report ("160 samples analyzed · 74 with a key · 86 without one, mostly drums and FX · 72 with a tempo" — the drums-and-FX clause only when true of that folder), which clears itself after 12s; problems, which stay until dismissed; a removed folder, with Undo; and duplicate checks and clean-ups: "Checking for duplicates" and "Moving copies to the Trash" with progress (a clean-up has no Cancel: a half-moved group is worse than a finished one), then what happened ("Moved 12 copies to the Trash"), with Undo while the app stays open.
- **Narrow windows** (opens at 1280, shrinks to 960): at 1240px toggle and brand words collapse to short forms or icons; at 1080px top-action labels and the List / Map labels go icon-only (names stay for screen readers and in a `title`), the PROJECT label drops, the dock's facts shrink to instrument · key · BPM (length and format go), and the status-bar hints shrink to the Shortcuts button. The row waveform gives up width before the name does — 150px from an 1100px list, 112px below it (the 1280 default), 96px below 820px; below 760px the Instrument column drops, which is why the dock keeps it.
- **Short windows** (under 720px tall, the 640 minimum beside a DAW): the dock tightens (6px gaps) and its scrub waveform drops to 36px, the strip to 36px, and the key wheel to 196px so the BPM ruler shows without scrolling the rail. A narrow list puts filter tokens on their own line rather than letting groups wrap in turn.
- **Skip link:** the first Tab stop, hidden until focused: "Skip to the sample list".
- **Drop target:** files dragged over the window cover it with a Vault Black field and a 1.5px dashed Signal Blue frame inset 12px: a folder icon, "Drop a folder to add it to the library", and the local-and-originals-untouched line. The backend receives the drop (only it can see the real path).
- **Library nav:** 30px rows, 6px radius, 15px icon and a tabular count. The current place takes Hover Slate, not Signal Blue — where you are is a place, not a filter. All samples, Favorites, then Duplicates, whose count is the copies a clean-up would move.

### Wells, Fields and Selects
Controls that take input sit inside a well one tonal step off the pane they live on.
- **Search well:** Vault Black in the Raised Slate top bar, 32px tall, 8px radius, 15px search icon inset left; border turns Signal Blue on focus-within.
- **Project cluster:** a 34px Vault Black well (8px radius) holding a Label, a 26px BPM field, a key select, a 1px divider, and two toggles.
- **Field:** Raised Slate, Hairline border, 6px radius, 26px tall, 12.5px text; hover lifts the border to Hairline Strong, focus turns it Signal Blue. Number fields are 46px, centered, tabular.
- **Select:** a Field with native chrome removed and a drawn 16px-grid chevron (`--chevron`, Dim Ink stroke per theme) at the right, 24px right padding.

### Segmented Control
A well (8px radius, 2px padding, Hairline border) of 26px options at 6px radius, 12px weight-550 Dim Ink text with tabular counts. The chosen option rises to Hover Slate with Ink text — neutral, not blue: it chooses a view, it does not filter. The well flips with its pane: Vault Black on raised panes, Raised Slate in the Vault Black list bar. A mini variant runs 20px. The List / Map switch at the end of the list bar is one too, with 14px rows and bubbles icons, 9px padding and a 5px gap; under 1080px its labels go icon-only (kept for screen readers).

### Toggles
26px, 6px radius, transparent with Dim Ink text and an optional 14px icon; hover takes Hover Slate and Ink. On is the active-chip treatment: Signal Blue Soft fill, Signal Blue border, Signal Blue Text. Used for Match tempo and Match key — state that changes what plays. Auto-play is a toggle too, but a browsing preference rather than a change to the sound, so its on state is neutral: Hover Slate fill, Ink text. A toggle that needs a project value it does not have yet is `aria-disabled` at 50% opacity, not `disabled`: it stays a Tab stop, and clicking it focuses the field that is missing.

### Icon Buttons
32px square, 8px radius, Vault Black with a Hairline border; small is 26px at 6px radius with a 14px icon. Hover follows the secondary button (Hover Slate, Dim Ink border); on follows the toggle.

### Key Wheel
The signature filter: a 232px circle of fifths, 12 major keys on the outer ring and 12 relative minors inside, in a Vault Black well on the rail. Every segment wears its key's Camelot colour, so the wheel is also the Catalog Map's legend.
- **Density:** each segment is its key colour at fill-opacity 0.36 + 0.54 × √(count ÷ busiest key); an empty key keeps a 0.1 trace of its colour and a Dim Ink label, so the wheel always reads as the Camelot wheel. The ramp starts high because a pastel faint over the dark well turns to mud. Segments are separated by a 2px Raised Slate stroke.
- **Legend band:** every non-empty, unselected segment carries a 3.5px band of its true colour at full strength along its outer edge, clear of the gap — the swatch that matches the key's dots in the map, whatever the body's strength.
- **Labels:** majors 12px/600, minors 10.5px/550; selected labels 700. The ink is measured per segment: On-Key or the window's Ink, whichever contrasts more with the key colour blended into the well at that segment's strength.
- **Selection:** clicking multi-selects; a selected segment is its colour at full strength, and while any key is selected the rest step back to ×0.45 of their density, so the selection always sits beyond the ramp. Hover adds 0.1 opacity and a 1.5px Dim Ink outline; keyboard focus is a 2px Signal Blue outline, On-Key on a selected segment, where blue loses its edge against 10B and 11B.
- **Preview:** on the first-run screen the wheel appears at 184px with nothing to pick: every key faintly in its colour (0.14), Dim Ink labels, the hub reading "No keys yet / add a folder". The map the library will be browsed by, before anything is on it.
- **Project marks:** keys compatible with the project key carry a small dot (2.4px radius, Raised Slate fill, Signal Blue stroke); the project key's own dot is solid Signal Blue (3px) ringed in Raised Slate so it reads on any key colour.
- **Hub readout:** a Raised Slate disc with a Hairline edge reads out the hovered key — a 3.5px key swatch (Key Rim edge) beside the Camelot code (11px/650 Dim Ink), key name (13px/650 Ink), count (11px tabular Dim Ink) — or the selection summary. A key pointed at in the map (a hovered dot) is read out and ringed the same way while the wheel itself is not pointed at.
- **Foot:** mini chips for keyless samples and compatible keys.

### BPM Ruler
A histogram over a dual-thumb range, sharing one axis inset 7px each side so bars and thumbs align.
- **Histogram:** 34px of bars in Histogram Idle; bars inside the range light to Histogram Lit.
- **Rail:** a 2px Hairline line with the range span on it — Histogram Lit when idle, Signal Blue when the range filters, and ghosted Signal Blue (0.35 opacity) over the half- and double-time ranges it also matches.
- **Thumbs:** 14px Ink discs with a 2px Raised Slate ring; focus is a 2px Signal Blue outline.
- **Graduations:** 10.5px Dim Ink tabular tick labels under the rail.
- **Project tick:** a 2px Signal Blue rule through histogram and rail at the project tempo.
- **Below:** two number Fields and a BPM unit; under them a row of mini chips. "Half & double time" is a setting until a range exists: on, it is neutral (Hover Slate fill, Ink text, a 12px check), and it turns Signal Blue only while a BPM range is filtering. "Set 86–95 BPM · project ± 5%" appears once there is a project tempo.

### Catalog Map
The same filtered results as a zoomable circle packing on a canvas (d3 pack, after zoomable circle packing), in the Vault Black list well. Group by sound (family, instrument, key; the default), key (Camelot key, family, instrument) or folder; a level that splits nothing is skipped.
- **Dots:** every sample an equal-size dot in its Camelot colour, keyless in Wave Idle; Key Rim edges dots of 2px radius and up in light. Dots under 1.6px radius are drawn as squares, for speed at 20,000 samples. Dots of the open bubble 11px and up carry their Camelot code in On-Key (650, 9.5–13px); 30px and up also the end of the file name (10px mono).
- **Bubbles:** an Ink wash per depth (Map Group Tint) with a 1px Hairline edge; a key bubble washes in its own colour (Map Key Tint) instead.
- **Labels:** the open bubble's sub-bubbles carry their names (12.5px/600 Ink; 11px Dim Ink count line, or key name and count on a key bubble), haloed with a 4px ground-colour stroke. Each takes the first clear spot — centre, the top or bottom band inside, below, above, then beside it (outward side first) — never over readable dots (6px radius and up) while any spot is clear; dots under a label step back but never below 60%. A name is truncated only when nothing is clear; a key bubble always shows its Camelot code.
- **Rings:** a ground-colour gap (1.5px) between dot and ring so it reads on every key colour. Selected: 1.5px Ink; auditioned: 2px Ink; hover: 1.5px Dim Ink; a hovered bubble a 1.5px Dim Ink outline; the keyboard-chosen bubble a 2px Signal Blue ring 2px outside.
- **Navigation:** click a bubble to zoom into it, click outside to go back, click a dot to audition it like a row. The zoom follows `interpolateZoom`, 340–760ms on a cubic in-out ease, labels fading in over the last 40%; a regroup morphs in 620ms, a filter change in 360ms; all instant under reduced motion.
- **Keyboard:** [ and ] choose a bubble, Enter or + opens it, + alone opens toward the playing sample, − or Backspace goes back, ↑↓ walk the open bubble's dots in the list's keyboard model.
- **Chrome:** a breadcrumb at top-left (24px crumbs, 6px radius, 12px/550 Dim Ink, Hover Slate on hover; the current place Ink at 600; Icon Dim chevrons); a hint at bottom-left (11.5px Dim Ink, `kbd` chips for [ ] choose, + open, − back).
- **Mixes toggle:** "Mixes with 7A · Dm", a neutral mini chip at top-right (the armed style with a check when on), present while a keyed sample is auditioned. On, only dots in keys that mix with it (the same key, its relative, a step either way) stay lit; everything else, keyless included, drops to 0.16.
- **Tooltip:** the Tip recipe built for two lines, up to 300px: the name (600, or mono 550 for files) and a facts line (11.5px tabular Dim Ink) led by the Key Dot.

### Facet Rows (checkboxes)
28px rows: an optional 18px disclosure chevron, a custom checkbox, a 12.5px ellipsized label, and a tabular Dim Ink count; zero-count labels drop to Dim Ink. Under the instrument list, a facet foot holds the "AI-identified only" mini chip with its count — a filter, so it reads as one rather than as a number in the heading. The checkbox is 14px, 4px radius, Vault Black with a Hairline Strong outline (Dim Ink on hover); checked and indeterminate fill Signal Blue Solid with a 12px On-Accent check or minus. The native input stays in the DOM for keyboard and screen readers; focus draws a 2px Signal Blue outline.

### Filter Tokens
Every active filter shows as a removable token in the list bar: a 24px pill with Signal Blue Soft fill, Signal Blue border, 12px weight-600 Signal Blue Text and a 12px x icon; hover steps to Signal Blue Soft Hover. A link-style "Clear all" follows. The search query is a token too, first, quoted and led by the 12px search icon; a tag token is led by the tag icon (no "#"). Key, instrument, tag and AI tokens carry their facet count in tabular weight 500 — for a selected wheel key, whose fill no longer shows density, this is where its count stays. "Clear all" can be undone: the tokens give way to "Filters cleared. Undo" until the next filter change or ten seconds. The zero-results state repeats the tokens, and when the search alone empties the list it names the query instead.

### Tag Chips
User tags are quieter than Status Tags: neutral pills, no hue.
- **Own tags** (added by the user): Hover Slate fill, Ink text, no visible border.
- **From folder names** (derived): transparent with Hairline border, Dim Ink text.
- **Size:** 20px tall, 11.5px text; mini 18px/11px.
- **In rows:** clickable shortcuts to their filter in a 168px column, the ellipsis inside the pill; the first is capped at 72px (own tags lead, and they are the least recoverable names), the second at 48px, then a Dim Ink "+n". Hover lifts to Ink and a Dim Ink border; a tag that is an active filter takes a Signal Blue border and Signal Blue Text.
- **In the rail:** tags are filter Chips (mini) with counts, grouped under 11.5px Dim Ink group labels ("Yours", "From folder names").

### Tag Editor
In the dock: own tags with a 14px round remove button (Dim Ink x, Hairline fill on hover), derived tags beside them, and an inline add field — a 22px pill, 132px wide, with a dashed Hairline Strong outline that turns solid Signal Blue on focus. Backspace in the empty field marks the last own tag (Alert Red border and text, announced to screen readers); only a second Backspace removes it.

### Sync Pill
In the dock's fact line, the tempo and key change being applied to the auditioned sample (e.g. "86 → 90 BPM · +2 st → Dm"): an 11.5px weight-600 tabular pill with Hairline border and Dim Ink text when idle; when matching changes the sound, Signal Blue Soft fill and Signal Blue Text, borderless. The same Signal Blue Text marks the per-row semitone shift beside the key.

Match key follows the wheel's idea of harmony: a sample whose key already mixes with the project key (the same key, its relative, a fifth either side) plays as recorded, and the idle pill says "Key mixes as is"; any other key moves the shortest way to one that does, and the pill names where it lands. The Best fit sort scores keys the same way.

### Duplicates
Copies are a fact about the files, not a state of the sound, so everything here is neutral: no Signal Blue but focus, no status hue. Two files are copies when their bytes match, or when their decoded audio does (a WAV and its AIFF export). Each group has one Kept copy: the one the producer chose, else a name without a "copy" or "(2)" ending, then one with favorites, tags or a lookup, then the earlier library folder, the shallower path and the earlier add.
- **Folding:** in the library, a group shows as its Kept copy alone, carrying a **fold chip** beside the name: an 18px pill, Hairline border, 11px/600 Dim Ink, a 12px chevron and the count of copies under it (Ink with a Dim Ink border on hover or open). Opening it lists the copies under the Kept row, indented 18px, each followed by its folder in 11.5px Dim Ink, which gives way last on a narrow row because the folder is what tells copies apart. The list bar's count ends with "· N copies folded", a link that turns folding off ("Fold copies" turns it back on); the choice is kept between launches.
- **Duplicates view** (the rail's Duplicates place): every group open, Kept first. The waveform and Instrument columns give way to Location (26%): a 76px slot for the mark, then the path from the library folder in 11.5px Dim Ink, so the paths line up. The **Kept mark** is an 18px Hover Slate pill with Ink text, 11px/600; the **Keep this** button is the same pill outlined in Hairline, Dim Ink, shown only on the hovered or picked row, so the column reads as a list of keepers.
- **Dupe bar:** a 42px band under the list bar: one line of 12px Dim Ink with the counts in Ink 600 ("10 samples with copies · 12 copies to clean up. The copy marked Kept stays. · 25 older samples not checked yet."), then "Check 25" (secondary, while older samples lack fingerprints) and "Move 12 copies to the Trash…" (danger). A filter narrows both. With no copies the bar gives way to an empty state: "No duplicates found yet" with a Check button while older samples are unchecked, else "No duplicates".
- **In the dock:** a copy shows "Folded copy" or "Kept copy" in the fact line, and a "+N copies" pill opens or closes its group. In the Duplicates view a copy that is not kept offers "Keep this copy" there. These are the idle Sync Pill, made buttons: Ink with a Dim Ink border on hover, a 12px icon 4px before the text.

### Song Lookup
Identify is the only part of the app that goes online, so it is never automatic: a secondary Identify button (disc icon) in the dock opens a 380px popover, and nothing leaves the machine until Look up is pressed. While a lookup runs, the button reads "Identifying…". A sample with a match carries it in the dock as a pill, "Paper Lanterns · The Marigold Session" (at most 260px, ellipsized; 160px under 1080px), which opens the result. The popover shows one of five views:
- **Token:** what the lookup is for, what it sends (a mono clip of up to 20 seconds, only when Look up is pressed), a monospace password field for the AudD token and a link to where to get one. Save token is the panel's one primary button. A saved token never comes back to the interface: the field stays empty, and Remove token (danger, at the left of the foot) appears beside it.
- **Start:** "Identify this sample", an "Also try pitched versions" checkbox (up to eight more lookups, ±1 to ±4 semitones, for a chop sped up or slowed down), and Look up.
- **Working:** "Lookup 3 of 9: the clip moved down 1 semitone" over an indeterminate Progress bar. Closing the popover does not stop it.
- **Match:** the title as the 13px/650 heading, the artist in Ink under it, then a list of facts between Hairlines (92px Dim Ink terms: Release, Label, Written by, ISRC, In the record), selectable so they can be copied. When a pitched version matched, a line says how far the sample sits from the record. Secondary buttons for Apple Music, Spotify and song.link, each with a 12px external-link icon; the lookup date and a Dim Ink line that a match is a lead, not a clearance; Look up again and Copy details at the foot.
- **No match:** what was tried, and "Try pitched versions (8 lookups)" when only the clip as recorded was.
Errors (no token, a refused token, a sample too short or silent, no connection) show as 12px Alert Red text in the popover, never in the strip.

### Key Dot
A key's Camelot colour as a mark beside its name: 8px circle, the key colour fill, a 1px Key Rim border. In the row's key cell and the dock (6px before the name) and in the map tooltip.

### Popovers
Anchored panels for folders, export, the keyboard map, the duplicate clean-up and Identify: fixed above the window, 6px below the anchor (above it when the panel would run off the bottom, as from the status bar), Raised Slate with a Hairline Strong edge, 10px radius, 14px padding and 12px gaps, no shadow. A 13px/650 heading with a 12px Dim Ink line under it; footer buttons right-aligned. Escape or a press outside closes. Focus moves in on open — to a control marked as the safe answer, else the chosen option of a radio group, else the first control that is not disabled — cycles inside on Tab (the panel lives at the end of the page, so Tab out of it would land in the rail), and goes back to the anchor on close.
- **Folder removal** confirms inline, full width: a 600-weight question, then what happens in Dim Ink — the samples leave the list, the files stay on disk, and the producer's favorites and tags are kept for when the folder returns. Remove and Keep sit under it, right-aligned; focus moves to Keep, the safe answer, which the question describes, and after a removal to the next folder. Removal is also undoable from the status strip. A Hairline separates a long folder list from the footer, so a row cut by the scroll reads as more below.
- **Clean-up confirm** (380px, from the dupe bar's danger button): "Move 12 copies to the Trash?", then in Dim Ink that the Kept copy stays and takes on the others' favorites, tags and lookups, that a DAW project using a removed copy will ask where it went, and that Undo works until quit. Focus lands on Cancel; Move to the Trash is the danger button.
- **Keyboard map:** a 320px panel of 24px rows, `kbd` keys in a 92px column and the action beside them; letter rows dim to 45% when single-letter shortcuts are off. The switch for them is a checkbox under a Hairline at the foot, with a one-line Dim Ink reason.

### Tips
The explanation a control needs — why Match key is waiting, what half and double time catches — in a 12px Ink tip on Raised Slate with a Hairline Strong edge and 6px radius, no shadow, at most 260px wide, 6px below the control (above it near the bottom of the window). It shows on hover after 450ms and at once on keyboard focus; a native `title` reaches neither the keyboard nor, reliably, a screen reader. Every control with a tip names it in `aria-describedby`. The Catalog Map's tooltip is this recipe, two lines.

### Waveforms
Mirrored peak waveforms on every row (22px) and as the dock's scrub transport (48px; 36px in windows under 720px tall). A preview that fails says so over the transport, one line of Alert Red cut to fit with a "Next sample" button; the dock never widens for it, and the log only counts it on the Log button rather than opening. Unplayed in Wave Idle, played in Wave Played; in rows the played portion is revealed by a clip rather than redrawn. The scrub area takes an I-beam cursor, the way a DAW ruler does.

### Icon Set
One authored SVG set: 16px grid, 1.5px stroke, round caps and joins, `currentColor`, drawn inline. Sizes step down to 15, 14, 13, 12 and 11px in denser contexts, never up. Sort arrows, chevrons, transport, heart, tag, grip, copies (duplicates), disc (Identify), and the List / Map pair (rows, bubbles) all come from this set, never from font glyphs or an icon package.

## 6. Do's and Don'ts

### Do:
- **Do** keep Signal Blue at or under ~10% of any screen — primary action, active state, focus, sort indicator, and nothing else (the Signal Rule).
- **Do** pair every status color with its ~14% soft tint fill (the Soft-Tint Rule) — full-strength hue for text, soft tint behind it.
- **Do** use tabular numerals for every comparable number (the Tabular Rule).
- **Do** convey depth with the background ramp (Vault Black → Raised Slate → Hover Slate) and 1px Hairline borders — never shadows.
- **Do** keep motion at 120–250ms ease, conveying state only (hover, progress, width transitions), with a `prefers-reduced-motion` alternative for anything larger (the Catalog Map's 340–760ms zoom is instant under it).
- **Do** maintain both themes: every color token has a dark and light value on `:root`; new tokens must ship with both.
- **Do** sit input controls in a well one tonal step off their pane, with nested corners: an 8px well with 2–3px padding around 6px controls (the segmented control, the project cluster).
- **Do** keep location and view choices neutral (Hover Slate) — library nav, segmented options, a setting that is on but not filtering yet, the volume level — and reserve Signal Blue for filters, toggles that change playback, focus, sort and sync.
- **Do** separate floating surfaces with Hairline Strong (#3d4453 dark) rather than elevation.
- **Do** draw every glyph from the 16px / 1.5px-stroke icon set.
- **Do** keep the list row a fixed 36px; anything that would grow a row clips inside its cell instead.
- **Do** take a key's colour from `keyColor` and nothing else, the same in both themes, with On-Key for text on it and Key Rim at its edge (the Key Colour Rule).

### Don't:
- **Don't** add consumer music-app flash — no Spotify-style gradients, cover-art grids, or entertainment vibes (PRODUCT.md anti-reference). This is a work tool.
- **Don't** add generic AI-tool sparkle — no sparkle emojis, purple gradients, or "magic AI" theatrics around the analysis features (PRODUCT.md anti-reference). The former blue→purple (#7c5cff) gradient on the brand badge and progress fill has been removed; never reintroduce it.
- **Don't** regress into a dated engineer GUI — cramped default widgets, mismatched paddings, unstyled native controls (PRODUCT.md anti-reference). Density is welcome; clutter is not.
- **Don't** use Dim Ink (#8b93a3) for primary content — it is for genuinely secondary text; body copy stays Ink.
- **Don't** introduce box-shadows, colored side-stripe borders, or gradient text. If a 2014-app shadow shows up under a panel, it's wrong by definition.
- **Don't** invent new control shapes — every button shares the 8px/7px-14px recipe; every pill shares the 99px radius. Two shapes for the same job means one is wrong.
- **Don't** use system glyphs or icon fonts for arrows, chevrons, checks or transport; WebKit's own picker and list arrows are hidden where they would appear.
- **Don't** color user tags; hue belongs to the Status Tags (loop, one-shot, AI) and the key colours to keys. User tags stay neutral pills.
- **Don't** spend a Camelot colour on anything that is not a musical key, or let one tint chrome.
- **Don't** let a selected key segment sit inside the density ramp — it must read beyond the busiest key in both themes.
