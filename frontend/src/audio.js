/**
 * audio.js
 *
 * The audition engine. Samples play through Web Audio rather than an <audio>
 * element because browsing a pack means retriggering constantly: an
 * AudioBufferSourceNode starts on the next audio frame, while an <audio> tag
 * has to be told to seek and can take tens of milliseconds to make a sound.
 * At the speed people arrow through a folder, that delay is audible as lag.
 *
 * The cost is that files are decoded whole before they play. Sample libraries
 * are short files, so this is the right trade; the LRU cache below keeps
 * re-auditioning a row instant.
 */

const CACHE_LIMIT = 64

export class SamplePlayer {
  constructor() {
    this.ctx = null
    this.gain = null
    this.source = null
    this.buffer = null
    this.cache = new Map()
    this.startedAt = 0
    this.offset = 0
    this.rate = 1
    this.scale = 1
    this.playing = false
    this.loop = false
    this.volume = 0.8
    this.onEnded = null
  }

  /**
   * The context is created on the first real interaction: made any earlier it
   * can start out suspended by the autoplay policy and never produce sound.
   */
  context() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)()
      this.gain = this.ctx.createGain()
      this.gain.gain.value = this.volume
      this.gain.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()
    return this.ctx
  }

  /**
   * Returns { buffer, rate }. The file's own sample rate has to be read from
   * its header, because decodeAudioData resamples everything to the output
   * device's rate -- buffer.sampleRate would report the sound card, not the
   * sample, and quietly relabel a 44.1k file as 48k.
   */
  async load(url, key) {
    const hit = this.cache.get(key)
    if (hit) {
      this.cache.delete(key) // reinsert: Map keeps insertion order, so the
      this.cache.set(key, hit) // oldest key is always the first one out
      return hit
    }

    const ctx = this.context()
    const response = await fetch(url)
    if (!response.ok) throw new Error(`preview request failed (${response.status})`)
    const bytes = await response.arrayBuffer()
    const rate = sampleRateOf(bytes)
    // decodeAudioData detaches the ArrayBuffer, so the header must be read first.
    const buffer = await ctx.decodeAudioData(bytes)

    const entry = { buffer, rate }
    this.cache.set(key, entry)
    if (this.cache.size > CACHE_LIMIT) {
      this.cache.delete(this.cache.keys().next().value)
    }
    return entry
  }

  /**
   * Play `buffer` from `offset` seconds of the *original* sample's timeline.
   *
   * `rate` is the source's playbackRate (pitch and speed together, as on a
   * sampler). `scale` says how much longer `buffer` is than the original --
   * a time-stretched copy is played from offset * scale -- so the transport
   * keeps drawing and scrubbing in the original's seconds whatever is
   * actually sounding.
   */
  play(buffer, offset = 0, { rate = 1, scale = 1 } = {}) {
    const ctx = this.context()
    this.stop()

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = this.loop
    source.playbackRate.value = rate
    source.connect(this.gain)
    source.onended = () => {
      if (this.source !== source) return // superseded by the next sample
      this.source = null
      this.playing = false
      this.offset = 0
      if (this.onEnded) this.onEnded()
    }

    // Starting at or past the end produces silence and no 'ended' event, so
    // a click on the tail of the waveform would hang the transport.
    const at = offset * scale
    const from = at >= buffer.duration ? 0 : Math.max(0, at)
    source.start(0, from)

    this.source = source
    this.buffer = buffer
    this.offset = from
    this.rate = rate
    this.scale = scale
    this.startedAt = ctx.currentTime
    this.playing = true
  }

  stop() {
    if (this.source) {
      this.source.onended = null
      try {
        this.source.stop()
      } catch {
        /* already stopped */
      }
      this.source.disconnect()
      this.source = null
    }
    this.playing = false
  }

  /** Where the playhead is right now, in the original sample's seconds. */
  position() {
    if (!this.buffer) return 0
    if (!this.playing) return this.offset / this.scale
    const elapsed = (this.ctx.currentTime - this.startedAt) * this.rate + this.offset
    const at = this.loop
      ? elapsed % this.buffer.duration
      : Math.min(elapsed, this.buffer.duration)
    return at / this.scale
  }

  setVolume(value) {
    this.volume = value
    if (this.gain) this.gain.gain.value = value
  }

  setLoop(on) {
    this.loop = on
    if (this.source) this.source.loop = on
  }

  dispose() {
    this.stop()
    this.cache.clear()
    if (this.ctx) this.ctx.close()
  }
}

/* MPEG version -> the three rates its 2-bit index selects from. */
const MPEG_RATES = {
  3: [44100, 48000, 32000], // MPEG 1
  2: [22050, 24000, 16000], // MPEG 2
  0: [11025, 12000, 8000], // MPEG 2.5
}

/** AIFF stores its sample rate as an 80-bit IEEE extended float. */
function extended80(view, at) {
  const exponent = ((view.getUint8(at) & 0x7f) << 8) | view.getUint8(at + 1)
  let mantissa = 0
  for (let i = 0; i < 8; i++) mantissa = mantissa * 256 + view.getUint8(at + 2 + i)
  if (!exponent && !mantissa) return 0
  return Math.round(mantissa * Math.pow(2, exponent - 16383 - 63))
}

/**
 * The sample rate as the file itself declares it, or 0 when it can't be read --
 * in which case the UI says nothing rather than something wrong.
 */
