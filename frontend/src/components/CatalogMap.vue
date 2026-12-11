<script setup>
/**
 * The catalog as a map: every sample a dot in its key's Camelot colour,
 * packed into bubbles of what it is -- family, instrument, key -- so like
 * sits with like and the shape of the library shows at a glance. Clicking a
 * bubble zooms into it (d3's zoomable circle packing); clicking a dot
 * auditions it, exactly as clicking a list row does.
 *
 * Drawn on a canvas rather than in SVG: a library is tens of thousands of
 * dots, and a zoom redraws every one of them each frame. Layout and drawing
 * live outside Vue's reactivity for the same reason; only the breadcrumb,
 * the tooltip and the screen-reader line are reactive.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { hierarchy, pack } from 'd3-hierarchy'
import { interpolateZoom } from 'd3-interpolate'
import { camelot, camelotOrder, compatibleIds, keyColor, keyLabel, keyName } from '../keys'
import { instrumentLabel } from '../store'
import Icon from './Icon.vue'

const props = defineProps({
  samples: { type: Array, required: true }, // the filtered library
  groupBy: { type: String, default: 'sound' }, // 'sound' | 'key' | 'folder'
  folders: { type: Array, default: () => [] },
  selection: { type: Set, required: true },
  focusKey: { type: String, default: null }, // the sample in the transport
  mixKey: { type: Object, default: null }, // its key, when it has one
  mixes: { type: Boolean, default: true }, // light up only what mixes with it
  rootLabel: { type: String, default: 'All samples' },
  busy: { type: Boolean, default: false }, // a scan is streaming rows in
})
const emit = defineEmits(['pick', 'order', 'peek', 'update:mixes'])

/* ------------------------------------------------------------ hierarchy */

// Ids are paths of group ids. Instrument ids and folder paths contain
// slashes of their own, so the path joins on a control character instead.
const SEP = '\u001f'
const NO_KEY = 99
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

function keyGroup(s) {
  if (!s.key) return { id: 'k:none', name: 'No key', order: NO_KEY }
  return {
    id: `k:${s.kid}`,
    name: camelot(s.key),
    sub: keyLabel(s.key),
    long: keyName(s.key, true),
    key: s.key,
    kid: s.kid,
    order: camelotOrder(s.key),
  }
}

function familyGroup(s) {
  return { id: `f:${s.family}`, name: s.family === 'Unknown' ? 'Unidentified' : s.family }
}

// An instrument's name depends on its siblings ("General drums" only means
// something next to Kick and Snare), so it is named once the level is known.
function instrumentGroup(s) {
  return { id: `i:${s.inst}`, inst: s.inst }
}

function basename(path) {
  const parts = String(path).split(/[/\\]/).filter(Boolean)
  return parts[parts.length - 1] || path
}

/** Whether `path` is the library folder `root` or sits somewhere under it. */
function under(root, path) {
  if (path === root) return true
  const sep = root.includes('\\') && !root.includes('/') ? '\\' : '/'
  return path.startsWith(root.replace(/[/\\]$/, '') + sep)
}

function folderLevels(roots) {
  // Longest first, so a folder added inside another claims its own samples.
  const ordered = [...roots].sort((a, b) => b.length - a.length)
  const owner = new Map()
  const rootOf = (s) => {
    let f = owner.get(s.path)
    if (f === undefined) {
      f = ordered.find((r) => under(r, s.path)) || s.path
      owner.set(s.path, f)
    }
    return f
  }
  return [
    (s) => {
      const f = rootOf(s)
      return { id: `d:${f}`, name: basename(f) }
    },
    (s) => {
      const first = s.path.slice(rootOf(s).length).split(/[/\\]/).find(Boolean)
      return first ? { id: `s:${first}`, name: first } : { id: 's:', name: 'Loose files' }
    },
    instrumentGroup,
  ]
}

function levelsFor(groupBy) {
  if (groupBy === 'key') return [keyGroup, familyGroup, instrumentGroup]
  if (groupBy === 'folder') return folderLevels(props.folders)
  return [familyGroup, instrumentGroup, keyGroup]
}

