/**
 * stretch-core.js
 *
 * Changes a sample's length without changing its pitch: the half of
 * "play this loop in my project's tempo and key" that Web Audio cannot do on
 * its own. (The other half, pitch, is the source node's playbackRate; the
 * player stretches by pitch / tempo first, so the rate change lands the loop
 * back on the project tempo, now in the project key.)
 *
 * It is a phase vocoder with three refinements that decide whether a hip-hop
 * loop survives it:
 *
 *  - Identity phase locking (Laroche & Dolson). Each spectral peak advances
 *    its phase by its measured frequency, and the bins around it keep their
 *    phase relationship to the peak. Without this a stretched chord smears
 *    into the familiar underwater "phasiness".
 *  - Transient resets. On a frame where energy jumps (a kick, a snare), the
 *    bins the hit lit up snap back to their analysis phases, so drum hits
 *    stay hits instead of flamming, while notes ringing underneath carry on.
 *  - One phase rotation for every channel. The rotation is measured on the
 *    mid signal and applied to left and right alike, which keeps the stereo
 *    image where it was. Two channels also ride one complex FFT (left in the
 *    real part, right in the imaginary), so stereo costs no more than mono.
 *
 * A loop is processed circularly: frames that run off the end read from the
 * start, and output that runs off the end wraps around, so the stretched loop
 * still loops without a click at the seam.
 *
 * Runs in a worker (stretch.worker.js); nothing here touches the DOM.
 */

function makeFFT(n) {
  const levels = Math.log2(n)
  const reverse = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    let r = 0
    for (let b = 0, x = i; b < levels; b++, x >>= 1) r = (r << 1) | (x & 1)
    reverse[i] = r
  }
  const cos = new Float64Array(n / 2)
  const sin = new Float64Array(n / 2)
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n)
    sin[i] = Math.sin((2 * Math.PI * i) / n)
  }

  /** In place. The inverse is unscaled; callers divide by n. */
  return function fft(re, im, inverse) {
    for (let i = 0; i < n; i++) {
      const j = reverse[i]
      if (j > i) {
        let t = re[i]
        re[i] = re[j]
        re[j] = t
        t = im[i]
        im[i] = im[j]
        im[j] = t
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1
      const step = n / size
      for (let start = 0; start < n; start += size) {
        for (let j = start, k = 0; j < start + half; j++, k += step) {
          const wr = cos[k]
          const wi = inverse ? sin[k] : -sin[k]
          const l = j + half
          const tr = re[l] * wr - im[l] * wi
          const ti = re[l] * wi + im[l] * wr
          re[l] = re[j] - tr
          im[l] = im[j] - ti
          re[j] += tr
          im[j] += ti
        }
      }
    }
  }
}

const TWO_PI = 2 * Math.PI

function wrap(phase) {
  return phase - TWO_PI * Math.round(phase / TWO_PI)
}

/**
 * Stretch one or two channels by `factor` (2 = twice as long).
 *
 * @param {Float32Array[]} channels  one or two channels of equal length
 * @param {number} factor            output length / input length
 * @param {number} sampleRate
 * @param {boolean} circular         treat the input as a seamless loop
 * @returns {Float32Array[]}
 */
