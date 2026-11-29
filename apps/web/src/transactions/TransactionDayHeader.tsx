import { useAmountFormatter } from '../common/AmountMask'
import styles from './TransactionDayHeader.module.css'

export default function TransactionDayHeader({ date, income, expense }: { date: string; income: number; expense: number }) {
  const formatIncome = useAmountFormatter('income', true)
  const formatExpense = useAmountFormatter('expense', true)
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
