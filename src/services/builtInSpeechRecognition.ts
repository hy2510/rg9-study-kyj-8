export type BuiltInSpeechFailure =
  | 'unsupported'
  | 'not-found'
  | 'permission-denied'
  | 'unavailable'
  | 'network'
  | 'aborted'

export class BuiltInSpeechRecognitionError extends Error {
  readonly reason: BuiltInSpeechFailure

  constructor(reason: BuiltInSpeechFailure) {
    super(reason)
    this.name = 'BuiltInSpeechRecognitionError'
    this.reason = reason
  }
}

type RecognitionAlternative = { transcript: string }
type RecognitionResult = RecognitionAlternative[] & { isFinal: boolean }
type RecognitionResultList = {
  length: number
  [index: number]: RecognitionResult
}
type RecognitionResultEvent = {
  results: RecognitionResultList
}
type RecognitionErrorEvent = { error: string }
type RecognitionInstance = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: RecognitionResultEvent) => void) | null
  onerror: ((event: RecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type RecognitionConstructor = new () => RecognitionInstance

export type BuiltInSpeechSession = {
  result: Promise<string>
  cancel: () => void
}

const MAX_RESTARTS = 50

function getRecognitionConstructor(): RecognitionConstructor | undefined {
  if (typeof window === 'undefined') return undefined
  const speechWindow = window as Window & {
    SpeechRecognition?: RecognitionConstructor
    webkitSpeechRecognition?: RecognitionConstructor
  }
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
}

export function isBuiltInSpeechRecognitionSupported(): boolean {
  return getRecognitionConstructor() !== undefined
}

function mapRecognitionError(code: string): BuiltInSpeechFailure {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'permission-denied'
    case 'audio-capture':
      return 'not-found'
    case 'network':
      return 'network'
    case 'language-not-supported':
    case 'bad-grammar':
      return 'unavailable'
    default:
      return 'unavailable'
  }
}

function joinSpeechText(current: string, next: string): string {
  return `${current} ${next}`.replace(/\s+/g, ' ').trim()
}

export function startBuiltInSpeechRecognition(
  maxDurationMs: number,
): BuiltInSpeechSession {
  let resolveResult: (transcript: string) => void = () => {}
  let rejectResult: (error: BuiltInSpeechRecognitionError) => void = () => {}
  const result = new Promise<string>((resolve, reject) => {
    resolveResult = resolve
    rejectResult = reject
  })

  const Constructor = getRecognitionConstructor()
  if (!Constructor || maxDurationMs <= 0) {
    const reason = Constructor ? 'unavailable' : 'unsupported'
    queueMicrotask(() => {
      rejectResult(new BuiltInSpeechRecognitionError(reason))
    })
    return { result, cancel: () => {} }
  }

  const recognition = new Constructor()
  recognition.lang = 'en-US'
  recognition.continuous = true
  recognition.interimResults = true

  let settled = false
  let stopped = false
  let cancelRequested = false
  let restarts = 0
  let completedText = ''
  let sessionFinalText = ''
  let timer: ReturnType<typeof setTimeout> | null = null

  const finishOk = () => {
    if (settled) return
    settled = true
    if (timer !== null) clearTimeout(timer)
    resolveResult(joinSpeechText(completedText, sessionFinalText))
  }

  const finishError = (reason: BuiltInSpeechFailure) => {
    if (settled) return
    settled = true
    stopped = true
    if (timer !== null) clearTimeout(timer)
    rejectResult(new BuiltInSpeechRecognitionError(reason))
  }

  const consumeSessionText = () => {
    completedText = joinSpeechText(completedText, sessionFinalText)
    sessionFinalText = ''
  }

  recognition.onresult = (event) => {
    let finalText = ''
    for (let index = 0; index < event.results.length; index += 1) {
      const speechResult = event.results[index]
      if (!speechResult?.isFinal) continue
      finalText = joinSpeechText(finalText, speechResult[0]?.transcript ?? '')
    }
    sessionFinalText = finalText
  }

  recognition.onerror = (event) => {
    if (event.error === 'no-speech') return
    if (event.error === 'aborted') {
      if (cancelRequested) finishError('aborted')
      else if (stopped) finishOk()
      else finishError('unavailable')
      return
    }
    finishError(mapRecognitionError(event.error))
  }

  recognition.onend = () => {
    if (settled) return
    consumeSessionText()
    if (cancelRequested) {
      finishError('aborted')
      return
    }
    if (!stopped && restarts < MAX_RESTARTS) {
      restarts += 1
      try {
        recognition.start()
        return
      } catch {
        finishOk()
        return
      }
    }
    finishOk()
  }

  const cancel = () => {
    cancelRequested = true
    stopped = true
    if (timer !== null) clearTimeout(timer)
    try {
      recognition.abort()
    } catch {
      finishError('aborted')
      return
    }
    finishError('aborted')
  }

  timer = setTimeout(() => {
    timer = null
    stopped = true
    try {
      recognition.stop()
    } catch {
      finishOk()
    }
  }, maxDurationMs)

  try {
    recognition.start()
  } catch {
    finishError('unavailable')
  }

  return { result, cancel }
}