function nest(items, levels, path) {
  if (!levels.length) return items.map((s) => ({ id: s.id, sample: s }))
  const [level, ...rest] = levels
  const buckets = new Map()
  for (const s of items) {
    const g = level(s)
    const b = buckets.get(g.id)
    if (b) b.items.push(s)
    else buckets.set(g.id, { ...g, items: [s] })
  }
  // A level that splits nothing is skipped: a bubble holding one bubble the
  // same size says nothing. Its id stays in the path, so a bubble keeps its
  // identity when a filter makes its parent redundant.
  if (buckets.size === 1) {
    const [only] = buckets.values()
    return nest(items, rest, path + SEP + only.id)
  }
  return [...buckets.values()].map((b) => {
    const id = path + SEP + b.id
    return {
      id,
      name: b.inst ? instrumentLabel(b.inst, buckets.size) : b.name,
      sub: b.sub,
      long: b.long,
      key: b.key || null,
      kid: b.kid || null,
      order: b.order ?? null,
      children: nest(b.items, rest, id),
    }
  })
}

const keyRank = (s) => (s.key ? camelotOrder(s.key) : NO_KEY)

// Keys pack in wheel order, so 8A sits beside 8B and 9A; anything else packs
// biggest first, the arrangement circle packing draws most evenly. Dots run
// in key order inside their bubble, so colours band instead of speckling.
function siblingOrder(a, b) {
  const sa = a.data.sample
  const sb = b.data.sample
  if (sa && sb) return keyRank(sa) - keyRank(sb) || collator.compare(sa.file, sb.file)
  if (a.data.order !== null && b.data.order !== null) return a.data.order - b.data.order
  return b.value - a.value
}

/* --------------------------------------------------------------- layout */

const D = 1000 // the layout's own units: the whole library is a circle this wide

let root = null
let groups = [] // every bubble, parents before children
let leaves = []
let byId = new Map()
let focusNode = null
let view = [D / 2, D / 2, D] // centre x, centre y, diameter in view
let labelFade = 1

const focusId = ref('')
const crumbs = ref([])
const live = ref('')

function layout() {
  const tree = { id: '', name: props.rootLabel, children: nest(props.samples, levelsFor(props.groupBy), '') }
  const h = hierarchy(tree).sum((d) => (d.sample ? 1 : 0)).sort(siblingOrder)
  // Every dot the same size, so a bubble's area is its sample count. Dots
  // sit a hair apart; bubbles keep a clear gap, in dot radii.
  pack().radius(() => 1).padding((d) => (d.height === 1 ? 0.25 : 1.6))(h)
  const s = D / 2 / h.r
  const ox = h.x
  const oy = h.y
  const nextGroups = []
  const nextLeaves = []
  const nextIds = new Map()
  for (const n of h.descendants()) {
    n.x = (n.x - ox) * s + D / 2
    n.y = (n.y - oy) * s + D / 2
    n.r *= s
    const sample = n.data.sample
    if (sample) {
      n.color = keyColor(sample.key)
      n.kid = sample.kid
      n.code = sample.key ? camelot(sample.key) : ''
      nextLeaves.push(n)
    } else {
      n.color = n.data.key ? keyColor(n.data.key) : null
      n.kid = n.data.kid
      nextGroups.push(n)
    }
    nextIds.set(n.data.id, n)
  }
  return { h, nextGroups, nextLeaves, nextIds }
}

// The bubble a vanished focus falls back to: its nearest ancestor that
// still exists, by id path.
function resolve(id, ids) {
  let path = id
  while (path) {
    const n = ids.get(path)
    if (n?.children) return n
    path = path.slice(0, Math.max(0, path.lastIndexOf(SEP)))
  }
  return ids.get('')
}

let morphing = false

function relayout(animate) {
  finishMorph()
  kbTarget = null
  const { h, nextGroups, nextLeaves, nextIds } = layout()
  const old = byId
  const motion = animate && old.size > 0 && !reduced()
  for (const n of nextIds.values()) {
    const o = motion ? old.get(n.data.id) : null
    // Dots and bubbles that already existed travel from where they were;
    // new ones grow in place.
    n.fx = o ? o.cx : n.x
    n.fy = o ? o.cy : n.y
    n.fr = o ? o.cr : motion ? 0 : n.r
    n.cx = n.fx
    n.cy = n.fy
    n.cr = n.fr
  }
  root = h
  groups = nextGroups
  leaves = nextLeaves
  byId = nextIds
  const nextFocus = resolve(focusId.value, nextIds)
  setFocus(nextFocus)
  const target = [nextFocus.x, nextFocus.y, nextFocus.r * 2]
  if (!motion) {
    view = target
    labelFade = 1
    draw()
    return
  }
  const from = view.slice()
  morphing = true
  labelFade = 0
  // A regroup is the one big move the map makes, so it takes its time; a
  // filter only nudges things.
  const regroup = animate === 'regroup'
  play(regroup ? 620 : 360, (t) => {
    const e = ease(t)
    for (const n of byId.values()) {
      n.cx = n.fx + (n.x - n.fx) * e
      n.cy = n.fy + (n.y - n.fy) * e
      n.cr = n.fr + (n.r - n.fr) * e
    }
    view = from.map((v, i) => v + (target[i] - v) * e)
    labelFade = t < 0.7 ? 0 : (t - 0.7) / 0.3
    if (t === 1) morphing = false
  })
}

