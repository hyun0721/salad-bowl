import { AmountText, spokenAmount, useAmountFormatter } from './AmountMask'
import Skeleton from './Skeleton'
import ui from './ui.module.css'
import styles from './TotalsCards.module.css'

export type TotalKind = 'income' | 'expense'

const KINDS: [TotalKind, string][] = [['income', '수입'], ['expense', '지출']]

type Props = { income: number; expense: number; onSelect: (kind: TotalKind) => void; opensDialog?: boolean }

export default function TotalsCards({ income, expense, onSelect, opensDialog }: Props) {
  const formatters = { income: useAmountFormatter('INCOME'), expense: useAmountFormatter('EXPENSE') }
  const amounts: Record<TotalKind, number> = { income, expense }
  return (
    <div className={styles.totals}>
      {KINDS.map(([kind, label]) => (
        <button key={kind} type="button" aria-haspopup={opensDialog ? 'dialog' : undefined}
          aria-label={spokenAmount(`${label} ${formatters[kind](amounts[kind])}`)}
          className={`${ui.card} ${styles.total}`} onClick={() => onSelect(kind)}>
          <span className={styles.label}>{label}</span>
          <span className={`${styles.value} ${styles[kind]}`}><AmountText>{formatters[kind](amounts[kind])}</AmountText></span>
        </button>
      ))}
    </div>
  )
}

export function TotalsCardsSkeleton() {
  return (
    <div className={styles.totals}>
      {KINDS.map(([kind]) => (
        <div key={kind} className={`${ui.card} ${styles.total} ${styles.placeholder}`}>
          <span className={styles.label}><Skeleton width="2.5em" height="1lh" /></span>
          <span className={styles.value}><Skeleton width="7em" height="1lh" /></span>
        </div>
      ))}
    </div>
  )
}
