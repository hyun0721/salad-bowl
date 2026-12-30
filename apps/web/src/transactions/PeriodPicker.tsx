import { useRef, useState } from 'react'
import { Button, DialogTrigger } from 'react-aria-components'
import Icon from '../common/Icon'
import MonthPicker from '../common/MonthPicker'
import { ResponsiveOverlay } from '../common/ResponsiveOverlay'
import SegmentedControl from '../common/SegmentedControl'
import { formatMonthLabel, shiftMonth } from '../common/format'
import { useNarrowWhileOpen } from '../common/useMediaQuery'
import optionStyles from '../common/OptionButton.module.css'
import stepper from '../common/Stepper.module.css'
import ui from '../common/ui.module.css'
import { rangeError, type MonthRange } from '../dashboard/trendRange'
import styles from './PeriodPicker.module.css'
import { monthCount, periodLabel } from './period'

const PRESETS = [
  { id: '1', label: '1개월' },
  { id: '3', label: '3개월' },
  { id: '6', label: '6개월' },
  { id: '12', label: '12개월' },
  { id: 'custom', label: '직접' },
]

type Props = { value: MonthRange; onChange: (next: MonthRange) => void }

const spoken = ({ from, to }: MonthRange) => from === to ? formatMonthLabel(from) : `${formatMonthLabel(from)}부터 ${formatMonthLabel(to)}까지`

/** 거래 목록의 조회 기간. 화살표는 고른 기간만큼 옮기고, 가운데를 누르면 기간을 고르는 창이 열린다. */
export default function PeriodPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const [preset, setPreset] = useState('1')
  const mobile = useNarrowWhileOpen(open)
  const [announced, setAnnounced] = useState('')
  const count = monthCount(value)
  const unit = count === 1 ? '달' : `${count}개월`
  const error = rangeError(draft.from, draft.to)
  const monthsRef = useRef<HTMLDivElement>(null)

  function toggle(next: boolean) {
    if (next) {
      setDraft(value)
      setPreset(PRESETS.some((item) => item.id === String(count)) ? String(count) : 'custom')
    }
    setOpen(next)
  }

  function step(direction: 1 | -1) {
    const next = { from: shiftMonth(value.from, direction * count), to: shiftMonth(value.to, direction * count) }
    setAnnounced(spoken(next))
    onChange(next)
  }

  function selectPreset(id: string) {
    setPreset(id)
    if (id !== 'custom') setDraft({ from: shiftMonth(draft.to, 1 - Number(id)), to: draft.to })
  }

  function apply() {
    // 덜 입력한 월은 draft에 반영되지 않는다. 보이는 값과 다른 기간을 조회하지 않게 그 칸으로 돌려보낸다.
    const incomplete = monthsRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (incomplete) return incomplete.focus()
    setAnnounced('')
    onChange(draft)
    setOpen(false)
  }

  // 개월 수를 골라 둔 동안에는 한쪽 월만 바꿔도 그 길이를 유지한다.
  function changeFrom(from: string) {
    setDraft({ from, to: preset === 'custom' ? draft.to : shiftMonth(from, Number(preset) - 1) })
  }
  function changeTo(to: string) {
    setDraft({ from: preset === 'custom' ? draft.from : shiftMonth(to, 1 - Number(preset)), to })
  }

  return (
    <div className={`${stepper.stepper} ${styles.picker}`}>
      <button type="button" className={`${ui.button} ${stepper.step}`} aria-label={`이전 ${unit}`} onClick={() => step(-1)}>
        <Icon name="chevron-left" size={18} />
      </button>
      <DialogTrigger isOpen={open} onOpenChange={toggle}>
        <Button type="button" className={`${stepper.value} ${styles.value}`} aria-label={`조회 기간, ${spoken(value)}`}>
          <span className={`${stepper.text} ${count > 1 ? styles.range : styles.single}`}>{periodLabel(value)}</span>
        </Button>
        <ResponsiveOverlay mobile={mobile} title="조회 기간" closeButton>
          <div className={optionStyles.panel}>
            <SegmentedControl label="기간" items={PRESETS} selectedKey={preset} onSelectionChange={selectPreset} fullWidth />
            <div ref={monthsRef} className={styles.months}>
              <MonthPicker label="시작 월" month={draft.from} onChange={changeFrom} />
              <MonthPicker label="끝 월" month={draft.to} onChange={changeTo} />
            </div>
            {error && <p role="alert" className={ui.alert}>{error}</p>}
            <div className={`${optionStyles.actions} ${optionStyles.ctaActions}`}>
              <button type="button" className={`${ui.button} ${ui.primary} ${ui.cta}`} disabled={error !== null} onClick={apply}>적용</button>
            </div>
          </div>
        </ResponsiveOverlay>
      </DialogTrigger>
      <button type="button" className={`${ui.button} ${stepper.step}`} aria-label={`다음 ${unit}`} onClick={() => step(1)}>
        <Icon name="chevron-right" size={18} />
      </button>
      <span aria-live="polite" className={styles.srOnly}>{announced}</span>
    </div>
  )
}
