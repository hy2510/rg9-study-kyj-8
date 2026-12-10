export const SILENCE_PEAK_THRESHOLD = 0.02

export type RecordingSilenceMonitor = {
  finish: () => Promise<boolean>
  cancel: () => void
}

export function isSilentPcm(samples: Float32Array): boolean {
  for (let index = 0; index < samples.length; index += 1) {
    if (Math.abs(samples[index] ?? 0) >= SILENCE_PEAK_THRESHOLD) return false
  }
  return true
}

export function startRecordingSilenceMonitor(): RecordingSilenceMonitor {
  let peak = 0
  let stopped = false
  let frameId = 0
  let context: AudioContext | undefined
  let stream: MediaStream | undefined
  let settle: Promise<void> = Promise.resolve()

  const cleanup = () => {
    if (stopped) return settle
    stopped = true
    cancelAnimationFrame(frameId)
    stream?.getTracks().forEach((track) => track.stop())
    stream = undefined
    const current = context
    context = undefined
    if (current && current.state !== 'closed') {
      settle = current.close().then(
        () => undefined,
        () => undefined,
      )
    }
    return settle
  }

  const ready = (async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return
    }
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (stopped) {
      stream.getTracks().forEach((track) => track.stop())
      stream = undefined
      return
    }
    context = new AudioContext()
    const source = context.createMediaStreamSource(stream)
    const analyser = context.createAnalyser()
    analyser.fftSize = 2048
    source.connect(analyser)
    const data = new Float32Array(analyser.fftSize)
    const sample = () => {
      if (stopped) return
      analyser.getFloatTimeDomainData(data)
      for (let index = 0; index < data.length; index += 1) {
        const value = Math.abs(data[index] ?? 0)
        if (value > peak) peak = value
      }
      frameId = requestAnimationFrame(sample)
    }
    frameId = requestAnimationFrame(sample)
  })()

  return {
    cancel: () => {
      void ready.then(cleanup, cleanup)
    },
    finish: async () => {
      try {
        await ready
      } catch {
        await cleanup()
        return false
      }
      await cleanup()
      return peak < SILENCE_PEAK_THRESHOLD
    },
  }
}
