import { useTranslation } from 'react-i18next'
import styled from 'styled-components'

import {
  IntroBackdrop,
  IntroColumn,
  IntroStartButton,
  IntroTitle,
} from '@components/molecules/common/intro/IntroLayout'

type WordPracticeIntroPanelProps = {
  onStart: () => void
}

export default function WordPracticeIntroPanel({
  onStart,
}: WordPracticeIntroPanelProps) {
  const { t } = useTranslation()

  return (
    <IntroBackdrop
      role='dialog'
      aria-modal='true'
      aria-labelledby='intro-title'
    >
      <WordPracticeIntroColumn>
        <IntroTitle id='intro-title'>{t('intro.wordPracticeTitle')}</IntroTitle>
        <IntroStartButton type='button' onClick={onStart}>
          {t('intro.start')}
        </IntroStartButton>
      </WordPracticeIntroColumn>
    </IntroBackdrop>
  )
}

const WordPracticeIntroColumn = styled(IntroColumn)`
  ${IntroTitle}, ${IntroStartButton} {
    font-family: 'Rg-R', 'Chiron GoRound TC', sans-serif;
  }
`
