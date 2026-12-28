import { useState } from 'react'
import { AmountText, spokenAmount, useAmountFormatter } from '../common/AmountMask'
import CategoryIcon from '../common/CategoryIcon'
import DonutChart, { sliceStyle, type DonutSlice } from '../common/DonutChart'
import ui from '../common/ui.module.css'
import { NARROW, useMediaQuery } from '../common/useMediaQuery'
import styles from './CategoryBreakdown.module.css'
import { useChartIntro } from './useChartIntro'

const COLLAPSED_ROWS = 6

type Props = {
  /** 큰 순서로 온다. */
  slices: (DonutSlice & { detail: string })[]
  total: number
  /** 대분류는 분류 아이콘으로, 소분류는 색 네모로 도넛 조각과 짝을 보인다. */
  categoryIcons?: boolean
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  onSelect: (id: string) => void
  introPlayed: Set<string>
  introId: string
}

/** 분류 비율 도넛과 막대 목록. */
export default function DonutBreakdown({ slices, total, categoryIcons = false, expanded, onExpandedChange, onSelect, introPlayed, introId }: Props) {
  const formatWon = useAmountFormatter('EXPENSE')
  const compact = useMediaQuery(NARROW)
  const [activeId, setActiveId] = useState<string | null>(null)
  const { ref, intro } = useChartIntro(introPlayed, introId)
  const max = slices[0]?.value ?? 0

  return (
    <div ref={ref} className={styles.content} data-intro={intro}>
      <DonutChart formatValue={formatWon} compact={compact} slices={slices} intro={intro}
        centerLabel="총지출" centerValue={formatWon(total)} activeId={activeId}
        onActiveChange={setActiveId} onSelect={onSelect} className={styles.chart} />
      <div className={styles.legend}>
        <ul className={styles.list}>
          {(expanded ? slices : slices.slice(0, COLLAPSED_ROWS)).map((slice, index) => {
            const { slot, pattern } = sliceStyle(index)
            const patternClass = pattern === 'solid' ? '' : styles[pattern]
            return (
              <li key={slice.id}>
                <button type="button" className={styles.row} aria-haspopup="dialog"
                  style={{ '--swatch-color': `var(--chart-${slot})` } as React.CSSProperties}
                  aria-label={spokenAmount(`${slice.label} ${slice.detail} ${formatWon(slice.value)}`)}
                  // 대화상자가 닫히며 터치로 연 행에 포커스가 돌아와도 강조가 남지 않게, 마우스 호버와 키보드 포커스만 강조한다.
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') setActiveId(slice.id) }} onPointerLeave={() => setActiveId(null)}
                  onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setActiveId(slice.id) }} onBlur={() => setActiveId(null)}
                  onClick={() => onSelect(slice.id)}>
                  {categoryIcons
                    ? <span className={styles.icon}><CategoryIcon name={slice.id} size={24} /></span>
                    : <span aria-hidden="true" className={`${styles.swatch} ${patternClass}`} />}
                  <span className={styles.name}>{slice.label}</span>
                  <span aria-hidden="true" className={styles.bar}>
                    <span className={`${styles.barFill} ${patternClass}`} style={{ width: `${slice.value / max * 100}%` }} />
                  </span>
                  <span className={styles.amount}><AmountText>{formatWon(slice.value)}</AmountText></span>
                  <span className={styles.percent}>{slice.detail}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {slices.length > COLLAPSED_ROWS && <button type="button" className={ui.button} aria-expanded={expanded}
          onClick={() => onExpandedChange(!expanded)}>{expanded ? '접기' : `나머지 ${slices.length - COLLAPSED_ROWS}개 더 보기`}</button>}
      </div>
    </div>
  )
}