function finishMorph() {
  if (!morphing) return
  morphing = false
  for (const n of byId.values()) {
    n.cx = n.x
    n.cy = n.y
    n.cr = n.r
  }
}

function setFocus(node) {
  const changed = node !== focusNode
  focusNode = node
  focusId.value = node.data.id
  crumbs.value = node.ancestors().reverse().map((n) => ({ id: n.data.id, name: crumbName(n) }))
  // ↑ and ↓ walk the dots of the open bubble, in the order they are drawn.
  emit('order', node.leaves().map((n) => n.data.sample))
  if (changed) live.value = describe(node)
}

function crumbName(n) {
  if (!n.parent) return props.rootLabel
  return n.data.key ? `${n.data.name} ${n.data.sub}` : n.data.name
}

function plural(n, one) {
  return `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`
}

function describe(n) {
  const kids = n.children?.filter((c) => c.children).length || 0
  const parts = [crumbName(n), plural(n.value, 'sample')]
  if (kids) parts.push(`in ${plural(kids, 'group')}`)
  return parts.join(', ')
}

/* ----------------------------------------------------------------- zoom */

const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
const reduced = () => reduceQuery.matches
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

let frame = 0
let animating = false

function play(duration, step) {
  cancelAnimationFrame(frame)
  animating = true
  hover = null
  tip.value = null
  const start = performance.now()
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration)
    step(t)
    draw()
    if (t < 1) frame = requestAnimationFrame(tick)
    else {
      frame = 0
      animating = false
      pointerFrame()
    }
  }
  frame = requestAnimationFrame(tick)
}

function zoomTo(node) {
  if (!node?.children) return
  finishMorph()
  kbTarget = null
  setFocus(node)
  const target = [node.x, node.y, node.r * 2]
  if (reduced()) {
    cancelAnimationFrame(frame)
    animating = false
    view = target
    labelFade = 1
    draw()
    pointerFrame()
    return
  }
  const i = interpolateZoom(view, target)
  play(Math.min(760, Math.max(340, i.duration * 0.5)), (t) => {
    view = i(ease(t))
    labelFade = t < 0.6 ? 0 : (t - 0.6) / 0.4
  })
}

function zoomOut() {
  if (focusNode?.parent) zoomTo(focusNode.parent)
}

/** One level towards the sample being auditioned, or into the biggest bubble. */
function zoomIn() {
  if (!focusNode) return
  let child = null
  let n = props.focusKey ? byId.get(props.focusKey) : null
  while (n && n.parent && n.parent !== focusNode) n = n.parent
  if (n?.parent === focusNode && n.children) child = n
  zoomTo(child || focusNode.children?.find((c) => c.children))
}

/* -------------------------------------------------------------- drawing */

const wrapEl = ref(null)
const canvasEl = ref(null)
let ctx = null
let width = 0
let height = 0
let dpr = 1
let theme = null

const TOP = 44 // the breadcrumb row
const BOTTOM = 30 // the hint line
const SIDE = 14
const TAU = Math.PI * 2
const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
const MONO = 'ui-monospace, "SF Mono", Menlo, monospace'
const TITLE_FONT = `600 12.5px ${SANS}`
const SUB_FONT = `11px ${SANS}`

function readTheme() {
  const cs = getComputedStyle(wrapEl.value)
  const v = (name) => cs.getPropertyValue(name).trim()
  theme = {
    bg: v('--bg'),
    text: v('--text'),
    dim: v('--text-dim'),
    border: v('--border'),
    accent: v('--accent'),
    noKey: v('--wave-idle'),
    onKey: v('--on-key'),
    rim: v('--key-rim'),
    groupTint: Number(v('--map-group-tint')) || 0.04,
    keyTint: Number(v('--map-key-tint')) || 0.12,
  }
}

function geometry() {
  const aw = Math.max(1, width - SIDE * 2)
  const ah = Math.max(1, height - TOP - BOTTOM)
  return { cx: width / 2, cy: TOP + ah / 2, k: Math.min(aw, ah) / view[2] }
}

