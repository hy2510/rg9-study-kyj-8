import styled from 'styled-components'

type LowQualitySpeechCheckboxProps = {
  checked: boolean
  disabled: boolean
  label: string
  onChange: (checked: boolean) => void
}

export default function LowQualitySpeechCheckbox({
  checked,
  disabled,
  label,
  onChange,
}: LowQualitySpeechCheckboxProps) {
  return (
    <Label $disabled={disabled}>
      <input
        type='checkbox'
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </Label>
  )
}

const Label = styled.label<{ $disabled: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #354257;
  font-family: 'Rg-R', 'Chiron GoRound TC', sans-serif;
  font-size: 0.95rem;
  font-weight: 700;
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  opacity: ${({ $disabled }) => ($disabled ? 0.45 : 1)};
`