import { stretch } from './stretch-core.js'

// Stretching an eight-second loop is a few hundred milliseconds of FFTs;
// off the main thread, the list keeps scrolling and the transport keeps
// drawing while it happens.
self.onmessage = (event) => {
  const { id, channels, factor, sampleRate, circular } = event.data
  try {
    const out = stretch(channels, factor, sampleRate, circular)
    self.postMessage({ id, channels: out }, out.map((c) => c.buffer))
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) })
  }
}