let labelBoxes = []

function draw() {
  if (!ctx || !theme || !root) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const { cx, cy, k } = geometry()
  const vx = view[0]
  const vy = view[1]
  const sx = (x) => (x - vx) * k + cx
  const sy = (y) => (y - vy) * k + cy
  const offscreen = (x, y, r) => x + r < 0 || x - r > width || y + r < 0 || y - r > height

  // Lit means in a key that mixes with the sample playing. A sample with no
  // key is not one of those, so it steps back with the rest.
  const compat = props.mixes && props.mixKey ? new Set(compatibleIds(props.mixKey)) : null
  const lit = (kid) => (!compat || (kid && compat.has(kid)) ? 1 : 0.16)

  // Bubbles: a faint ink wash that deepens with nesting, so depth reads
  // without a colour per level; a key's bubble takes a wash of its colour.
  ctx.lineWidth = 1
  for (const n of groups) {
    const r = n.cr * k
    if (r < 0.75) continue
    const x = sx(n.cx)
    const y = sy(n.cy)
    if (offscreen(x, y, r)) continue
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    if (n.color) {
      ctx.fillStyle = n.color
      ctx.globalAlpha = theme.keyTint * (compat ? lit(n.kid) : 1)
    } else {
      ctx.fillStyle = theme.text
      ctx.globalAlpha = theme.groupTint
    }
    ctx.fill()
    if (r >= 3) {
      ctx.globalAlpha = 1
      ctx.strokeStyle = theme.border
      ctx.stroke()
    }
  }

  // The open bubble's own bubbles carry their names, laid out before the
  // dots so the dots under a name can step back for it (never below 60%:
  // a name must not hide what it names). Biggest first, each name takes
  // the first clear place -- inside its bubble, below it, above it -- and
  // is cut only when none is clear. A bubble its own big dots fill tries
  // outside first. A key's bubble always shows its code, the one word that
  // names it without its colour.
  labelBoxes = []
  const labels = []
  if (labelFade > 0 && focusNode) {
    const circles = (focusNode.children || [])
      .filter((c) => c.children)
      .map((c) => ({ n: c, x: sx(c.cx), y: sy(c.cy), r: c.cr * k }))
      .sort((a, b) => b.r - a.r)
    const clear = (b, self) =>
      b.x0 >= 4 &&
      b.x1 <= width - 4 &&
      b.y0 >= TOP - 6 &&
      b.y1 <= height - BOTTOM &&
      !labelBoxes.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0) &&
      !circles.some((c) => c !== self && rectMeetsCircle(b, c.x, c.y, c.r - 4))
    for (const c of circles) {
      const { n, x, y, r } = c
      const keyed = Boolean(n.data.key)
      if (r < (keyed ? 9 : 16) || offscreen(x, y, r)) continue
      const name = n.data.name
      ctx.font = TITLE_FONT
      const nameW = ctx.measureText(name).width
      const subText = keyed ? `${n.data.sub} · ${n.value.toLocaleString()}` : plural(n.value, 'sample')
      ctx.font = SUB_FONT
      const subW = ctx.measureText(subText).width
      const place = (where, withSub, title = name, tw = nameW) => {
        const w = Math.max(tw, withSub ? subW : 0)
        const tall = withSub ? 24 : 9
        const ty = {
          below: y + r + 13,
          above: y - r - (withSub ? 28 : 13),
          top: y - r + 16,
          bottom: y + r - 7 - tall,
        }[where] ?? (withSub ? y - 7 : y)
        const lx = where === 'left' ? x - r - 8 - w / 2 : where === 'right' ? x + r + 8 + w / 2 : x
        return {
          where,
          title,
          sub: withSub ? subText : '',
          x: lx,
          ty,
          box: { node: n, x0: lx - w / 2 - 5, x1: lx + w / 2 + 5, y0: ty - 9, y1: ty + tall },
        }
      }
      // Dots big enough to read as samples; a name must not sit on them
      // while there is anywhere else to put it.
      const dots = n.leaves().filter((l) => l.cr * k >= 6)
      const onDots = (b) => dots.some((l) => rectMeetsCircle(b, sx(l.cx), sy(l.cy), l.cr * k))
      const insideOwn = (b) => {
        const corners = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]]
        return corners.every(([px, py]) => (px - x) ** 2 + (py - y) ** 2 < (r - 2) ** 2)
      }
      const fits = (o) =>
        clear(o.box, c) &&
        !onDots(o.box) &&
        (o.where === 'top' || o.where === 'bottom' ? insideOwn(o.box) : true)
      // Beside a bubble, the side away from the middle of the open one is
      // the side with room.
      const sides = x < sx(focusNode.cx) ? ['left', 'right'] : ['right', 'left']
      const order = ['center', 'top', 'bottom', 'below', 'above', ...sides]
      let choice = null
      for (const where of order) {
        for (const withSub of [true, false]) {
          if (where === 'center' && withSub && (r < 32 || subW > r * 1.9)) continue
          const option = place(where, withSub)
          if (fits(option)) {
            choice = option
            break
          }
        }
        if (choice) break
      }
      // No spot clear of the dots: the middle, over them, if it is clear of
      // everything else.
      if (!choice) {
        const withSub = r >= 32 && subW <= r * 1.9
        const option = place('center', withSub)
        if (clear(option.box, c)) choice = option
      }
      if (!choice) {
        ctx.font = TITLE_FONT
        const title = keyed ? name : fit(name, r * 1.9)
        if (!title) continue
        const withSub = r >= 32 && subW <= r * 1.9
        choice = place('center', withSub, title, ctx.measureText(title).width)
      }
      labels.push(choice)
      labelBoxes.push(choice.box)
    }
  }
  const underLabel = (x, y, r) =>
    labelBoxes.some((b) => x + r > b.x0 && x - r < b.x1 && y + r > b.y0 && y - r < b.y1)
  const knockout = 1 - 0.4 * labelFade

  // Dots, one path per colour and brightness: a few dozen fills rather than
  // one per sample.
  const batches = new Map()
  for (const n of leaves) {
    const r = Math.max(0.6, n.cr * k)
    if (n.cr * k < 0.2) continue
    const x = sx(n.cx)
    const y = sy(n.cy)
    if (offscreen(x, y, r)) continue
    const color = n.color || theme.noKey
    let alpha = lit(n.kid)
    if (labelBoxes.length && underLabel(x, y, r)) alpha = Math.round(alpha * knockout * 100) / 100
    const id = `${color}|${alpha}`
    let batch = batches.get(id)
    if (!batch) batches.set(id, (batch = { color, alpha, dots: [] }))
    batch.dots.push(x, y, r)
  }
  const rim = theme.rim && theme.rim !== 'transparent'
  for (const { color, alpha, dots } of batches.values()) {
    ctx.beginPath()
    for (let i = 0; i < dots.length; i += 3) {
      const r = dots[i + 2]
      // Under about three pixels across a dot and a square are the same
      // few pixels, and a square costs less than half as much to fill: a
      // whole 20,000-sample library zoomed out stays smooth.
      if (r < 1.6) ctx.rect(dots[i] - r, dots[i + 1] - r, r * 2, r * 2)
      else {
        ctx.moveTo(dots[i] + r, dots[i + 1])
        ctx.arc(dots[i], dots[i + 1], r, 0, TAU)
      }
    }
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    ctx.fill()
    // Pastel keys vanish into a light window without an edge.
    if (rim && dots[2] >= 2) {
      ctx.strokeStyle = theme.rim
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1

  // Inside dots big enough to hold it: the Camelot code, so a key is never
  // told by colour alone; bigger still, the end of the file name. Only the
  // open bubble's own dots: anywhere else a bubble's name sits over them.
  const leafR = leaves.length ? leaves[0].r * k : 0
  if (leafR >= 11 && labelFade > 0) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = theme.onKey
    ctx.globalAlpha = labelFade
    const codeSize = Math.min(13, Math.max(9.5, leafR * 0.42))
    for (const n of leaves) {
      if (n.parent !== focusNode) continue
      const r = n.cr * k
      const x = sx(n.cx)
      const y = sy(n.cy)
      if (offscreen(x, y, r)) continue
      const named = r >= 30
      if (n.code) {
        ctx.font = `650 ${codeSize}px ${SANS}`
        ctx.fillText(n.code, x, named ? y - 6 : y)
      }
      if (named) {
        ctx.font = `10px ${MONO}`
        ctx.fillText(fitEnd(n.data.sample.file, r * 1.6), x, n.code ? y + 8 : y)
      }
    }
    ctx.globalAlpha = 1
  }

  // What is picked, then what the pointer would pick: a ring with a gap of
  // ground between it and the dot, so it reads on every key colour.
  const ring = (n, stroke, color, gap) => {
    const r = Math.max(2.5, n.cr * k)
    const x = sx(n.cx)
    const y = sy(n.cy)
    if (offscreen(x, y, r + 4)) return
    ctx.beginPath()
    ctx.arc(x, y, r + gap / 2, 0, TAU)
    ctx.strokeStyle = theme.bg
    ctx.lineWidth = gap
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, r + gap + stroke / 2, 0, TAU)
    ctx.strokeStyle = color
    ctx.lineWidth = stroke
    ctx.stroke()
  }
  if (props.selection.size <= 2000) {
    for (const id of props.selection) {
      const n = byId.get(id)
      if (n && id !== props.focusKey) ring(n, 1.5, theme.text, 1.5)
    }
  }
  const auditioned = props.focusKey && byId.get(props.focusKey)
  if (auditioned) ring(auditioned, 2, theme.text, 1.5)
  if (hover?.kind === 'leaf' && hover.node !== auditioned) ring(hover.node, 1.5, theme.dim, 1.5)
  const bubbleRing = (n, color, stroke, out) => {
    ctx.beginPath()
    ctx.arc(sx(n.cx), sy(n.cy), n.cr * k + out, 0, TAU)
    ctx.strokeStyle = color
    ctx.lineWidth = stroke
    ctx.stroke()
  }
  if (hover?.kind === 'group' && hover.node !== kbTarget) bubbleRing(hover.node, theme.dim, 1.5, 0)
  // The bubble chosen with [ and ]: keyboard focus, so Signal Blue.
  if (kbTarget) bubbleRing(kbTarget, theme.accent, 2, 2)

  if (labels.length) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.globalAlpha = labelFade
    for (const l of labels) {
      ctx.font = TITLE_FONT
      halo(l.title, l.x, l.ty)
      ctx.fillStyle = theme.text
      ctx.fillText(l.title, l.x, l.ty)
      if (l.sub) {
        ctx.font = SUB_FONT
        halo(l.sub, l.x, l.ty + 15)
        ctx.fillStyle = theme.dim
        ctx.fillText(l.sub, l.x, l.ty + 15)
      }
    }
    ctx.globalAlpha = 1
  }
}

