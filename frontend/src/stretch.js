/**
 * stretch.js
 *
 * The main thread's side of the stretcher: hands an AudioBuffer's channels to
 * the worker and turns what comes back into an AudioBuffer the player can
 * loop. Where a module worker cannot start, it stretches inline instead --
 * slower, but the feature still works.
 */

let worker = null
let workerBroken = false
let nextId = 0
const pending = new Map()

function getWorker() {
  if (worker || workerBroken) return worker
  try {
    worker = new Worker(new URL('./stretch.worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      const job = pending.get(data.id)
      if (!job) return
      pending.delete(data.id)
      if (data.error) job.reject(new Error(data.error))
      else job.resolve(data.channels)
    }
    worker.onerror = (event) => {
      event.preventDefault?.()
      workerBroken = true
      worker = null
      for (const job of pending.values()) job.fallback()
      pending.clear()
    }
  } catch {
    workerBroken = true
    worker = null
  }
  return worker
}

async function inline(channels, factor, sampleRate, circular) {
  const { stretch } = await import('./stretch-core.js')
  return stretch(channels, factor, sampleRate, circular)
}

/**
 * Resolve to a new AudioBuffer `factor` times as long as `buffer`, at the
 * same pitch. `circular` for loops, so the result loops cleanly too.
 */
export async function stretchBuffer(ctx, buffer, factor, circular) {
  const channels = []
  // Two channels at most: a stereo image survives, and surround sample
  // libraries are not a thing this app has to preview.
  for (let c = 0; c < Math.min(2, buffer.numberOfChannels); c++) {
    channels.push(buffer.getChannelData(c).slice())
  }
  const args = [factor, buffer.sampleRate, circular]
  const w = getWorker()
  const out = w
    ? await new Promise((resolve, reject) => {
        const id = ++nextId
        pending.set(id, {
          resolve,
          reject,
          fallback: () => inline(channels, ...args).then(resolve, reject),
        })
        // Copied, not transferred: if the worker dies mid-job, the inline
        // fallback still needs these channels intact.
        w.postMessage({ id, channels, factor, sampleRate: buffer.sampleRate, circular })
      })
    : await inline(channels, ...args)

  const result = ctx.createBuffer(out.length, out[0].length, buffer.sampleRate)
  out.forEach((data, c) => result.copyToChannel(data, c))
  return result
}
