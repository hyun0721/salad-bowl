import { useAmountText } from '../common/AmountMask'
import Icon from '../common/Icon'
import { formatShortMonth } from '../common/format'
import Skeleton from '../common/Skeleton'
import styles from './TransactionDayHeader.module.css'

function Totals({ income, expense }: { income: number; expense: number }) {
  const formatIncome = useAmountText('income', true)
  const formatExpense = useAmountText('expense', true)
  return <span className={styles.totals}>
    {income !== 0 && <span className={styles.income}>{formatIncome(income)}</span>}
    {expense !== 0 && <span className={styles.expense}>{formatExpense(-expense)}</span>}
  </span>
}

export default function TransactionDayHeader({ date, income, expense }: { date: string; income: number; expense: number }) {
  const [, month, day] = date.split('-').map(Number)
  const weekday = '일월화수목금토'[new Date(`${date}T00:00:00Z`).getUTCDay()]
  return <div className={styles.header}>
    <span className={styles.date}>{month}월 {day}일 ({weekday})</span>
    <Totals income={income} expense={expense} />
  </div>
}

type MonthProps = { month: string; count: number; income: number; expense: number; expanded: boolean; onToggle: () => void }

/** 여러 달을 볼 때의 월 머리글. 누르면 그 달을 접고 펼친다. */
export function TransactionMonthHeader({ month, count, income, expense, expanded, onToggle }: MonthProps) {
  return <button type="button" className={`${styles.header} ${styles.month}`} aria-expanded={expanded}
    // 표 안에서는 행도 누름과 Enter를 받으므로, 버튼이 처리한 입력이 행까지 가서 두 번 접히지 않게 막는다.
    onPointerDown={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()}
    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') event.stopPropagation() }}
    onKeyUp={(event) => { if (event.key === 'Enter' || event.key === ' ') event.stopPropagation() }}
    onClick={(event) => {
      event.stopPropagation()
      onToggle()
      // 길게 내려간 달을 접으면 목록이 짧아져 머리글이 화면 밖에 남는다.
      const button = event.currentTarget
      if (expanded) requestAnimationFrame(() => button.scrollIntoView?.({ block: 'nearest' }))
    }}>
    <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={18} />
    <span className={styles.monthName}>{formatShortMonth(month)}</span>
    <span>{count.toLocaleString('ko-KR')}건</span>
    <Totals income={income} expense={expense} />
  </button>
}

/** 날짜 머리글과 같은 높이의 로딩 자리. */
export function TransactionDayHeaderSkeleton() {
  return <div className={styles.header}><Skeleton width={72} height="1lh" /><Skeleton width={64} height="1lh" /></div>
}
