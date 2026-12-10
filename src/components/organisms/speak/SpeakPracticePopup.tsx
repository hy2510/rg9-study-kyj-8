import { useEffect, useLayoutEffect, useState } from 'react'

import { useTranslation } from 'react-i18next'
import styled, { css, keyframes } from 'styled-components'

import { IconArrowRightWhite } from '@components/atoms/common/icons/IconArrowRightWhite'
import { IconChevronDown } from '@components/atoms/common/icons/IconChevronDown'
import { IconMicWhite } from '@components/atoms/common/icons/IconMicWhite'
import TextBox from '@components/atoms/common/TextBox'
import PopupLayout from '@components/molecules/common/PopupLayout'
import SpeakModeSettingsPopup from '@components/organisms/speak/SpeakModeSettingsPopup'
import SpeakWaveformComparison from '@components/organisms/speak/SpeakWaveformComparison'
import {
  isTranscriptionWorkerReady,
  warmupTranscriptionWorker,
} from '@services/localSpeakTranscription'
import { useLowQualitySpeechMode } from '@src/hooks/speak/useLowQualitySpeechMode'
import useSpeakFeedbackSound from '@src/hooks/speak/useSpeakFeedbackSound'
import useSpeakUserAudio from '@src/hooks/speak/useSpeakUserAudio'
import { useSpeakRecordingAnalysis } from '@src/hooks/story/useSpeakRecordingAnalysis'
import { SpeakPageProps } from '@src/interfaces/study/speak/ISpeak'
import { getSentenceDisplayTokens } from '@src/utils/speak/sentenceTokens'

type NextData = {
  matchedWordCount: number
  totalWordCount: number
  recognizedText: string
  matchedWordIndexes: number[]
  userRecordingBlob?: Blob
}

type SpeakPracticePopupProps = {
  speakData: SpeakPageProps[]
  quizIndex: number
  onClose: () => void
  isPlaying: boolean
  audioDuration: number
  originalPlaybackProgress: number
  onPlaySentence: () => void
  onReplaySentenceFromBook: () => void
  onBeforeRecord?: () => void
  isSaving: boolean
  onNext: (data: NextData) => Promise<void>
  onSkip: () => Promise<void>
}

