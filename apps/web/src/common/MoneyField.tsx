import { useContext } from 'react'
import { FieldError, Group, Input, Label, NumberField, NumberFieldStateContext } from 'react-aria-components'
import { formatKoreanWon } from './format'
import styles from './Field.module.css'
import money from './MoneyField.module.css'

type Props = { label: string; value: number | null; onChange: (value: number | null) => void; isRequired?: boolean; minValue?: number; visuallyHiddenLabel?: boolean; koreanAmount?: boolean }

const MAX_WON = 9_999_999_999_999
const WON: Intl.NumberFormatOptions = { maximumFractionDigits: 0, useGrouping: true }

function KoreanAmount() {
  const state = useContext(NumberFieldStateContext)
  if (!state || state.displayValidation.isInvalid || !Number.isFinite(state.numberValue) || state.numberValue < 10_000) return null
  return <span className={money.koreanAmount} aria-hidden="true">{formatKoreanWon(state.numberValue)}</span>
}

/** 원 단위 정수. 비우면 RAC가 NaN을 주므로 null로 바꿔 넘긴다. 휴대폰에서는 숫자 키패드가 뜬다. */
export default function MoneyField({ label, value, onChange, isRequired, minValue = 1, visuallyHiddenLabel = false, koreanAmount = true }: Props) {
  // RAC minValue는 블러 때 값을 조용히 올려 0원이 1원으로 저장되므로, 값은 두고 검증 오류로만 알린다.
  const validate = (v: number) => {
    if (Number.isNaN(v)) return true
    if (v < minValue) return `${minValue}원 이상 입력하세요`
    if (v > MAX_WON) return '금액이 너무 커요'
    return true
  }
  return (
    <NumberField value={value ?? Number.NaN} onChange={(v) => onChange(Number.isNaN(v) ? null : v)}
      isRequired={isRequired} validate={validate} formatOptions={WON} validationBehavior="native"
      isWheelDisabled className={styles.field}>
      <Label className={`${styles.label}${visuallyHiddenLabel ? ` ${styles.srOnly}` : ''}`}>{label}</Label>
      <Group className={money.money}>
        {/* RAC가 iPhone에서 전체 키보드를 선택하므로 숫자패드로 덮어쓴다. */}
        <Input inputMode="numeric" className={`${styles.input} ${money.input}`} />
        <span className={money.unit} aria-hidden="true">원</span>
      </Group>
      {koreanAmount && <KoreanAmount />}
      <FieldError className={styles.error} />
    </NumberField>
  )
}