function rectMeetsCircle(b, cx, cy, r) {
  if (r <= 0) return false
  const nx = Math.min(Math.max(cx, b.x0), b.x1)
  const ny = Math.min(Math.max(cy, b.y0), b.y1)
  return (nx - cx) ** 2 + (ny - cy) ** 2 < r * r
}

function halo(text, x, y) {
  ctx.strokeStyle = theme.bg
  ctx.lineWidth = 4
  ctx.strokeText(text, x, y)
}

/** `text` cut at the end to fit `max` pixels in the current font. */
function fit(text, max) {
  if (ctx.measureText(text).width <= max) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= max) lo = mid
    else hi = mid - 1
  }
  return lo > 1 ? `${text.slice(0, lo)}…` : ''
}

/** A file name cut at the start: the end is what tells takes apart. */
function fitEnd(text, max) {
  if (ctx.measureText(text).width <= max) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (ctx.measureText(`…${text.slice(-mid)}`).width <= max) lo = mid
    else hi = mid - 1
  }
  return lo ? `…${text.slice(-lo)}` : ''
}

/* ------------------------------------------------------------- pointing */

let hover = null // { kind: 'leaf' | 'group' | 'out', node }
let px = -1
let py = -1
let moveFrame = 0
const tip = ref(null)

const inside = (n, x, y) => (x - n.x) ** 2 + (y - n.y) ** 2 <= n.r * n.r

