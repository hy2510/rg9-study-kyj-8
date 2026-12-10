import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { media } from '@styles/tokens/breakpoints'
import { useTranslation } from 'react-i18next'
import styled from 'styled-components'

import TextBox from '@components/atoms/common/TextBox'
import { MeaningPanel } from '@components/atoms/study/activities/vocabulary-test-03/MeaningPanel'
import QuizComment from '@components/atoms/study/comments/QuizComment'
import QuizCorrectConfettiLayer from '@components/atoms/study/feedback/QuizCorrectConfettiLayer'
import { QuizBody } from '@components/atoms/study/layout/QuizBody'
import ConsumableSpellingKeyboard from '@components/organisms/study/common/ConsumableSpellingKeyboard'
import MobileVocabularyInput from '@components/organisms/study/common/MobileVocabularyInput'
import SpellingInputDisplay from '@components/organisms/study/common/SpellingInputDisplay'
import { ACTIVITY_INSTRUCTIONS } from '@constants/study/activityInstructions'
import { useWordPracticeScoreOptional } from '@contexts/WordPracticeScoreContext'
import { useSpellingPhysicalKeyboard } from '@hooks/study/remix/useSpellingPhysicalKeyboard'
import { useIncorrectSoundPlayer } from '@hooks/study/useIncorrectSoundPlayer'
import { useQuizContainerShake } from '@hooks/study/useQuizContainerShake'
import { useQuizCorrectCelebration } from '@hooks/study/useQuizCorrectCelebration'
import { useMobileViewport } from '@hooks/useMobileViewport'
import type { WordMeaningPracticeItem } from '@interfaces/study/word-practice/wordMeaningPractice'
import { getLettersOnly, isSpellingCorrect } from '@utils/spellingUtils'

const AUTO_ADVANCE_MS = 1500

type PracticeB4Props = {
  items: WordMeaningPracticeItem[]
  initialIndex?: number
  onComplete?: () => void
  onProgressChange?: (current: number, total: number) => void
}

