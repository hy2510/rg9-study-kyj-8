import { useEffect, useState } from 'react'

import { useTranslation } from 'react-i18next'
import styled from 'styled-components'

import IntroCoverBook from '@components/molecules/common/intro/IntroCoverBook'
import {
  IntroBackdrop,
  IntroColumn,
  IntroStartButton,
  IntroTitle,
} from '@components/molecules/common/intro/IntroLayout'
import { useLowQualitySpeechMode } from '@hooks/speak/useLowQualitySpeechMode'

type SpeakIntroPanelProps = {
  coverSrc: string
  onStart: () => void
  onClose: () => void
}

export default function SpeakIntroPanel({
  coverSrc,
  onStart,
  onClose,
}: SpeakIntroPanelProps) {
  const { t } = useTranslation()
  const [microphoneStatus, setMicrophoneStatus] = useState<
    'checking' | 'connected' | 'disconnected'
  >('checking')
  const { enabled: basicMode } = useLowQualitySpeechMode()

  useEffect(() => {
    let cancelled = false

    const detectRecordingSupport = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setMicrophoneStatus(basicMode ? 'connected' : 'disconnected')
        }
        return
      }

      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        if (cancelled) return
        const hasAudioInput = devices.some(
          (device) => device.kind === 'audioinput',
        )
        setMicrophoneStatus(hasAudioInput ? 'connected' : 'disconnected')
      } catch {
        if (!cancelled) setMicrophoneStatus('disconnected')
      }
    }

    const handleDeviceChange = () => {
      void detectRecordingSupport()
    }

    void detectRecordingSupport()
    navigator.mediaDevices?.addEventListener('devicechange', handleDeviceChange)

    return () => {
      cancelled = true
      navigator.mediaDevices?.removeEventListener(
        'devicechange',
        handleDeviceChange,
      )
    }
  }, [basicMode])

  const microphoneMessage =
    microphoneStatus === 'checking'
      ? t('intro.checkingMic')
      : microphoneStatus === 'connected'
        ? t('intro.micConnected')
        : t('intro.checkMic')

  return (
    <IntroBackdrop
      role='dialog'
      aria-modal='true'
      aria-labelledby='intro-title'
    >
      <SpeakIntroColumn>
        <IntroCoverBook coverSrc={coverSrc} />
        <div>
          <IntroTitle id='intro-title'>{t('intro.readyToSpeak')}</IntroTitle>
          <MicHint $connected={microphoneStatus === 'connected'}>
            <MicStatusDot aria-hidden />
            {microphoneMessage}
          </MicHint>
        </div>
        <IntroStartButton type='button' onClick={onStart}>
          {t('intro.start')}
        </IntroStartButton>
        <CloseLink type='button' onClick={onClose}>
          {t('speak.mode.notNow')}
        </CloseLink>
      </SpeakIntroColumn>
    </IntroBackdrop>
  )
}

const MicHint = styled.p<{ $connected: boolean }>`
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font-family: 'Rg-B', sans-serif;
  font-size: 0.9em;
  color: ${({ $connected }) =>
    $connected ? '#9ff0c8' : 'rgba(255, 255, 255, 0.8)'};
`

const MicStatusDot = styled.span`
  width: 7px;
  height: 7px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: currentColor;
`

const SpeakIntroColumn = styled(IntroColumn)`
  gap: 14px;
`

const CloseLink = styled.button`
  border: none;
  background: none;
  cursor: pointer;
  font-family: 'Rg-B', sans-serif;
  font-size: 1.1em;
  color: rgba(255, 255, 255, 0.7);
  padding: 4px 8px;

  &:hover {
    color: #fff;
  }
`
