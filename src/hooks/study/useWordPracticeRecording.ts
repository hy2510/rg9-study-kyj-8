import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import {
  BuiltInSpeechRecognitionError,
  type BuiltInSpeechFailure,
  type BuiltInSpeechSession,
  startBuiltInSpeechRecognition,
} from '@services/builtInSpeechRecognition'
import { transcribeSpeakRecordingLocally } from '@services/localSpeakTranscription'
import { getLowQualityMode } from '@services/lowQualitySpeechMode'
import { isWordRecordingMatch } from '@utils/evaluateWordRecording'
import {
  type RecordingSilenceMonitor,
  startRecordingSilenceMonitor,
} from '@utils/speak/recordingSilence'

export type WordPracticeRecordingResult =
  | 'correct'
  | 'incorrect'
  | 'no_microphone'
  | 'error'

const FALLBACK_RECORDING_MS = 2000
const MIN_RECORDING_MS = 1500

const soundDurationCache = new Map<string, number>()

function computeMaxRecordingMs(soundDurationMs: number): number {
  if (!Number.isFinite(soundDurationMs) || soundDurationMs <= 0) {
    return FALLBACK_RECORDING_MS
  }
  const multiplier = soundDurationMs >= 5000 ? 1.4 : 1.2
  return Math.max(MIN_RECORDING_MS, soundDurationMs * multiplier)
}

type UseWordPracticeRecordingParams = {
  targetWord: string
  targetSoundUrl?: string
  onResult?: (result: WordPracticeRecordingResult) => void
}

