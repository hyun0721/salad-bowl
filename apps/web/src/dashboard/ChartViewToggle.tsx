import { ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import Icon from '../common/Icon'
import { Indicator, IndicatorGroup } from '../common/SelectionIndicator'
import segment from '../common/Segmented.module.css'
import styles from './ChartViewToggle.module.css'

export default function ChartViewToggle({ title, table = false, value, onChange }: {
  title: string; table?: boolean; value: string; onChange: (value: string) => void
}) {
  return <ToggleButtonGroup aria-label={`${title} 보기 방식`} selectionMode="single" disallowEmptySelection
    selectedKeys={[value]} onSelectionChange={(keys) => {
      const [key] = [...keys]
      if (key != null) onChange(String(key))
    }} className={styles.group}>
    <IndicatorGroup>
    <ToggleButton id="chart" aria-label="차트로 보기" className={styles.button}>{({ isSelected }) => <><Indicator isSelected={isSelected} className={segment.indicator} /><Icon name="chart" /></>}</ToggleButton>
    <ToggleButton id="list" aria-label={table ? '표로 보기' : '목록으로 보기'} className={styles.button}>{({ isSelected }) => <><Indicator isSelected={isSelected} className={segment.indicator} /><Icon name="list" /></>}</ToggleButton>
    </IndicatorGroup>
  </ToggleButtonGroup>
}
