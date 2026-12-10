import { useLayoutEffect, useRef } from 'react'

import { useTranslation } from 'react-i18next'
import styled from 'styled-components'

import CompletePopupButton from '@components/molecules/common/CompletePopupButton'

type VocabularyPracticeChoicePopupProps = {
  onPracticeAgain: () => void
  onStartTest: () => void
}

export default function VocabularyPracticeChoicePopup({
  onPracticeAgain,
  onStartTest,
}: VocabularyPracticeChoicePopupProps) {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <ChoiceDialog
      ref={dialogRef}
      aria-labelledby='vocabulary-practice-choice-title'
      onCancel={(event) => event.preventDefault()}
    >
      <DialogContent>
        <Title id='vocabulary-practice-choice-title'>
          {t('study.vocabularyPractice.practiceAgainPrompt')}
        </Title>
        <CompletePopupButton onClick={onStartTest}>
          {t('study.vocabularyPractice.startTest')}
        </CompletePopupButton>
        <PracticeAgainButton variant='secondary' onClick={onPracticeAgain}>
          {t('study.vocabularyPractice.practiceAgain')}
        </PracticeAgainButton>
      </DialogContent>
    </ChoiceDialog>
  )
}

const ChoiceDialog = styled.dialog`
  width: min(400px, calc(100% - 32px));
  max-height: calc(100dvh - 32px);
  box-sizing: border-box;
  padding: 0;
  border: 1.5px solid #e9edf3;
  border-radius: 24px;
  background: #fff;
  color: #3c4b62;
  box-shadow: 0 12px 32px rgba(60, 75, 98, 0.18);

  &::backdrop {
    background-color: rgba(26, 31, 40, 0.45);
  }
`

const DialogContent = styled.div`
  display: grid;
  gap: 12px;
  padding: 24px 20px;
  text-align: center;
`

const Title = styled.h2`
  margin: 0 0 4px;
  font-family: 'Rg-B', 'Chiron GoRound TC', sans-serif;
  font-size: 1.25rem;
  line-height: 1.4;
  word-break: keep-all;
`

const PracticeAgainButton = styled(CompletePopupButton)`
  color: #3c4b62;
`
