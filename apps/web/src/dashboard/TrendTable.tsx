import { formatMonthLabel } from '../common/format'
import { AmountText, spokenAmount, useAmountFormatter } from '../common/AmountMask'
import type { CategoryTrend } from './dashboardApi'
import { expenseChange } from './expenseChange'
import styles from './CategoryTrend.module.css'

type Props = CategoryTrend & { label: string; onSelect: (category: string, from: string, to: string) => void }

/** 분류 이름은 보이는 기간 전체, 월 칸은 그 달의 거래를 연다. */
export default function TrendTable({ months, categories, label, onSelect }: Props) {
  const formatWon = useAmountFormatter('EXPENSE')
  const min = Math.min(0, ...categories.flatMap((row) => row.expenses))
  const max = Math.max(0, ...categories.flatMap((row) => row.expenses))
  const y = (value: number) => 36 - (value - min) / (max - min || 1) * 32
  const indexes = months.map((_, index) => index).reverse()
  return <div className={styles.tableScroll}>
    <table className={styles.table}>
      <caption className={styles.srOnly}>{label}별 전월 대비 증감액</caption>
      <thead><tr><th scope="col">{label}</th><th scope="col">추이</th>
        {indexes.map((index) => <th scope="col" key={months[index]}>{Number(months[index].slice(5))}월</th>)}
      </tr></thead>
      <tbody>{categories.map((row) => <tr key={row.category}>
        <th scope="row"><button type="button" className={styles.cellButton} aria-label={`${row.category} 거래 보기`}
          onClick={() => onSelect(row.category, months[0], months[months.length - 1])}>{row.category}</button></th>
        <td><svg width="120" height="40" viewBox="0 0 120 40" aria-hidden="true">
          <line x1="4" x2="116" y1={y(0)} y2={y(0)} stroke="var(--line)" />
          <polyline fill="none" stroke="var(--brand)" strokeWidth="2"
            points={months.map((_, i) => `${4 + i * 112 / Math.max(1, months.length - 1)},${y(row.expenses[i] ?? 0)}`).join(' ')} />
        </svg></td>
        {indexes.map((index) => {
          const value = row.expenses[index] ?? 0
          const change = expenseChange(value, index === 0 ? undefined : row.expenses[index - 1] ?? 0, formatWon)
          const description = `${formatMonthLabel(months[index])} ${value < 0 ? '-' : ''}${formatWon(value)}, ${change.comparison}`
          return <td key={months[index]} title={description}
            className={change.direction > 0 ? styles.expenseIncrease : change.direction < 0 ? styles.expenseDecrease : undefined}><button type="button" className={styles.cellButton}
              aria-label={spokenAmount(`${row.category} ${description}, 거래 보기`)}
              onClick={() => onSelect(row.category, months[index], months[index])}><AmountText>{change.label}</AmountText></button></td>
        })}
      </tr>)}</tbody>
    </table>
  </div>
}
