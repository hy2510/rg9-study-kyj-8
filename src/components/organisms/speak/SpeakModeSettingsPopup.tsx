import { useLayoutEffect, useRef } from 'react'

import { media } from '@styles/tokens/breakpoints'
import { useTranslation } from 'react-i18next'
import styled from 'styled-components'

import { isBasicSpeechModeRecommended } from '@services/lowQualitySpeechMode'

type SpeakModeSettingsPopupProps = {
  basicMode: boolean
  canUseBasic: boolean
  onModeChange: (enabled: boolean) => void
  onClose: () => void
}

export default function SpeakModeSettingsPopup({
  basicMode,
  canUseBasic,
  onModeChange,
  onClose,
}: SpeakModeSettingsPopupProps) {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const recommendedMode = isBasicSpeechModeRecommended() ? 'basic' : 'ai'
  const showAnalysisTimeTip = recommendedMode === 'basic' && !basicMode

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <ModeDialog
      ref={dialogRef}
      aria-labelledby='speak-mode-title'
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <ModeSettings>
        <ModeHeading id='speak-mode-title'>{t('speak.mode.title')}</ModeHeading>
        <ModeOptions role='radiogroup' aria-labelledby='speak-mode-title'>
          {(['basic', 'ai'] as const).map((mode) => {
            const selected = basicMode === (mode === 'basic')
            const unavailable = mode === 'basic' && !canUseBasic
            return (
              <ModeCard key={mode} $selected={selected} $disabled={unavailable}>
                {mode === recommendedMode && (
                  <Recommendation>{t('speak.mode.recommended')}</Recommendation>
                )}
                <ModeRadio
                  type='radio'
                  name='speak-mode'
                  value={mode}
                  checked={selected}
                  aria-describedby={
                    mode === 'ai' && showAnalysisTimeTip
                      ? 'speak-analysis-time'
                      : undefined
                  }
                  disabled={unavailable}
                  onChange={() => onModeChange(mode === 'basic')}
                />
                <ModeDetails>
                  <ModeLabel>{t(`speak.mode.${mode}`)}</ModeLabel>
                  <ModeDescription>
                    {t(
                      unavailable
                        ? 'speak.mode.basicUnavailable'
                        : `speak.mode.${mode}Description`,
                    )}
                  </ModeDescription>
                </ModeDetails>
              </ModeCard>
            )
          })}
        </ModeOptions>
        {showAnalysisTimeTip ? (
          <AnalysisTimeTip id='speak-analysis-time'>
            <TipIcon aria-hidden='true'>i</TipIcon>
            {t('speak.mode.analysisTime')}
          </AnalysisTimeTip>
        ) : null}
        <DoneButton type='button' onClick={onClose}>
          {t('speak.mode.done')}
        </DoneButton>
      </ModeSettings>
    </ModeDialog>
  )
}

const ModeDialog = styled.dialog`
  position: fixed;
  inset: 0;
  width: min(400px, calc(100% - 32px));
  max-height: calc(100dvh - 32px);
  box-sizing: border-box;
  margin: auto;
  padding: 0;
  overflow: auto;
  border: 1.5px solid #e9edf3;
  border-radius: 24px;
  background: #fff;
  color: #3c4b62;
  box-shadow: 0 12px 32px rgba(60, 75, 98, 0.18);
  font-family: 'Rg-R', 'Chiron GoRound TC', sans-serif;

  ${media.mobile} {
    border-radius: 20px;
  }

  &::backdrop {
    background-color: rgba(26, 31, 40, 0.45);
  }
`

const ModeSettings = styled.div`
  display: grid;
  gap: 16px;
  padding: 28px 24px 24px;

  ${media.mobile} {
    padding: 24px 20px 20px;
  }
`

const ModeHeading = styled.h2`
  margin: 0;
  font-family: 'Rg-B', 'Chiron GoRound TC', sans-serif;
  font-size: 1.25rem;
  line-height: 1.3;
  text-align: center;
`

const ModeDescription = styled.span`
  color: #59697f;
  font-size: 0.875rem;
  line-height: 1.5;
  word-break: keep-all;
  overflow-wrap: anywhere;
`

const ModeOptions = styled.div`
  display: grid;
  gap: 10px;
`

const ModeCard = styled.label<{ $selected: boolean; $disabled: boolean }>`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 10px;
  align-items: start;
  padding: 12px 14px;
  border: 1.5px solid ${({ $selected }) => ($selected ? '#8b9db5' : '#e9edf3')};
  border-radius: 16px;
  background: ${({ $selected }) => ($selected ? '#edf3fa' : '#fafbfd')};
  opacity: ${({ $disabled }) => ($disabled ? 0.7 : 1)};
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
`

const ModeRadio = styled.input`
  margin: 4px 0 0;
  accent-color: #3c4b62;
`

const ModeDetails = styled.span`
  display: grid;
  gap: 4px;
`

const ModeLabel = styled.span`
  font-family: 'Rg-B', 'Chiron GoRound TC', sans-serif;
  line-height: 1.4;
  word-break: keep-all;
  overflow-wrap: anywhere;
`

const Recommendation = styled.span`
  grid-column: 1 / -1;
  justify-self: start;
  padding: 3px 8px;
  border-radius: 999px;
  background: #e0f5e9;
  color: #146943;
  font-family: 'Rg-B', 'Chiron GoRound TC', sans-serif;
  font-size: 0.8125rem;
  font-weight: 700;
  line-height: 1.35;
  text-align: center;
  word-break: keep-all;
  overflow-wrap: anywhere;
`

const AnalysisTimeTip = styled.p`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: #f1f5fa;
  color: #526278;
  font-size: 0.8125rem;
  line-height: 1.5;
  word-break: keep-all;
  overflow-wrap: anywhere;
`

const TipIcon = styled.span`
  display: grid;
  flex: 0 0 16px;
  height: 16px;
  box-sizing: border-box;
  place-items: center;
  margin-top: 2px;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 0.6875rem;
  font-weight: 700;
  line-height: 1;
`

const DoneButton = styled.button`
  min-height: 44px;
  padding: 8px 16px;
  border: 1.5px solid #3c4b62;
  border-radius: 16px;
  background: #3c4b62;
  color: #fff;
  font-family: 'Rg-B', 'Chiron GoRound TC', sans-serif;
  font-size: 0.9375rem;
  cursor: pointer;
  transition: transform 0.05s ease;

  &:active {
    transform: scale(0.98) translateY(1px);
  }
`