/**
 * What a click at (x, y) would do. A bubble's name opens it; a dot big
 * enough to aim at, or any dot once its own bubble is open, plays; anywhere
 * else inside an inner bubble opens that bubble; outside the open bubble
 * goes back up a level.
 */
function targetAt(x, y) {
  if (!focusNode) return null
  for (const b of labelBoxes) {
    if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return { kind: 'group', node: b.node }
  }
  const { cx, cy, k } = geometry()
  const lx = (x - cx) / k + view[0]
  const ly = (y - cy) / k + view[1]
  if (!inside(focusNode, lx, ly)) return focusNode.parent ? { kind: 'out', node: focusNode.parent } : null
  let n = focusNode
  let child = null
  while (n.children) {
    let next = n.children.find((c) => inside(c, lx, ly))
    // Small dots leave gaps between them; the nearest one within a few
    // pixels counts, so the pointer need not land dead centre.
    if (!next && !n.children[0].children && (n === focusNode || n.children[0].r * k >= 7)) {
      let best = (n.children[0].r + 4 / k) ** 2
      for (const c of n.children) {
        const d = (lx - c.x) ** 2 + (ly - c.y) ** 2
        if (d < best) {
          best = d
          next = c
        }
      }
    }
    if (!next) break
    if (n === focusNode) child = next
    n = next
  }
  if (!child) return null
  if (!n.children && (n.parent === focusNode || n.r * k >= 7)) return { kind: 'leaf', node: n }
  return child.children ? { kind: 'group', node: child } : null
}

