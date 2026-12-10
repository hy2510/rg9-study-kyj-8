import { warmupTranscriptionWorker } from '@services/localSpeakTranscription'

const STORAGE_KEY = 'low-quality-speech-mode'
const SHOW_PRECISE_SCORING_TOGGLE_FOR_TEST = false

type Listener = () => void

const listeners = new Set<Listener>()

function readDeviceMemory(): number | undefined {
  if (typeof navigator === 'undefined') return undefined
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  return typeof memory === 'number' && Number.isFinite(memory) ? memory : undefined
}

export function canOfferLowQualityMode(): boolean {
  if (SHOW_PRECISE_SCORING_TOGGLE_FOR_TEST) return true
  const memory = readDeviceMemory()
  return memory !== undefined && memory <= 4
}

function readStoredEnabled(): boolean | undefined {
  if (typeof localStorage === 'undefined') return undefined
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === '1') return true
    if (raw === '0') return false
    return undefined
  } catch {
    return undefined
  }
}

function resolveEnabled(): boolean {
  if (!canOfferLowQualityMode()) return false
  const stored = readStoredEnabled()
  if (stored === undefined) return true
  return stored
}

let enabledSnapshot = resolveEnabled()

export function getLowQualityMode(): boolean {
  return enabledSnapshot
}

export function setLowQualityMode(enabled: boolean): void {
  if (!canOfferLowQualityMode()) return
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0')
  } catch {}
  if (enabledSnapshot === enabled) return
  enabledSnapshot = enabled
  listeners.forEach((listener) => listener())
  if (!enabled) void warmupTranscriptionWorker()
}

export function subscribeLowQualityMode(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