export function stretch(channels, factor, sampleRate, circular) {
  const inLength = channels[0].length
  const size = sampleRate > 60000 ? 4096 : 2048
  if (!inLength || inLength < size || Math.abs(factor - 1) < 1e-4) {
    return channels.map((c) => Float32Array.from(c))
  }

  const outLength = Math.max(1, Math.round(inLength * factor))
  const hop = size / 4 // synthesis hop; the analysis hop is hop / factor
  const half = size / 2
  const bins = half + 1
  const fft = makeFFT(size)

  const window = new Float64Array(size)
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((TWO_PI * i) / size)

  const left = channels[0]
  const right = channels[1] ?? null
  const outLeft = new Float32Array(outLength)
  const outRight = right ? new Float32Array(outLength) : null
  const norm = new Float32Array(outLength)

  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const lRe = new Float64Array(bins)
  const lIm = new Float64Array(bins)
  const rRe = new Float64Array(bins)
  const rIm = new Float64Array(bins)
  const magnitude = new Float64Array(bins)
  const phase = new Float64Array(bins)
  const previousMagnitude = new Float64Array(bins)
  const previousPhase = new Float64Array(bins)
  const synthesis = new Float64Array(bins)
  const peaks = new Int32Array(bins)

  // Spectral flux above ~40 Hz, against a running average, marks a hit. The
  // floor sits under a kick's body, which is most of what a kick is.
  const fluxFloorBin = Math.max(1, Math.round((40 * size) / sampleRate))
  let averageFlux = 0
  let previousStart = 0

  const read = (data, index) => {
    if (circular) return data[((index % inLength) + inLength) % inLength]
    return index >= 0 && index < inLength ? data[index] : 0
  }

  for (let frame = 0; ; frame++) {
    const outCenter = frame * hop
    if (circular ? outCenter >= outLength : outCenter - half >= outLength) break
    const inStart = Math.round(outCenter / factor - half)

    for (let j = 0; j < size; j++) {
      re[j] = read(left, inStart + j) * window[j]
      im[j] = right ? read(right, inStart + j) * window[j] : 0
    }
    fft(re, im, false)

    // Unpack the two real spectra from the one complex transform, and
    // measure the mid signal the phase rotation is derived from.
    let flux = 0
    let loudest = 0
    for (let k = 0; k < bins; k++) {
      const nk = (size - k) % size
      lRe[k] = (re[k] + re[nk]) / 2
      lIm[k] = (im[k] - im[nk]) / 2
      rRe[k] = (im[k] + im[nk]) / 2
      rIm[k] = (re[nk] - re[k]) / 2
      const midRe = lRe[k] + rRe[k]
      const midIm = lIm[k] + rIm[k]
      const m = Math.hypot(midRe, midIm)
      magnitude[k] = m
      phase[k] = Math.atan2(midIm, midRe)
      if (m > loudest) loudest = m
      if (k >= fluxFloorBin) {
        const rise = m - previousMagnitude[k]
        if (rise > 0) flux += rise
      }
    }

    const transient = frame > 0 && flux > averageFlux * 2.2 && flux > loudest * 0.5
    averageFlux = frame === 0 ? flux : averageFlux * 0.9 + flux * 0.1

    if (frame === 0 || loudest < 1e-9) {
      synthesis.set(phase)
    } else {
      const analysisHop = inStart - previousStart || hop / factor
      let peakCount = 0
      const floor = loudest * 1e-4
      for (let k = 1; k < bins - 1; k++) {
        if (magnitude[k] > floor && magnitude[k] > magnitude[k - 1] && magnitude[k] >= magnitude[k + 1]) {
          peaks[peakCount++] = k
        }
      }
      if (!peakCount) {
        synthesis.set(phase)
      } else {
        for (let p = 0; p < peakCount; p++) {
          const k = peaks[p]
          const omega = (TWO_PI * k) / size
          const deviation = wrap(phase[k] - previousPhase[k] - omega * analysisHop)
          synthesis[k] += (omega + deviation / analysisHop) * hop
        }
        // Every other bin keeps its phase offset from the peak whose region
        // it falls in (the midpoint between neighbouring peaks).
        let p = 0
        for (let k = 0; k < bins; k++) {
          while (p < peakCount - 1 && k > (peaks[p] + peaks[p + 1]) / 2) p++
          const peak = peaks[p]
          if (k !== peak) synthesis[k] = synthesis[peak] + (phase[k] - phase[peak])
        }
      }
      // On a hit, only the bins the hit itself lit up (a jump of more than
      // 6 dB) snap back to their measured phase. Resetting the whole frame
      // would also reset the pad ringing under the kick, and the frames
      // either side of it would partly cancel it out.
      if (transient) {
        const quiet = loudest * 1e-3
        for (let k = 0; k < bins; k++) {
          if (magnitude[k] > quiet && magnitude[k] > previousMagnitude[k] * 2) synthesis[k] = phase[k]
        }
      }
    }
    previousMagnitude.set(magnitude)
    previousPhase.set(phase)
    previousStart = inStart

    // Rotate both channels by the same amount, then repack them into one
    // complex spectrum (left + i*right) whose inverse is both signals at once.
    // DC and Nyquist stay real, as a real signal's spectrum must.
    for (let k = 0; k < bins; k++) {
      const theta = k === 0 || k === half ? 0 : synthesis[k] - phase[k]
      const c = Math.cos(theta)
      const s = Math.sin(theta)
      const aRe = lRe[k] * c - lIm[k] * s
      const aIm = lRe[k] * s + lIm[k] * c
      const bRe = rRe[k] * c - rIm[k] * s
      const bIm = rRe[k] * s + rIm[k] * c
      re[k] = aRe - bIm
      im[k] = aIm + bRe
      if (k > 0 && k < half) {
        re[size - k] = aRe + bIm
        im[size - k] = bRe - aIm
      }
    }
    fft(re, im, true)

    const outStart = outCenter - half
    for (let j = 0; j < size; j++) {
      let o = outStart + j
      if (circular) o = ((o % outLength) + outLength) % outLength
      else if (o < 0 || o >= outLength) continue
      const w = window[j]
      outLeft[o] += (re[j] / size) * w
      if (outRight) outRight[o] += (im[j] / size) * w
      norm[o] += w * w
    }
  }

  for (let i = 0; i < outLength; i++) {
    const n = norm[i] > 1e-3 ? norm[i] : 1e-3
    outLeft[i] /= n
    if (outRight) outRight[i] /= n
  }
  return outRight ? [outLeft, outRight] : [outLeft]
}
