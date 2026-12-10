import { useSyncExternalStore } from 'react'

import {
  canOfferLowQualityMode,
  getLowQualityMode,
  setLowQualityMode,
  subscribeLowQualityMode,
} from '@services/lowQualitySpeechMode'

export function useLowQualitySpeechMode() {
  const enabled = useSyncExternalStore(
    subscribeLowQualityMode,
    getLowQualityMode,
    getLowQualityMode,
  )

  return {
    enabled,
    canOffer: canOfferLowQualityMode(),
    setEnabled: setLowQualityMode,
  }
}
