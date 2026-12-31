import { AmountText, spokenAmount, useAmountFormatter } from './AmountMask'
import Skeleton from './Skeleton'
import ui from './ui.module.css'
import styles from './TotalsCards.module.css'

export type TotalKind = 'income' | 'expense'

const KINDS: [TotalKind, string][] = [['income', '수입'], ['expense', '지출']]

type Props = { income: number; expense: number; onSelect?: (kind: TotalKind) => void; opensDialog?: boolean; embedded?: boolean }

export default function TotalsCards({ income, expense, onSelect, opensDialog, embedded = false }: Props) {
  const formatters = { income: useAmountFormatter('INCOME'), expense: useAmountFormatter('EXPENSE') }
  const amounts: Record<TotalKind, number> = { income, expense }
  return (
    <div className={`${embedded ? styles.embedded : ui.card} ${styles.totals}`}>
      {KINDS.map(([kind, label]) => {
        const content = <>
          <span className={styles.label}>{label}</span>
          <span className={`${styles.value} ${styles[kind]}`}><AmountText>{formatters[kind](amounts[kind])}</AmountText></span>
        </>
        return onSelect ? (
          <button key={kind} type="button" aria-haspopup={opensDialog ? 'dialog' : undefined}
            aria-label={spokenAmount(`${label} ${formatters[kind](amounts[kind])}`)}
            className={`${styles.total} ${styles.action}`} onClick={() => onSelect(kind)}>{content}</button>
        ) : <div key={kind} className={styles.total}>{content}</div>
      })}
    </div>
  )
}

export function TotalsCardsSkeleton({ embedded = false }: { embedded?: boolean }) {
  return (
    <div className={`${embedded ? styles.embedded : ui.card} ${styles.totals}`}>
      {KINDS.map(([kind]) => (
        <div key={kind} className={`${styles.total} ${styles.placeholder}`}>
          <span className={styles.label}><Skeleton width="2.5em" height="1lh" /></span>
          <span className={styles.value}><Skeleton width="7em" height="1lh" /></span>
        </div>
      ))}
    </div>
  )
}
