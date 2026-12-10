import { useCallback, useEffect, useRef, useState } from 'react'

import {
  BuiltInSpeechRecognitionError,
  type BuiltInSpeechFailure,
  type BuiltInSpeechSession,
  startBuiltInSpeechRecognition,
} from '@services/builtInSpeechRecognition'
import { transcribeSpeakRecordingLocally } from '@services/localSpeakTranscription'
import { getLowQualityMode } from '@services/lowQualitySpeechMode'
import { evaluateSpeakSentence } from '@utils/speak/evaluateSpeakSentence'
import {
  type RecordingSilenceMonitor,
  startRecordingSilenceMonitor,
} from '@utils/speak/recordingSilence'

export type SpeakRecordingResult =
  | 'correct'
  | 'incorrect'
  | 'unsupported'
  | 'error'

export type SpeakMicrophoneError =
  | 'not-found'
  | 'permission-denied'
  | 'unavailable'

type UseSpeakRecordingAnalysisParams = {
  targetSentence: string
  maxDurationMs?: number
}

export function useSpeakRecordingAnalysis({
  targetSentence,
  maxDurationMs,
}: UseSpeakRecordingAnalysisParams) {
  const [isRecordingMode, setIsRecordingMode] = useState(false)
  const [recordingResult, setRecordingResult] = useState<SpeakRecordingResult>()
  const [recognizedText, setRecognizedText] = useState('')
  const [matchedWordIndexes, setMatchedWordIndexes] = useState<number[]>([])
  const [userRecordingUrl, setUserRecordingUrl] = useState<string>()
  const [recordingProgress, setRecordingProgress] = useState(0)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [microphoneError, setMicrophoneError] =
    useState<SpeakMicrophoneError>()
  const [userRecordingBlob, setUserRecordingBlob] = useState<Blob>()
  const isCaptureActiveRef = useRef(false)
  const durationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const recordingProgressFrameRef = useRef<number | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const discardedRecordersRef = useRef(new WeakSet<MediaRecorder>())
  const recordingSessionRef = useRef(0)
  const builtInRecognitionRef = useRef<BuiltInSpeechSession | null>(null)
  const silenceMonitorRef = useRef<RecordingSilenceMonitor | null>(null)
  const wakeLockRef = useRef<WakeLockSentinel | null>(null)

  const releaseWakeLock = useCallback(() => {
    const lock = wakeLockRef.current
    wakeLockRef.current = null
    if (!lock) return
    lock.release().catch(() => {})
  }, [])

  const requestWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined') return
    const wakeLock = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock
    if (!wakeLock) return
    try {
      const sentinel = await wakeLock.request('screen')
      wakeLockRef.current = sentinel
      sentinel.addEventListener('release', () => {
        if (wakeLockRef.current === sentinel) wakeLockRef.current = null
      })
    } catch {
    }
  }, [])

  const revokeUserRecordingUrl = useCallback(() => {
    setUserRecordingUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl)
      return undefined
    })
  }, [])

  const stopUserAudioRecording = useCallback((discard = false) => {
    const recorder = mediaRecorderRef.current
    mediaRecorderRef.current = null

    if (recorder && recorder.state !== 'inactive') {
      if (discard) discardedRecordersRef.current.add(recorder)
      recorder.stop()
      return
    }

    const stream = mediaStreamRef.current
    if (stream) {
      stream.getAudioTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }
  }, [])

  const stopRecordingProgress = useCallback(() => {
    if (recordingProgressFrameRef.current !== null) {
      cancelAnimationFrame(recordingProgressFrameRef.current)
      recordingProgressFrameRef.current = null
    }
  }, [])

  const beginRecordingProgress = useCallback(
    (durationMs: number) => {
      stopRecordingProgress()
      if (durationMs <= 0) return
      const recordingStartedAt = performance.now()
      const updateRecordingProgress = () => {
        const elapsed = performance.now() - recordingStartedAt
        const progress = Math.min(1, elapsed / durationMs)
        setRecordingProgress(progress)
        if (progress < 1 && isCaptureActiveRef.current) {
          recordingProgressFrameRef.current = requestAnimationFrame(
            updateRecordingProgress,
          )
        }
      }
      recordingProgressFrameRef.current = requestAnimationFrame(
        updateRecordingProgress,
      )
    },
    [stopRecordingProgress],
  )

  const resetRecordingAnalysis = useCallback(() => {
    builtInRecognitionRef.current?.cancel()
    builtInRecognitionRef.current = null
    silenceMonitorRef.current?.cancel()
    silenceMonitorRef.current = null
    recordingSessionRef.current += 1
    stopRecordingProgress()
    if (durationTimerRef.current !== null) {
      clearTimeout(durationTimerRef.current)
      durationTimerRef.current = null
    }
    isCaptureActiveRef.current = false
    stopUserAudioRecording(true)
    revokeUserRecordingUrl()
    releaseWakeLock()
    setIsRecordingMode(false)
    setRecordingResult(undefined)
    setRecognizedText('')
    setMatchedWordIndexes([])
    setRecordingProgress(0)
    setIsAnalyzing(false)
    setMicrophoneError(undefined)
    setUserRecordingBlob(undefined)
  }, [
    releaseWakeLock,
    revokeUserRecordingUrl,
    stopRecordingProgress,
    stopUserAudioRecording,
  ])

  const startRecordingAnalysis = useCallback(async () => {
    if (getLowQualityMode()) {
      revokeUserRecordingUrl()
      const sessionId = recordingSessionRef.current + 1
      recordingSessionRef.current = sessionId
      builtInRecognitionRef.current?.cancel()
      builtInRecognitionRef.current = null
      setRecordingResult(undefined)
      setRecognizedText('')
      setMatchedWordIndexes([])
      setRecordingProgress(0)
      setIsAnalyzing(false)
      setMicrophoneError(undefined)
      setUserRecordingBlob(undefined)
      setIsRecordingMode(true)
      isCaptureActiveRef.current = true
      void requestWakeLock()

      const fail = (reason: BuiltInSpeechFailure) => {
        if (sessionId !== recordingSessionRef.current) return
        isCaptureActiveRef.current = false
        stopRecordingProgress()
        setIsRecordingMode(false)
        releaseWakeLock()
        switch (reason) {
          case 'aborted':
            return
          case 'unsupported':
            setRecordingResult('unsupported')
            return
          case 'not-found':
            setMicrophoneError('not-found')
            setRecordingResult('error')
            return
          case 'permission-denied':
            setMicrophoneError('permission-denied')
            setRecordingResult('error')
            return
          case 'unavailable':
          case 'network':
            setMicrophoneError('unavailable')
            setRecordingResult('error')
            return
          default: {
            const neverReason: never = reason
            return neverReason
          }
        }
      }

      if (!maxDurationMs || maxDurationMs <= 0) {
        fail('unavailable')
        return
      }

      beginRecordingProgress(maxDurationMs)
      const session = startBuiltInSpeechRecognition(maxDurationMs)
      builtInRecognitionRef.current = session
      silenceMonitorRef.current?.cancel()
      const silenceMonitor = startRecordingSilenceMonitor()
      silenceMonitorRef.current = silenceMonitor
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
        isCaptureActiveRef.current = false
        stopRecordingProgress()
        setIsRecordingMode(false)
        releaseWakeLock()
        const normalizedTranscript = silent ? '' : transcript.trim()
        const evaluation = evaluateSpeakSentence(
          normalizedTranscript,
          targetSentence,
          silent,
        )
        setRecognizedText(normalizedTranscript)
        setMatchedWordIndexes(evaluation.matchedWordIndexes)
        setRecordingResult(evaluation.isCorrect ? 'correct' : 'incorrect')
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
      setIsRecordingMode(false)
      setRecordingResult('unsupported')
      return
    }

    revokeUserRecordingUrl()
    const sessionId = recordingSessionRef.current + 1
    recordingSessionRef.current = sessionId
    builtInRecognitionRef.current?.cancel()
    builtInRecognitionRef.current = null
    setRecordingResult(undefined)
    setRecognizedText('')
    setMatchedWordIndexes([])
    setRecordingProgress(0)
    setIsAnalyzing(false)
    setMicrophoneError(undefined)
    setIsRecordingMode(true)
    isCaptureActiveRef.current = true
    void requestWakeLock()

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      if (sessionId !== recordingSessionRef.current) return
      const errorName = error instanceof DOMException ? error.name : ''
      setMicrophoneError(
        errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError'
          ? 'not-found'
          : errorName === 'NotAllowedError' ||
              errorName === 'PermissionDeniedError'
            ? 'permission-denied'
            : 'unavailable',
      )
      setRecordingResult('error')
      setIsRecordingMode(false)
      isCaptureActiveRef.current = false
      releaseWakeLock()
      return
    }

    if (sessionId !== recordingSessionRef.current) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }

    const applyFinalEvaluation = (transcript: string, silent: boolean) => {
      if (sessionId !== recordingSessionRef.current) return
      const normalizedTranscript = silent ? '' : transcript.trim()
      const { matchedWordIndexes, isCorrect } = evaluateSpeakSentence(
        normalizedTranscript,
        targetSentence,
        silent,
      )
      setRecognizedText(normalizedTranscript)
      setMatchedWordIndexes(matchedWordIndexes)
      setRecordingResult(isCorrect ? 'correct' : 'incorrect')
    }

    let recorder: MediaRecorder
    try {
      const preferredMimeType = [
        'audio/webm;codecs=opus',
        'audio/ogg;codecs=opus',
        'audio/webm',
      ].find((type) => MediaRecorder.isTypeSupported(type))
      recorder = new MediaRecorder(
        stream,
        preferredMimeType ? { mimeType: preferredMimeType } : undefined,
      )
    } catch {
      stream.getTracks().forEach((track) => track.stop())
      isCaptureActiveRef.current = false
      setIsRecordingMode(false)
      setRecordingResult('error')
      releaseWakeLock()
      return
    }

    const chunks: Blob[] = []
    mediaStreamRef.current = stream
    mediaRecorderRef.current = recorder
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    recorder.onstop = () => {
      stream.getAudioTracks().forEach((track) => track.stop())
      if (mediaStreamRef.current === stream) mediaStreamRef.current = null
      if (discardedRecordersRef.current.has(recorder)) return
      if (chunks.length === 0) {
        if (sessionId === recordingSessionRef.current) {
          setIsAnalyzing(false)
          setRecordingResult('error')
        }
        return
      }

      const blob = new Blob(chunks, {
        type: recorder.mimeType || chunks[0]?.type || 'audio/webm',
      })
      setUserRecordingBlob(blob)
      setUserRecordingUrl((currentUrl) => {
        if (currentUrl) URL.revokeObjectURL(currentUrl)
        return URL.createObjectURL(blob)
      })
      setIsAnalyzing(true)
      void transcribeSpeakRecordingLocally(blob)
        .then(({ text, silent }) => applyFinalEvaluation(text, silent))
        .catch((error) => {
          console.error('[SpeakRecording] local analysis failed', error)
          if (sessionId === recordingSessionRef.current) {
            setRecordingResult('error')
          }
        })
        .finally(() => {
          if (sessionId === recordingSessionRef.current) {
            setIsAnalyzing(false)
          }
        })
    }

    const finishRecording = () => {
      if (
        sessionId !== recordingSessionRef.current ||
        !isCaptureActiveRef.current
      ) {
        return
      }
      isCaptureActiveRef.current = false
      stopRecordingProgress()
      if (durationTimerRef.current !== null) {
        clearTimeout(durationTimerRef.current)
        durationTimerRef.current = null
      }
      setIsRecordingMode(false)
      stopUserAudioRecording()
      releaseWakeLock()
    }

    try {
      if (recorder.state === 'inactive') recorder.start()
    } catch {
      stream.getTracks().forEach((track) => track.stop())
      if (mediaStreamRef.current === stream) mediaStreamRef.current = null
      mediaRecorderRef.current = null
      isCaptureActiveRef.current = false
      setIsRecordingMode(false)
      setRecordingResult('error')
      releaseWakeLock()
      return
    }

    if (!maxDurationMs || durationTimerRef.current !== null) return

    beginRecordingProgress(maxDurationMs)
    durationTimerRef.current = setTimeout(() => {
      finishRecording()
    }, maxDurationMs)
  }, [
    beginRecordingProgress,
    targetSentence,
    maxDurationMs,
    releaseWakeLock,
    requestWakeLock,
    revokeUserRecordingUrl,
    stopRecordingProgress,
    stopUserAudioRecording,
  ])

  useEffect(() => resetRecordingAnalysis, [resetRecordingAnalysis])

  return {
    isRecordingMode,
    isAnalyzing,
    microphoneError,
    matchedWordIndexes,
    recognizedText,
    recordingResult,
    recordingProgress,
    userRecordingUrl,
    userRecordingBlob,
    resetRecordingAnalysis,
    startRecordingAnalysis,
  }
}
