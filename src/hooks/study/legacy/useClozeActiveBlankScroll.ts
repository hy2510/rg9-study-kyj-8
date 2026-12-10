import { type RefObject, useCallback, useEffect } from 'react'

type UseClozeActiveBlankScrollParams = {
  enabled: boolean
  panelRef: RefObject<HTMLElement | null>
  activeBlankRef: RefObject<HTMLElement | null>
  scrollKey: string
}

export function useClozeActiveBlankScroll({
  enabled,
  panelRef,
  activeBlankRef,
  scrollKey,
}: UseClozeActiveBlankScrollParams) {
  const scrollToActiveBlank = useCallback(
    (behavior: ScrollBehavior) => {
      const panel = panelRef.current
      const activeBlank = activeBlankRef.current
      if (!panel || !activeBlank) return
      if (panel.scrollHeight <= panel.clientHeight) return

      const panelRect = panel.getBoundingClientRect()
      const blankRect = activeBlank.getBoundingClientRect()
      if (
        blankRect.top >= panelRect.top &&
        blankRect.bottom <= panelRect.bottom
      )
        return

      const offset =
        blankRect.top -
        panelRect.top -
        (panel.clientHeight - blankRect.height) / 2
      const maxTop = panel.scrollHeight - panel.clientHeight
      const top = Math.max(0, Math.min(panel.scrollTop + offset, maxTop))
      panel.scrollTo({ top, behavior })
    },
    [panelRef, activeBlankRef],
  )

  useEffect(() => {
    if (!enabled) return
    const frame = requestAnimationFrame(() => scrollToActiveBlank('smooth'))
    return () => cancelAnimationFrame(frame)
  }, [enabled, scrollKey, scrollToActiveBlank])

  useEffect(() => {
    const panel = panelRef.current
    if (!enabled || !panel || typeof ResizeObserver === 'undefined') return
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => scrollToActiveBlank('auto'))
    })
    observer.observe(panel)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [enabled, panelRef, scrollToActiveBlank])
}
