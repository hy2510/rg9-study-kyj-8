import { styled } from 'styled-components'

export const PenaltyWordBox = styled.span`
  position: relative;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  cursor: text;
`

export const PenaltyHiddenInput = styled.input`
  position: absolute;
  opacity: 0;
  width: 100%;
  height: 100%;
  top: 0;
  left: 0;
  border: none;
  outline: none;
  cursor: text;
  font-size: inherit;
`

export const PenaltySpellingSlots = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 6px;
  border-radius: 8px;
  transition: all 0.2s ease;
`

export const PenaltyCharSlot = styled.span<{
  $isFixed?: boolean
  $isPlaceholder?: boolean
  $isIncorrect?: boolean
}>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  font-family: 'Rg-B', sans-serif;
  font-size: 1em;
  font-weight: 700;
  color: ${(p) =>
    p.$isPlaceholder ? '#a2b1c4' : p.$isIncorrect ? '#ef3d2e' : '#199261'};
  border-bottom: ${(p) =>
    p.$isFixed
      ? 'none'
      : `1px solid ${
          p.$isPlaceholder
            ? '#a2b1c425'
            : p.$isIncorrect
              ? '#ef3d2e'
              : '#199261'
        }`};
`

export const PenaltySolvedWord = styled.span`
  display: inline;
  font-family: 'Rg-B', sans-serif;
`
