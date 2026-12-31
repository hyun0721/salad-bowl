import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Button, DialogTrigger } from 'react-aria-components'
import { formatMonthLabel, shiftMonth } from './format'
import Icon from './Icon'
import { ResponsiveOverlay } from './ResponsiveOverlay'
import { useNarrowWhileOpen } from './useMediaQuery'
import calendar from './DateTimePicker.module.css'
import field from './Select.module.css'
import styles from './YearMonthField.module.css'

/** 값과 범위는 모두 `YYYY-MM`이다. 범위 밖의 값도 그대로 보여 주되 새로 고를 수는 없다. */
type Props = { label: string; value: string; onChange: (month: string) => void; minValue: string; maxValue: string }

/** 폼에서 연·월 하나를 고르는 입력칸. 화면의 조회 월을 앞뒤로 넘기는 것은 MonthPicker다. */
export default function YearMonthField({ label, value, onChange, minValue, maxValue }: Props) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const mobile = useNarrowWhileOpen(open)
  return (
    <div className={`${field.select} ${field.field}`}>
      <span id={`${id}-label`} className={field.label}>{label}</span>
      <DialogTrigger isOpen={open} onOpenChange={setOpen}>
        <Button aria-labelledby={`${id}-label ${id}-value`} className={field.trigger}>
          <span id={`${id}-value`} className={field.value}>{formatMonthLabel(value)}</span>
          <span className={styles.icon}><Icon name="calendar" size={18} /></span>
        </Button>
        <ResponsiveOverlay mobile={mobile} title={label}>
          <MonthGrid value={value} minValue={minValue} maxValue={maxValue} onSelect={(month) => { onChange(month); setOpen(false) }} />
        </ResponsiveOverlay>
      </DialogTrigger>
    </div>
  )
}

function MonthGrid({ value, minValue, maxValue, onSelect }: Omit<Props, 'label' | 'onChange'> & { onSelect: (month: string) => void }) {
  const inRange = (month: string) => month >= minValue && month <= maxValue
  const [cursor, setCursor] = useState({ month: inRange(value) ? value : minValue, focus: true })
  const cursorRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (cursor.focus) cursorRef.current?.focus() }, [cursor])
  const year = cursor.month.slice(0, 4)
  const isFirst = year === minValue.slice(0, 4)
  const isLast = year === maxValue.slice(0, 4)

  const clamp = (month: string) => (month < minValue ? minValue : month > maxValue ? maxValue : month)
  function stepYear(offset: number) {
    const month = clamp(shiftMonth(cursor.month, offset))
    // 끝 해에 닿으면 누른 단추가 비활성이 되어 포커스를 잃으므로 달로 옮긴다.
    const edge = (offset < 0 ? minValue : maxValue).slice(0, 4)
    setCursor({ month, focus: month.startsWith(edge) })
  }
  function onKeyDown(event: KeyboardEvent) {
    const next = {
      ArrowLeft: shiftMonth(cursor.month, -1), ArrowRight: shiftMonth(cursor.month, 1),
      ArrowUp: shiftMonth(cursor.month, -4), ArrowDown: shiftMonth(cursor.month, 4),
      Home: `${year}-01`, End: `${year}-12`,
      PageUp: shiftMonth(cursor.month, -12), PageDown: shiftMonth(cursor.month, 12),
    }[event.key]
    if (!next) return
    event.preventDefault()
    setCursor({ month: clamp(next), focus: true })
  }

  return (
    <div className={calendar.calendar}>
      <div className={calendar.header}>
        <Button aria-label="이전 해" isDisabled={isFirst} className={`${calendar.nav} ${styles.nav}`} onPress={() => stepYear(-12)}><Icon name="chevron-left" size={18} /></Button>
        <h2 className={calendar.month}><span role="status">{year}년</span></h2>
        <Button aria-label="다음 해" isDisabled={isLast} className={`${calendar.nav} ${styles.nav}`} onPress={() => stepYear(12)}><Icon name="chevron-right" size={18} /></Button>
      </div>
      <div role="group" aria-label={`${year}년`} className={styles.grid} onKeyDown={onKeyDown}>
        {Array.from({ length: 12 }, (_, i) => {
          const month = shiftMonth(`${year}-01`, i)
          const current = month === cursor.month
          return (
            <button key={month} ref={current ? cursorRef : undefined} type="button" className={styles.cell} tabIndex={current ? 0 : -1}
              aria-label={formatMonthLabel(month)} aria-pressed={month === value} disabled={!inRange(month)} onClick={() => onSelect(month)}>{i + 1}월</button>
          )
        })}
      </div>
    </div>
  )
}