export default function SpeakPracticePopup({
  speakData,
  quizIndex,
  onClose,
  isPlaying,
  audioDuration,
  originalPlaybackProgress,
  onPlaySentence,
  onReplaySentenceFromBook,
  onBeforeRecord,
  isSaving,
  onNext,
}: SpeakPracticePopupProps) {
  const { t } = useTranslation()
  const targetSentence = speakData[quizIndex]?.Sentence ?? ''
  const [playbackTrack, setPlaybackTrack] = useState<'original' | 'user'>()
  const [isWaveformReady, setIsWaveformReady] = useState(false)
  const [isModeSettingsOpen, setIsModeSettingsOpen] = useState(false)
  const [isModelReady, setIsModelReady] = useState(isTranscriptionWorkerReady)
  const {
    enabled: lowQualityEnabled,
    canOffer: canOfferLowQuality,
    setEnabled: setLowQualityEnabled,
  } = useLowQualitySpeechMode()

  const {
    isRecordingMode,
    isAnalyzing,
    microphoneError,
    matchedWordIndexes,
    recognizedText,
    recordingResult,
    recordingProgress,
    userRecordingUrl,
    userRecordingBlob,
    startRecordingAnalysis,
    resetRecordingAnalysis,
  } = useSpeakRecordingAnalysis({
    targetSentence,
    maxDurationMs: audioDuration * 1000,
  })

  const {
    isPlaying: isUserAudioPlaying,
    playbackProgress: userPlaybackProgress,
    play: playUserAudio,
    stop: stopUserAudio,
    suspend: suspendUserAudio,
  } = useSpeakUserAudio({
    blob: userRecordingBlob,
  })

  const totalWordCount = targetSentence
    .trim()
    .split(/\s+/)
    .filter(Boolean).length

  useLayoutEffect(() => {
    stopUserAudio()
    setPlaybackTrack(undefined)
    setIsWaveformReady(false)
    resetRecordingAnalysis()
  }, [quizIndex])

  useEffect(() => {
    if (lowQualityEnabled) return
    if (isTranscriptionWorkerReady()) {
      setIsModelReady(true)
      return
    }
    setIsModelReady(false)
    let cancelled = false
    void warmupTranscriptionWorker().then(() => {
      if (!cancelled) setIsModelReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [lowQualityEnabled])

  const { prepareFeedbackAudio } = useSpeakFeedbackSound(recordingResult)

  const handleRecordClick = () => {
    stopUserAudio()
    suspendUserAudio()
    setPlaybackTrack(undefined)
    prepareFeedbackAudio()
    onBeforeRecord?.()
    void startRecordingAnalysis()
  }

  const handleOriginalAudioClick = () => {
    stopUserAudio()
    setPlaybackTrack('original')
    onPlaySentence()
  }

  const handleUserAudioClick = () => {
    if (!userRecordingBlob) return
    if (isUserAudioPlaying) {
      stopUserAudio()
      setPlaybackTrack(undefined)
      return
    }
    setPlaybackTrack('user')
    playUserAudio()
  }

  const isCorrect = recordingResult === 'correct'
  const isIncorrect = recordingResult === 'incorrect'
  const hasFinalResult = isCorrect || isIncorrect
  const isPreparingAi = !lowQualityEnabled && !isModelReady
  const modeName = t(lowQualityEnabled ? 'speak.mode.basic' : 'speak.mode.ai')
  const recordDisabled =
    isPlaying ||
    !isWaveformReady ||
    isPreparingAi ||
    isAnalyzing ||
    audioDuration === 0 ||
    isRecordingMode ||
    isSaving
  const matchedWordIndexSet = new Set(matchedWordIndexes)
  const sentenceDisplayTokens = getSentenceDisplayTokens(targetSentence)

  return (
    <PopupLayout onClose={onClose}>
      <MainContainer isCorrect={isCorrect} isIncorrect={isIncorrect}>
        {isRecordingMode ? (
          <StatusDot $status='recording' aria-hidden />
        ) : isCorrect ? (
          <StatusDot $status='learned' aria-hidden />
        ) : null}
        {isAnalyzing ? (
          <AnalyzingOverlay
            role='status'
            aria-label={t('study.vocabularyPractice.analyzing')}
          >
            <AnalyzingSpinner aria-hidden />
          </AnalyzingOverlay>
        ) : null}
        <SentenceReplayButton type='button' onClick={onReplaySentenceFromBook}>
          <OriginalSentence
            fontSize={1.75}
            fontWeight={600}
            color={isCorrect ? '#199261' : isIncorrect ? '#EF3D64' : 'primary'}
          >
            {sentenceDisplayTokens.map((token, tokenIndex) => {
              if (token.wordIndex === undefined) return token.text
              return (
                <SentenceWord
                  key={`${token.text}-${tokenIndex}`}
                  $matched={
                    hasFinalResult && matchedWordIndexSet.has(token.wordIndex)
                  }
                  $dimmed={
                    hasFinalResult && !matchedWordIndexSet.has(token.wordIndex)
                  }
                >
                  {token.text}
                </SentenceWord>
              )
            })}
          </OriginalSentence>
        </SentenceReplayButton>
        {speakData[quizIndex]?.SoundPath ? (
          <SpeakWaveformComparison
            originalAudioUrl={speakData[quizIndex].SoundPath}
            userAudioUrl={userRecordingUrl}
            isOriginalPlaying={isPlaying}
            isUserPlaying={isUserAudioPlaying}
            disabled={isRecordingMode || isAnalyzing || isSaving}
            onPlayOriginal={handleOriginalAudioClick}
            onPlayUser={handleUserAudioClick}
            playbackProgress={
              isRecordingMode
                ? recordingProgress
                : playbackTrack === 'original'
                  ? originalPlaybackProgress
                  : playbackTrack === 'user'
                    ? userPlaybackProgress
                    : 0
            }
            playbackColor={playbackTrack === 'user' ? 'red' : 'green'}
            onReadyChange={setIsWaveformReady}
          />
        ) : null}
        {microphoneError ? (
          <MicrophonePreparing role='alert' $error>
            <MicrophonePreparingDot $error aria-hidden />
            {t(`speak.microphoneError.${microphoneError}`)}
          </MicrophonePreparing>
        ) : null}
        <BottomDock>
          <ModeControl>
            <ModeButton
              type='button'
              aria-haspopup='dialog'
              aria-expanded={isModeSettingsOpen}
              disabled={isRecordingMode || isAnalyzing || isSaving}
              onClick={() => setIsModeSettingsOpen(true)}
            >
              <span>{modeName}</span>
              <IconChevronDown alt='' />
            </ModeButton>
            {isPreparingAi && (
              <ModeStatus role='status'>
                {t('speak.mode.preparingAi')}
              </ModeStatus>
            )}
          </ModeControl>
          <Actions>
            <div className='record-button-container'>
              <RecordButton
                type='button'
                $recording={isRecordingMode}
                $disabled={recordDisabled}
                disabled={recordDisabled}
                onClick={handleRecordClick}
              >
                <IconMicWhite width={24} height={24} />
              </RecordButton>
              {hasFinalResult ? (
                <NextButton
                  type='button'
                  $disabled={
                    isPlaying ||
                    isUserAudioPlaying ||
                    isRecordingMode ||
                    isSaving
                  }
                  disabled={
                    isPlaying ||
                    isUserAudioPlaying ||
                    isRecordingMode ||
                    isSaving
                  }
                  onClick={() =>
                    onNext({
                      matchedWordCount: matchedWordIndexes.length,
                      totalWordCount,
                      recognizedText,
                      matchedWordIndexes,
                      userRecordingBlob,
                    })
                  }
                >
                  <IconArrowRightWhite width={24} height={24} />
                </NextButton>
              ) : null}
            </div>
          </Actions>
        </BottomDock>
      </MainContainer>
      {isModeSettingsOpen && (
        <SpeakModeSettingsPopup
          basicMode={lowQualityEnabled}
          canUseBasic={canOfferLowQuality}
          onModeChange={setLowQualityEnabled}
          onClose={() => setIsModeSettingsOpen(false)}
        />
      )}
    </PopupLayout>
  )
}

const MainContainer = styled.div<{
  isCorrect: boolean
  isIncorrect: boolean
}>`
  flex: 1;
  width: calc(100% - 40px);
  min-height: 0;
  height: calc(100% - 40px);
  padding: 20px;
  padding-bottom: 108px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background-color: ${({ isCorrect, isIncorrect }) =>
    isCorrect ? '#d3ffbc' : isIncorrect ? '#FDEDEF' : '#fff'};
  gap: 12px;
  position: relative;
  z-index: 1;

  > * {
    position: relative;
    z-index: 1;
  }

  &::before {
    content: '';
    position: absolute;
    top: -20px;
    left: -20px;
    width: calc(100% + 40px);
    height: calc(100% + 40px);
    background-color: ${({ isCorrect, isIncorrect }) =>
      isCorrect ? '#d3ffbc' : isIncorrect ? '#FDEDEF' : '#fff'};
    border-radius: 30px;
    pointer-events: none;
    z-index: 0;
  }
`

const SentenceWord = styled.span<{ $matched: boolean; $dimmed: boolean }>`
  display: inline-block;
  padding: 0 3px;
  border-radius: 8px;
  color: ${(p) => (p.$matched ? '#199261' : 'inherit')};
  background: ${(p) =>
    p.$matched ? 'rgba(211, 255, 188, 0.9)' : 'transparent'};
  opacity: ${(p) => (p.$dimmed ? 0.35 : 1)};
  transition:
    background 0.15s ease,
    color 0.15s ease,
    opacity 0.15s ease;
`

const OriginalSentence = styled(TextBox)`
  width: 100%;
  text-align: left;
`

const SentenceReplayButton = styled.button`
  width: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
`

const recordingDotBlink = keyframes`
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.35;
    transform: scale(0.72);
  }
`

const BottomDock = styled.div`
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
`

const ModeControl = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  column-gap: 8px;
  color: #354257;
  font-family: 'Rg-R', 'Chiron GoRound TC', sans-serif;
`

const ModeButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  max-width: 100%;
  min-height: 36px;
  padding: 4px;
  border: 0;
  background: transparent;
  color: inherit;
  font-family: 'Rg-B', 'Chiron GoRound TC', sans-serif;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;

  > img {
    flex-shrink: 0;
  }

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`

const ModeStatus = styled.span`
  font-size: 0.75rem;
`

const Actions = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;

  .record-button-container {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
`

const MicrophonePreparing = styled.div<{ $error: boolean }>`
  position: absolute;
  top: 16px;
  left: 16px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: ${(p) => (p.$error ? '#d82f52' : '#596579')};
  font-family: 'Rg-R', 'Chiron GoRound TC', sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
`

const MicrophonePreparingDot = styled.span<{ $error?: boolean }>`
  width: 9px;
  height: 9px;
  flex: 0 0 9px;
  border-radius: 50%;
  background: ${(p) => (p.$error ? '#d82f52' : '#12966b')};
  animation: ${(p) => (p.$error ? 'none' : recordingDotBlink)} 0.9s ease-in-out
    infinite;
`

const spinnerRotation = keyframes`
  to {
    transform: rotate(360deg);
  }
`

const AnalyzingOverlay = styled.div`
  position: absolute;
  inset: -20px;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 30px;
  background: rgba(255, 255, 255, 0.62);
  pointer-events: all;
`

const AnalyzingSpinner = styled.span`
  width: 46px;
  height: 46px;
  border: 5px solid rgba(53, 66, 87, 0.18);
  border-top-color: #159367;
  border-radius: 50%;
  animation: ${spinnerRotation} 0.8s linear infinite;
`

const recordingBorderWave = keyframes`
  0% {
    box-shadow:
      0 0 0 0 rgba(239, 61, 100, 0.38),
      0 0 0 0 rgba(239, 61, 100, 0.22);
  }
  70% {
    box-shadow:
      0 0 0 8px rgba(239, 61, 100, 0),
      0 0 0 18px rgba(239, 61, 100, 0);
  }
  100% {
    box-shadow:
      0 0 0 0 rgba(239, 61, 100, 0),
      0 0 0 0 rgba(239, 61, 100, 0);
  }
`

const StatusDot = styled.span<{ $status: 'recording' | 'learned' }>`
  position: absolute;
  top: 16px;
  left: 16px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: ${(p) => (p.$status === 'learned' ? '#12966b' : '#ef3d64')};
  ${(p) =>
    p.$status === 'recording'
      ? css`
          animation: ${recordingDotBlink} 0.9s ease-in-out infinite;
        `
      : ''}
`

const NextButton = styled.button<{ $disabled: boolean }>`
  position: relative;
  cursor: ${(p) => (p.$disabled ? 'not-allowed' : 'pointer')};
  opacity: ${(p) => (p.$disabled ? 0.45 : 1)};
  width: 50px;
  height: 50px;
  border-radius: 15px;
  border: 2px solid rgb(0, 0, 0, 0.2);
  padding: 0;
  background: #354257;

  &:active {
    transform: translateY(2px);
    border-bottom: none;
  }
`

const RecordButton = styled.button<{ $recording: boolean; $disabled: boolean }>`
  position: relative;
  cursor: ${(p) => (p.$disabled ? 'not-allowed' : 'pointer')};
  opacity: ${(p) => (p.$disabled ? 0.45 : 1)};
  width: 50px;
  height: 50px;
  border-radius: 15px;
  border: 2px solid ${(p) => (p.$recording ? '#ef3d64' : 'transparent')};
  padding: 0;
  background: #e82031;
  border-bottom: ${(p) =>
    p.$recording ? 'none' : '3px solid rgb(0, 0, 0, 0.2)'};
  display: flex;
  align-items: center;
  justify-content: center;
  transform: ${(p) => (p.$recording ? 'translateY(2px)' : 'translateY(0)')};
  overflow: ${(p) => (p.$recording ? 'visible' : 'hidden')};
  ${(p) =>
    p.$recording
      ? css`
          animation: ${recordingBorderWave} 1.35s ease-out infinite;

          &::after {
            content: '';
            position: absolute;
            inset: -2px;
            border: 2px solid rgba(239, 61, 100, 0.28);
            border-radius: inherit;
            pointer-events: none;
            animation: ${recordingBorderWave} 1.35s ease-out infinite;
          }
        `
      : ''}

  img {
    width: 24px;
    height: 24px;
    object-fit: contain;
  }

  &:active {
    transform: translateY(2px);
    border-bottom: none;
  }
`