const CURSOR = { leaf: 'pointer', group: 'zoom-in', out: 'zoom-out' }

function pointerFrame() {
  moveFrame = 0
  if (animating || px < 0) return
  const next = targetAt(px, py)
  const same = next?.node === hover?.node && next?.kind === hover?.kind
  hover = next
  if (canvasEl.value) canvasEl.value.style.cursor = CURSOR[next?.kind] || 'default'
  tip.value = next ? tipFor(next) : null
  if (!same) {
    const n = next?.node
    emit('peek', next?.kind === 'out' ? null : n?.kid || null)
    draw()
  }
}

function onPointerMove(event) {
  const r = canvasEl.value.getBoundingClientRect()
  px = event.clientX - r.left
  py = event.clientY - r.top
  if (!moveFrame) moveFrame = requestAnimationFrame(pointerFrame)
}

function onPointerLeave() {
  px = -1
  hover = null
  tip.value = null
  emit('peek', null)
  draw()
}

function onClick(event) {
  const r = canvasEl.value.getBoundingClientRect()
  const t = targetAt(event.clientX - r.left, event.clientY - r.top)
  if (!t) return
  if (t.kind === 'leaf') emit('pick', t.node.data.sample, event)
  else zoomTo(t.node)
}

function tipFor(t) {
  const n = t.node
  const left = px > width - 300
  const pos = { x: left ? px - 14 : px + 14, y: Math.min(py + 16, height - 70), left }
  if (t.kind === 'out') return { ...pos, title: `Back to ${crumbName(n)}` }
  if (t.kind === 'group') {
    const kids = n.children.filter((c) => c.children).length
    const facts = [plural(n.value, 'sample')]
    if (kids) facts.push(plural(kids, 'group'))
    return {
      ...pos,
      title: n.data.key ? `${n.data.name} · ${n.data.long}` : n.data.name,
      color: n.color,
      facts: facts.join(' · '),
    }
  }
  const s = n.data.sample
  const facts = [
    s.key ? `${camelot(s.key)} · ${keyName(s.key, true)}` : 'No key',
    s.instrument === 'Unknown' ? 'Unidentified' : s.instrument,
  ]
  if (s.bpm) facts.push(`${s.bpm} BPM`)
  facts.push(s.type === 'Loop' ? 'Loop' : 'One-shot')
  return { ...pos, title: s.file, mono: true, color: n.color || theme.noKey, facts: facts.join(' · ') }
}

/* ------------------------------------------------------------- keyboard */

// The bubble [ and ] have chosen inside the open one: what the pointer's
// hover is to a mouse, so any bubble can be reached without a mouse.
let kbTarget = null

function chooseBubble(step) {
  const kids = focusNode?.children?.filter((c) => c.children) || []
  if (!kids.length) return
  const at = kids.indexOf(kbTarget)
  kbTarget = kids[at === -1 ? (step > 0 ? 0 : kids.length - 1) : (at + step + kids.length) % kids.length]
  emit('peek', kbTarget.kid || null)
  live.value = `${describe(kbTarget)}. Enter opens it.`
  draw()
}

// The map's own keys. Everything else -- ↑↓ to audition, Space, ←→ to
// scrub, Enter to play when no bubble is chosen -- falls through to the
// window, which drives the map as it drives the list.
function onKeydown(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const k = event.key
  if (k === ']') chooseBubble(1)
  else if (k === '[') chooseBubble(-1)
  else if ((k === 'Enter' || k === '+' || k === '=') && kbTarget) zoomTo(kbTarget)
  else if (k === '+' || k === '=') zoomIn()
  else if (k === '-' || k === '_' || k === 'Backspace') zoomOut()
  else {
    if (k === 'Escape' && kbTarget) {
      kbTarget = null
      emit('peek', null)
      draw()
    }
    return
  }
  event.preventDefault()
  event.stopPropagation()
}

/* ------------------------------------------------------------ lifecycle */

let resizer = null
const scheme = window.matchMedia('(prefers-color-scheme: dark)')

function onScheme() {
  readTheme()
  draw()
}

let relayoutTimer = 0
let lastRelayout = 0