export default function PracticeB4({
  items,
  initialIndex = 0,
  onComplete,
  onProgressChange,
}: PracticeB4Props) {
  const { t } = useTranslation()
  const wordPracticeScore = useWordPracticeScoreOptional()
  const [currentIndex, setCurrentIndex] = useState(initialIndex)
  const [inputLetters, setInputLetters] = useState('')
  const [isAnswered, setIsAnswered] = useState(false)
  const [isCorrect, setIsCorrect] = useState(false)
  const [showIncorrect, setShowIncorrect] = useState(false)
  const [isNativeKeyboard, setIsNativeKeyboard] = useState(false)
  const mobileInputRef = useRef<HTMLInputElement>(null)
  const isWorkingRef = useRef(false)
  const wordAudioRef = useRef<HTMLAudioElement | null>(null)
  const { confettiBurstKey, trigger, clearConfetti } =
    useQuizCorrectCelebration()
  const { triggerShake } = useQuizContainerShake()
  const { play: playIncorrectSound } = useIncorrectSoundPlayer()
  const isMobileViewport = useMobileViewport()

  const currentItem = items[currentIndex]
  const correctWord = currentItem?.word ?? ''
  const lettersOnlyLength = getLettersOnly(correctWord).length
  const isAllFilled = inputLetters.length === lettersOnlyLength

  const stopWordAudio = useCallback(() => {
    const audio = wordAudioRef.current
    if (audio) {
      audio.pause()
      audio.currentTime = 0
      wordAudioRef.current = null
    }
  }, [])

  const advanceToNext = useCallback(() => {
    if (currentIndex >= items.length - 1) {
      onComplete?.()
      return
    }
    setCurrentIndex((prev) => prev + 1)
  }, [currentIndex, items.length, onComplete])

  const playWordSoundAndAdvance = useCallback(() => {
    if (!currentItem?.sound) {
      advanceToNext()
      return
    }

    stopWordAudio()
    const audio = new Audio(currentItem.sound)
    wordAudioRef.current = audio

    let hasFinished = false
    const finish = () => {
      if (hasFinished) return
      hasFinished = true
      if (wordAudioRef.current === audio) {
        wordAudioRef.current = null
      }
      advanceToNext()
    }

    audio.addEventListener('ended', finish, { once: true })
    audio.addEventListener('error', finish, { once: true })
    audio.play().catch(finish)
  }, [advanceToNext, currentItem, stopWordAudio])

  const submitAnswer = useCallback(() => {
    if (!currentItem || isAnswered || isWorkingRef.current) return
    if (inputLetters.length < lettersOnlyLength) return

    isWorkingRef.current = true
    setIsAnswered(true)

    const spellingCorrect = isSpellingCorrect(inputLetters, correctWord)
    wordPracticeScore?.recordStepResult(
      currentItem.word,
      'practiceB4',
      spellingCorrect ? 'correct' : 'incorrect',
    )

    if (spellingCorrect) {
      setIsCorrect(true)
      trigger()
      return
    }

    setShowIncorrect(true)
    playIncorrectSound()
    triggerShake()
  }, [
    correctWord,
    currentItem,
    inputLetters,
    isAnswered,
    lettersOnlyLength,
    playIncorrectSound,
    trigger,
    triggerShake,
    wordPracticeScore,
  ])

  const handleKeyPress = useCallback(
    (key: string) => {
      if (!currentItem || isAnswered || isWorkingRef.current) return

      if (key === 'backspace') {
        setShowIncorrect(false)
        setInputLetters((prev) => prev.slice(0, -1))
        return
      }

      if (key === 'enter') {
        submitAnswer()
        return
      }

      if (/^[a-z]$/.test(key)) {
        setShowIncorrect(false)
        setInputLetters((prev) => (prev + key).slice(0, lettersOnlyLength))
      }
    },
    [currentItem, isAnswered, lettersOnlyLength, submitAnswer],
  )

  const removeInputLetter = useCallback(
    (letterIndex: number) => {
      if (!currentItem || isAnswered || isWorkingRef.current) return
      setShowIncorrect(false)
      setInputLetters(
        (prev) => prev.slice(0, letterIndex) + prev.slice(letterIndex + 1),
      )
    },
    [currentItem, isAnswered],
  )

  const handleNativeValueChange = useCallback(
    (value: string) => {
      if (!currentItem || isAnswered || isWorkingRef.current) return
      setShowIncorrect(false)
      setInputLetters(
        getLettersOnly(value).toLowerCase().slice(0, lettersOnlyLength),
      )
    },
    [currentItem, isAnswered, lettersOnlyLength],
  )

  useSpellingPhysicalKeyboard({
    enabled: !isAnswered && !(isMobileViewport && isNativeKeyboard),
    captureTab: false,
    onKeyPress: handleKeyPress,
    nonEnglishAlertMessage: t('study.spellingEnglishOnly'),
  })

  useEffect(() => {
    onProgressChange?.(currentIndex + 1, items.length)
  }, [currentIndex, items.length, onProgressChange])

  useEffect(() => {
    if (!isMobileViewport) setIsNativeKeyboard(false)
  }, [isMobileViewport])

  const onMobileInputModeChange = useCallback((mode: string) => {
    flushSync(() => setIsNativeKeyboard(mode === 'full'))
    if (mode === 'full') mobileInputRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    setInputLetters('')
    setIsAnswered(false)
    setIsCorrect(false)
    setShowIncorrect(false)
    isWorkingRef.current = false
    clearConfetti()
    stopWordAudio()
  }, [clearConfetti, currentIndex, stopWordAudio])

  useEffect(() => {
    if (!isAnswered) return undefined

    const timer = window.setTimeout(() => {
      playWordSoundAndAdvance()
    }, AUTO_ADVANCE_MS)

    return () => window.clearTimeout(timer)
  }, [isAnswered, playWordSoundAndAdvance])

  useEffect(() => {
    return () => {
      stopWordAudio()
    }
  }, [stopWordAudio])

  if (!currentItem) return null

  return (
    <TypingLayer
      burstKey={confettiBurstKey}
      onBurstEnd={clearConfetti}
    >
      <TypingBody
        data-b4-typing={isMobileViewport || undefined}
        $maxHeightPx={isMobileViewport ? null : undefined}
        $fillToMaxHeightOnTablet={!isMobileViewport}
      >
        <QuizComment>{t(ACTIVITY_INSTRUCTIONS.PRACTICE_B4)}</QuizComment>

        <SpellingInputDisplay
          correctWord={correctWord}
          inputLetters={inputLetters}
          isCorrect={isCorrect}
          isIncorrect={showIncorrect}
          fillHeightOnTablet={isMobileViewport}
          highlightNextSlot={!isAnswered}
          plainDisplay
          onInputLetterClick={isAnswered ? undefined : removeInputLetter}
          onKeyPress={handleKeyPress}
          nativeInput={
            isMobileViewport && isNativeKeyboard ? (
              <MobileVocabularyInput
                inputRef={mobileInputRef}
                word={correctWord}
                value={inputLetters}
                onValueChange={handleNativeValueChange}
                onEnter={() => handleKeyPress('enter')}
              />
            ) : undefined
          }
          renderDisplay={(display) => (
            <MeaningPanel>
              <TextBox fontSize={1.6} fontWeight={700} color='primary'>
                {currentItem.meaning}
              </TextBox>
              {display}
            </MeaningPanel>
          )}
          keyboardReplacement={
            <InlineKeyboardArea>
              <ConsumableSpellingKeyboard
                correctWord={correctWord}
                inputLetters={inputLetters}
                systemKeyboardForFullMode={isMobileViewport}
                hideScrambleDelete={isMobileViewport}
                isNativeMode={false}
                onInputModeChange={
                  isMobileViewport ? onMobileInputModeChange : undefined
                }
                disabled={isAnswered}
                allowFullKeyboardToggle
                isEnterEnabled={isAllFilled && !isAnswered}
                onNativeModeChange={setIsNativeKeyboard}
                onNativeValueChange={handleNativeValueChange}
                onRemoveInputLetter={removeInputLetter}
                onKeyPress={handleKeyPress}
              />
            </InlineKeyboardArea>
          }
        />
      </TypingBody>
    </TypingLayer>
  )
}

const TypingLayer = styled(QuizCorrectConfettiLayer)`
  ${media.mobile} {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
  }
`

const TypingBody = styled(QuizBody)`
  ${media.mobile} {
    flex: 1 0 auto;
  }
`

const InlineKeyboardArea = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;

  ${media.tablet} {
    margin-top: auto;
  }

  ${media.touchTablet} {
    margin-top: auto;
  }
`