export function useWordPracticeRecording({
  targetWord,
  targetSoundUrl,
  onResult,
}: UseWordPracticeRecordingParams) {
  const [isRecordingMode, setIsRecordingMode] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [recordingResult, setRecordingResult] =
    useState<WordPracticeRecordingResult>()
  const [recognizedText, setRecognizedText] = useState('')
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const recordingSessionRef = useRef(0)
  const builtInRecognitionRef = useRef<BuiltInSpeechSession | null>(null)
  const silenceMonitorRef = useRef<RecordingSilenceMonitor | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const maxRecordingMsRef = useRef<number>(FALLBACK_RECORDING_MS)
  const hasReportedResultRef = useRef(false)
  const onResultRef = useRef(onResult)

  useLayoutEffect(() => {
    onResultRef.current = onResult
  })

  useEffect(() => {
    if (!targetSoundUrl) {
      maxRecordingMsRef.current = FALLBACK_RECORDING_MS
      return
    }

    const cached = soundDurationCache.get(targetSoundUrl)
    if (cached !== undefined) {
      maxRecordingMsRef.current = computeMaxRecordingMs(cached)
      return
    }

    let cancelled = false
    const probe = new Audio()
    probe.preload = 'metadata'

    const cleanup = () => {
      probe.removeEventListener('loadedmetadata', handleLoaded)
      probe.removeEventListener('error', handleError)
      probe.src = ''
    }

    function handleLoaded() {
      if (cancelled) return
      const durationMs = probe.duration * 1000
      if (Number.isFinite(durationMs) && durationMs > 0) {
        soundDurationCache.set(targetSoundUrl as string, durationMs)
        maxRecordingMsRef.current = computeMaxRecordingMs(durationMs)
      } else {
        maxRecordingMsRef.current = FALLBACK_RECORDING_MS
      }
      cleanup()
    }

    function handleError() {
      if (cancelled) return
      maxRecordingMsRef.current = FALLBACK_RECORDING_MS
      cleanup()
    }

    probe.addEventListener('loadedmetadata', handleLoaded, { once: true })
    probe.addEventListener('error', handleError, { once: true })
    probe.src = targetSoundUrl

    return () => {
      cancelled = true
      cleanup()
    }
  }, [targetSoundUrl])

  const reportResult = useCallback(
    (result: WordPracticeRecordingResult, transcript = '') => {
      if (hasReportedResultRef.current) return
      hasReportedResultRef.current = true
      setIsRecordingMode(false)
      setIsAnalyzing(false)
      setRecordingResult(result)
      setRecognizedText(transcript)
      onResultRef.current?.(result)
    },
    [],
  )

  const releaseActiveStream = useCallback(() => {
    const stream = mediaStreamRef.current
    mediaStreamRef.current = null
    if (!stream) return
    stream.getAudioTracks().forEach((track) => track.stop())
  }, [])

  const resetRecordingAnalysis = useCallback(() => {
    builtInRecognitionRef.current?.cancel()
    builtInRecognitionRef.current = null
    silenceMonitorRef.current?.cancel()
    silenceMonitorRef.current = null
    recordingSessionRef.current += 1

    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }

    const recorder = mediaRecorderRef.current
    mediaRecorderRef.current = null
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop()
    }

    releaseActiveStream()

    hasReportedResultRef.current = false
    setIsRecordingMode(false)
    setIsAnalyzing(false)
    setRecordingResult(undefined)
    setRecognizedText('')
  }, [releaseActiveStream])

  const startRecordingAnalysis = useCallback(async () => {
    if (getLowQualityMode()) {
      resetRecordingAnalysis()
      const sessionId = ++recordingSessionRef.current
      hasReportedResultRef.current = false

      const fail = (reason: BuiltInSpeechFailure) => {
        if (sessionId !== recordingSessionRef.current) return
        switch (reason) {
          case 'aborted':
            return
          case 'unsupported':
          case 'not-found':
          case 'permission-denied':
            reportResult('no_microphone')
            return
          case 'unavailable':
          case 'network':
            reportResult('error')
            return
          default: {
            const neverReason: never = reason
            return neverReason
          }
        }
      }

      const session = startBuiltInSpeechRecognition(maxRecordingMsRef.current)
      builtInRecognitionRef.current = session
      silenceMonitorRef.current?.cancel()
      const silenceMonitor = startRecordingSilenceMonitor()
      silenceMonitorRef.current = silenceMonitor
      setIsRecordingMode(true)
      try {
        const transcript = await session.result
        if (sessionId !== recordingSessionRef.current) {
          silenceMonitor.cancel()
          if (silenceMonitorRef.current === silenceMonitor) {
            silenceMonitorRef.current = null
          }
          return
        }
        silenceMonitorRef.current = null
        const silent = await silenceMonitor.finish()
        if (sessionId !== recordingSessionRef.current) return
        const trimmed = silent ? '' : transcript.trim()
        reportResult(
          isWordRecordingMatch(trimmed, targetWord, silent)
            ? 'correct'
            : 'incorrect',
          trimmed,
        )
      } catch (error) {
        silenceMonitor.cancel()
        if (silenceMonitorRef.current === silenceMonitor) {
          silenceMonitorRef.current = null
        }
        if (error instanceof BuiltInSpeechRecognitionError) {
          fail(error.reason)
          return
        }
        fail('unavailable')
      }
      return
    }

    if (
      typeof MediaRecorder === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      reportResult('error')
      return
    }

    resetRecordingAnalysis()

    const sessionId = ++recordingSessionRef.current
    hasReportedResultRef.current = false

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      if (sessionId !== recordingSessionRef.current) return
      reportResult('no_microphone')
      return
    }

    if (sessionId !== recordingSessionRef.current) {
      stream.getAudioTracks().forEach((track) => track.stop())
      return
    }

    const preferredMimeType = [
      'audio/webm;codecs=opus',
      'audio/ogg;codecs=opus',
      'audio/webm',
    ].find((type) => MediaRecorder.isTypeSupported(type))

    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(
        stream,
        preferredMimeType ? { mimeType: preferredMimeType } : undefined,
      )
    } catch {
      stream.getAudioTracks().forEach((track) => track.stop())
      if (sessionId !== recordingSessionRef.current) return
      reportResult('error')
      return
    }

    mediaRecorderRef.current = recorder
    mediaStreamRef.current = stream

    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }

    recorder.onstop = () => {
      stream.getAudioTracks().forEach((track) => track.stop())
      if (mediaStreamRef.current === stream) mediaStreamRef.current = null

      if (sessionId !== recordingSessionRef.current) return
      setIsRecordingMode(false)

      if (chunks.length === 0) {
        reportResult('error')
        return
      }

      const blob = new Blob(chunks, {
        type: recorder.mimeType || chunks[0]?.type || 'audio/webm',
      })

      setIsAnalyzing(true)
      void transcribeSpeakRecordingLocally(blob)
        .then(({ text, silent }) => {
          if (sessionId !== recordingSessionRef.current) return
          const trimmed = silent ? '' : text.trim()
          reportResult(
            isWordRecordingMatch(trimmed, targetWord, silent)
              ? 'correct'
              : 'incorrect',
            trimmed,
          )
        })
        .catch(() => {
          if (sessionId !== recordingSessionRef.current) return
          reportResult('error')
        })
    }

    try {
      recorder.start()
    } catch {
      stream.getAudioTracks().forEach((track) => track.stop())
      if (mediaStreamRef.current === stream) mediaStreamRef.current = null
      mediaRecorderRef.current = null
      if (sessionId !== recordingSessionRef.current) return
      reportResult('error')
      return
    }

    setIsRecordingMode(true)

    timerRef.current = setTimeout(() => {
      timerRef.current = null
      if (recorder.state !== 'inactive') recorder.stop()
    }, maxRecordingMsRef.current)
  }, [reportResult, resetRecordingAnalysis, targetWord])

  useEffect(() => {
    return () => {
      resetRecordingAnalysis()
    }
  }, [resetRecordingAnalysis])

  return {
    isRecordingMode,
    isAnalyzing,
    recognizedText,
    recordingResult,
    resetRecordingAnalysis,
    startRecordingAnalysis,
  }
}
