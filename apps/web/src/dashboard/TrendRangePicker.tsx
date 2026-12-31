import MonthPicker from '../common/MonthPicker'
import SegmentedControl from '../common/SegmentedControl'
import ui from '../common/ui.module.css'
import type { RangePreset, TrendRange } from './trendRange'
import styles from './CategoryTrend.module.css'

const presets: { id: RangePreset; label: string }[] = [
  { id: 'prev', label: '전월 비교' },
  { id: '3', label: '3개월' },
  { id: '6', label: '6개월' },
  { id: '12', label: '12개월' },
  { id: 'custom', label: '직접 지정' },
]
const compactPresets: { id: RangePreset; label: string }[] = [
  { id: 'prev', label: '전월' },
  { id: '3', label: '3개월' },
  { id: '6', label: '6개월' },
  { id: '12', label: '12개월' },
  { id: 'custom', label: '직접' },
]

export default function TrendRangePicker({ value, compact }: { value: TrendRange; compact: boolean }) {
  const { preset, customRange, error, selectPreset, setCustomRange } = value
  return <>
    <div className={styles.presetScroll}>
      <SegmentedControl label="기간" items={compact ? compactPresets : presets} selectedKey={preset} onSelectionChange={selectPreset} />
    </div>
    {preset === 'custom' && (
      <div className={styles.range}>
        <MonthPicker label="시작 월" month={customRange.from}
          onChange={(from) => setCustomRange((current) => ({ ...current, from }))} />
        <MonthPicker label="끝 월" month={customRange.to}
          onChange={(to) => setCustomRange((current) => ({ ...current, to }))} />
      </div>
    )}
    {error && <p role="alert" className={ui.alert}>{error}</p>}
  </>
}
