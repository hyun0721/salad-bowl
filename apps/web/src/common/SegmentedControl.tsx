import { ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { Indicator, IndicatorGroup } from './SelectionIndicator'
import segment from './Segmented.module.css'
import styles from './SegmentedControl.module.css'

type Props = {
  label: string
  items: { id: string; label: string; ariaLabel?: string; isDisabled?: boolean }[]
  selectedKey: string
  onSelectionChange: (id: string) => void
  /** 입력 폼처럼 칸을 같은 너비로 나눠 전체 폭을 채운다. */
  fullWidth?: boolean
}

/** 둘 이상 중 하나만 고르는 버튼 묶음. 늘 하나는 선택되어 있다. */
export default function SegmentedControl({ label, items, selectedKey, onSelectionChange, fullWidth }: Props) {
  return (
    <ToggleButtonGroup aria-label={label} selectionMode="single" disallowEmptySelection
      selectedKeys={[selectedKey]} onSelectionChange={(keys) => {
        const [key] = [...keys]
        // 이미 선택된 것을 다시 눌러도 RAC가 같은 키로 알려 오므로 걸러낸다.
        if (key != null && String(key) !== selectedKey) onSelectionChange(String(key))
      }} className={`${styles.group} ${fullWidth ? styles.fullWidth : ''}`}>
      <IndicatorGroup>
        {items.map((item) => (
          <ToggleButton key={item.id} id={item.id} aria-label={item.ariaLabel} isDisabled={item.isDisabled} className={styles.button}>{({ isSelected }) => <><Indicator isSelected={isSelected} className={segment.indicator} /><span>{item.label}</span></>}</ToggleButton>
        ))}
      </IndicatorGroup>
    </ToggleButtonGroup>
  )
}