export function sampleRateOf(bytes) {
  const view = new DataView(bytes)
  if (view.byteLength < 32) return 0
  const tag = (at) =>
    String.fromCharCode(
      view.getUint8(at), view.getUint8(at + 1),
      view.getUint8(at + 2), view.getUint8(at + 3)
    )

  try {
    const magic = tag(0)

    if (magic === 'RIFF' && tag(8) === 'WAVE') {
      let at = 12
      while (at + 8 <= view.byteLength) {
        const size = view.getUint32(at + 4, true)
        if (tag(at) === 'fmt ') return view.getUint32(at + 12, true)
        at += 8 + size + (size % 2) // chunks are word-aligned
      }
      return 0
    }

    if (magic === 'FORM' && (tag(8) === 'AIFF' || tag(8) === 'AIFC')) {
      let at = 12
      while (at + 8 <= view.byteLength) {
        const size = view.getUint32(at + 4, false)
        if (tag(at) === 'COMM') return extended80(view, at + 16)
        at += 8 + size + (size % 2)
      }
      return 0
    }

    if (magic === 'fLaC') {
      // STREAMINFO is always the first metadata block: 20 bits, 10 bytes in.
      return (
        (view.getUint8(18) << 12) | (view.getUint8(19) << 4) | (view.getUint8(20) >> 4)
      )
    }

    // MP3: skip an ID3v2 tag (syncsafe length), then read the first frame header.
    let at = 0
    if (tag(0).startsWith('ID3')) {
      at = 10 + ((view.getUint8(6) << 21) | (view.getUint8(7) << 14) |
                 (view.getUint8(8) << 7) | view.getUint8(9))
    }
    const limit = Math.min(view.byteLength - 4, at + 8192)
    for (; at < limit; at++) {
      if (view.getUint8(at) !== 0xff || (view.getUint8(at + 1) & 0xe0) !== 0xe0) continue
      const version = (view.getUint8(at + 1) >> 3) & 3
      const index = (view.getUint8(at + 2) >> 2) & 3
      const rates = MPEG_RATES[version]
      if (rates && index < 3) return rates[index]
    }
  } catch {
    /* a truncated or unusual header is not worth an error */
  }
  return 0
}

/**
 * Reduce a buffer to one peak per pixel column. Peak (not average) because an
 * averaged waveform of a percussive one-shot looks like a flat line, and the
 * transient is the whole point of looking at it.
 */
export function peaks(buffer, columns) {
  const out = new Float32Array(columns)
  if (!columns || !buffer.length) return out

  const channels = []
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c))
  const span = buffer.length / columns

  for (let i = 0; i < columns; i++) {
    const start = Math.floor(i * span)
    const end = Math.min(buffer.length, Math.floor((i + 1) * span))
    let peak = 0
    for (const data of channels) {
      for (let j = start; j < end; j++) {
        const value = data[j] < 0 ? -data[j] : data[j]
        if (value > peak) peak = value
      }
    }
    out[i] = peak
  }
  return out
}

/** 1.4 s -> "0:01.40". Sample lengths are compared, so the digits must not jitter. */
export function timecode(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0
  const minutes = Math.floor(seconds / 60)
  const rest = seconds - minutes * 60
  return `${minutes}:${rest.toFixed(2).padStart(5, '0')}`
}

/**
 * Bake a playback rate into a buffer: what a source node at `rate` would
 * play, as a new buffer. The synced drag-out uses it, since a DAW receives a
 * file, not a playbackRate.
 */
export async function renderAtRate(buffer, rate) {
  if (Math.abs(rate - 1) < 1e-4) return buffer
  const length = Math.max(1, Math.ceil(buffer.length / rate))
  const offline = new OfflineAudioContext(buffer.numberOfChannels, length, buffer.sampleRate)
  const source = offline.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = rate
  source.connect(offline.destination)
  source.start(0)
  return offline.startRendering()
}

/**
 * A buffer as a 24-bit PCM WAV file: the format every DAW opens without a
 * conversion prompt, with headroom a 16-bit render would throw away.
 */
export function encodeWav(buffer) {
  const channels = buffer.numberOfChannels
  const frames = buffer.length
  const bytes = 3
  const dataSize = frames * channels * bytes
  const out = new ArrayBuffer(44 + dataSize)
  const view = new DataView(out)
  const text = (at, value) => {
    for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, channels, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * channels * bytes, true)
  view.setUint16(32, channels * bytes, true)
  view.setUint16(34, 24, true)
  text(36, 'data')
  view.setUint32(40, dataSize, true)

  const data = []
  for (let c = 0; c < channels; c++) data.push(buffer.getChannelData(c))
  let at = 44
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const clamped = Math.max(-1, Math.min(1, data[c][i]))
      const value = Math.round(clamped < 0 ? clamped * 0x800000 : clamped * 0x7fffff)
      view.setUint8(at, value & 0xff)
      view.setUint8(at + 1, (value >> 8) & 0xff)
      view.setUint8(at + 2, (value >> 16) & 0xff)
      at += 3
    }
  }
  return out
}

/** ArrayBuffer -> base64, in slices small enough for String.fromCharCode. */
export function toBase64(bytes) {
  const view = new Uint8Array(bytes)
  let binary = ''
  for (let i = 0; i < view.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, view.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

/** A row's stored waveform overview (base64, one byte per column) as numbers. */
export function decodePeaks(text) {
  if (!text) return null
  try {
    const binary = atob(text)
    const out = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
    return out
  } catch {
    return null
  }
}
