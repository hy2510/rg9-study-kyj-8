import { forwardRef, useEffect, useState } from 'react'

import { media } from '@styles/tokens/breakpoints'
import styled, { css } from 'styled-components'

export const QUIZ_BODY_MAX_HEIGHT_OFFSET_PX = 96
export const QUIZ_BODY_MAX_HEIGHT_OFFSET_MOBILE_PX = 96

function getViewportHeight(fallback = 800): number {
  if (typeof window === 'undefined') return fallback
  return window.visualViewport?.height ?? window.innerHeight
}

export function calcQuizBodyMaxHeightPx(
  viewportHeight: number,
  offsetPx = QUIZ_BODY_MAX_HEIGHT_OFFSET_PX,
): number {
  return Math.max(0, viewportHeight - offsetPx)
}

function useQuizBodyMaxHeightPx() {
  const [viewportHeight, setViewportHeight] = useState(getViewportHeight)

  useEffect(() => {
    const update = () => {
      setViewportHeight(getViewportHeight())
    }

    window.addEventListener('resize', update)
    window.visualViewport?.addEventListener('resize', update)

    return () => {
      window.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('resize', update)
    }
  }, [])

  return calcQuizBodyMaxHeightPx(viewportHeight)
}

type QuizBodyProps = React.ComponentPropsWithoutRef<'div'> & {
  $maxHeightPx?: number | null
  $flexWrap?: boolean
  $fillToMaxHeight?: boolean
  $fillToMaxHeightOnTablet?: boolean
}

const StyledQuizBody = styled.div<{
  $maxHeightPx?: number | null
  $flexWrap?: boolean
  $fillToMaxHeight?: boolean
  $fillToMaxHeightOnTablet?: boolean
}>`
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  padding: 50px;
  padding-top: 25px;
  box-sizing: border-box;

  ${media.tablet} {
    padding: 28px 24px;
  }

  ${media.mobile} {
    padding: 16px 12px;
    gap: 12px;
  }

  ${({ $flexWrap }) =>
    $flexWrap &&
    css`
      flex-wrap: wrap;
    `}

  ${({ $maxHeightPx, $fillToMaxHeight, $fillToMaxHeightOnTablet }) =>
    $maxHeightPx != null &&
    css`
      max-height: ${$maxHeightPx}px;
      overflow-y: auto;
      overscroll-behavior-y: contain;
      -webkit-overflow-scrolling: touch;

      ${$fillToMaxHeight &&
      css`
        height: ${$maxHeightPx}px;
        overflow-y: auto;
      `}

      ${$fillToMaxHeightOnTablet &&
      css`
        ${media.tablet} {
          height: ${$maxHeightPx}px;
          overflow-y: auto;
        }

        ${media.touchTablet} {
          height: ${$maxHeightPx}px;
          overflow-y: auto;
        }
      `}
    `}
`

export const QuizBody = forwardRef<HTMLDivElement, QuizBodyProps>(
  function QuizBody(
    {
      $maxHeightPx,
      $flexWrap,
      $fillToMaxHeight,
      $fillToMaxHeightOnTablet,
      ...rest
    },
    ref,
  ) {
    const viewportMaxHeightPx = useQuizBodyMaxHeightPx()
    const cap =
      $maxHeightPx === null
        ? null
        : $maxHeightPx !== undefined
          ? $maxHeightPx
          : viewportMaxHeightPx

    return (
      <StyledQuizBody
        ref={ref}
        $flexWrap={$flexWrap}
        $maxHeightPx={cap}
        $fillToMaxHeight={$fillToMaxHeight}
        $fillToMaxHeightOnTablet={$fillToMaxHeightOnTablet}
        {...rest}
      />
    )
  },
)
