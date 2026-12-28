import { useAmountText } from '../common/AmountMask'
import Skeleton from '../common/Skeleton'
import styles from './TransactionDayHeader.module.css'

export default function TransactionDayHeader({ date, income, expense }: { date: string; income: number; expense: number }) {
  const formatIncome = useAmountText('income', true)
  const formatExpense = useAmountText('expense', true)
  const [, month, day] = date.split('-').map(Number)
  const weekday = '일월화수목금토'[new Date(`${date}T00:00:00Z`).getUTCDay()]
  return <div className={styles.header}>
    <span className={styles.date}>{month}월 {day}일 ({weekday})</span>
    <span className={styles.totals}>
      {income !== 0 && <span className={styles.income}>{formatIncome(income)}</span>}
      {expense !== 0 && <span>{formatExpense(-expense)}</span>}
    </span>
  </div>
}

/** 날짜 머리글과 같은 높이의 로딩 자리. */
export function TransactionDayHeaderSkeleton() {
  return <div className={styles.header}><Skeleton width={72} height="1lh" /><Skeleton width={64} height="1lh" /></div>
}