// While a scan streams rows in, the map settles at most once a second and
// without motion: a library growing under the pointer should not swim.
function scheduleRelayout(kind) {
  clearTimeout(relayoutTimer)
  const wait = props.busy ? Math.max(0, 900 - (performance.now() - lastRelayout)) : 0
  relayoutTimer = setTimeout(() => {
    lastRelayout = performance.now()
    relayout(props.busy ? false : kind)
  }, wait)
}

watch(() => props.samples, () => scheduleRelayout('filter'))
watch(() => [props.groupBy, props.folders], () => scheduleRelayout('regroup'))
watch(() => props.rootLabel, () => {
  if (focusNode) setFocus(focusNode)
})
watch(() => [props.selection, props.focusKey, props.mixKey, props.mixes], () => draw())

onMounted(() => {
  ctx = canvasEl.value.getContext('2d')
  readTheme()
  relayout(false)
  resizer = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width
    height = entry.contentRect.height
    dpr = window.devicePixelRatio || 1
    canvasEl.value.width = Math.round(width * dpr)
    canvasEl.value.height = Math.round(height * dpr)
    draw()
  })
  resizer.observe(wrapEl.value)
  scheme.addEventListener('change', onScheme)
})

onUnmounted(() => {
  cancelAnimationFrame(frame)
  cancelAnimationFrame(moveFrame)
  clearTimeout(relayoutTimer)
  resizer?.disconnect()
  scheme.removeEventListener('change', onScheme)
  emit('peek', null)
})

const mixLabel = computed(() => (props.mixKey ? `Mixes with ${camelot(props.mixKey)} · ${keyLabel(props.mixKey)}` : ''))
// The mouse half of the hint changes with depth; the keys stay put.
const hint = computed(() =>
  crumbs.value.length > 1 ? 'Click outside the bubble to go back' : 'Click a bubble to open it, a dot to play it'
)

defineExpose({ focus: () => canvasEl.value?.focus() })
</script>

<template>
  <div class="map" ref="wrapEl">
    <canvas
      ref="canvasEl"
      class="map-canvas"
      tabindex="0"
      role="application"
      aria-roledescription="sample map"
      :aria-label="`Sample map: ${live || rootLabel}`"
      aria-describedby="map-keys"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
      @click="onClick"
      @keydown="onKeydown"
    ></canvas>
    <p id="map-keys" class="sr-only">
      Left and right square brackets choose a group, Enter or plus opens it, minus or Backspace goes back. Plus
      with no group chosen opens the one holding the playing sample. Up and down arrows play the samples of the
      open group in turn.
    </p>
    <p class="sr-only" aria-live="polite">{{ live }}</p>

    <nav class="map-crumbs" aria-label="Map location">
      <template v-for="(c, i) in crumbs" :key="c.id">
        <Icon v-if="i" name="chevron-right" class="map-crumb-sep" />
        <button
          v-if="i < crumbs.length - 1"
          class="map-crumb"
          @click="zoomTo(byId.get(c.id))"
        >{{ c.name }}</button>
        <span v-else class="map-crumb here" aria-current="location">{{ c.name }}</span>
      </template>
    </nav>

    <div class="map-tools" v-if="mixKey">
      <button
        class="chip mini"
        :class="{ armed: mixes }"
        :aria-pressed="mixes ? 'true' : 'false'"
        data-tip="Keeps lit only the samples in keys that mix with the one playing: the same key, its relative, and a step either way round the wheel"
        aria-describedby="tip"
        @click="emit('update:mixes', !mixes)"
      >
        <Icon v-if="mixes" name="check" class="chip-icon" />{{ mixLabel }}
      </button>
    </div>

    <p class="map-hint" aria-hidden="true">
      {{ hint }}
      <span class="map-hint-keys">
        <kbd>[</kbd><kbd>]</kbd> choose <kbd>+</kbd> open<template v-if="crumbs.length > 1"> <kbd>−</kbd> back</template>
      </span>
    </p>

    <div
      v-if="tip"
      class="map-tip"
      :class="{ left: tip.left }"
      :style="{ left: `${tip.x}px`, top: `${tip.y}px` }"
      aria-hidden="true"
    >
      <span class="map-tip-title" :class="{ mono: tip.mono }">{{ tip.title }}</span>
      <span class="map-tip-facts" v-if="tip.facts">
        <span v-if="tip.color" class="key-dot" :style="{ '--key': tip.color }"></span>{{ tip.facts }}
      </span>
    </div>
  </div>
</template>
