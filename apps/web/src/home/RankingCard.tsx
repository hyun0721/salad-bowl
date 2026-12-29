import { useMemo, useState, type ReactNode, type RefObject } from 'react'
import { AmountText, spokenAmount, useAmountFormatter } from '../common/AmountMask'
import CategoryIcon from '../common/CategoryIcon'
import SegmentedControl from '../common/SegmentedControl'
import Skeleton, { SkeletonRegion } from '../common/Skeleton'
import ui from '../common/ui.module.css'
import { expenseChange } from '../dashboard/expenseChange'
import type { TransactionView } from '../transactions/transactionsApi'
import { MyCategoryDialog, TransactionDetailDialog } from './MonthTransactionDialogs'
import { categoryTotals, majorName, topCategories, topTransactions } from './ranking'
import styles from './RankingCard.module.css'

const TITLE = '지난달 지출 랭킹'
const MODES = [{ id: 'category', label: '분류' }, { id: 'transaction', label: '거래' }]

type RowProps = { rank: number; category: string; name: string; amount: string; label: string; detail?: ReactNode; change?: ReactNode; onSelect: () => void }

function Row({ rank, category, name, amount, label, detail, change, onSelect }: RowProps) {
  return (
    <li>
      <button type="button" className={styles.row} aria-haspopup="dialog" aria-label={spokenAmount(label)} onClick={onSelect}>
        <span className={styles.rank}>{rank}</span>
        <span className={styles.icon}><CategoryIcon name={category} /></span>
        <span className={styles.name}>{name}</span>
        <span className={styles.amount}><AmountText>{amount}</AmountText></span>
        {detail}
        {change}
      </button>
    </li>
  )
}

type Props = {
  month: string
  transactions: TransactionView[]
  /** 전월 거래. 불러오는 중이면 undefined, 없거나 조회에 실패했으면 빈 배열이다. */
  previous: TransactionView[] | undefined
  /** 창을 연 줄이 사라졌을 때 초점을 받을 곳. 마지막 거래를 지우면 이 카드도 사라지므로 카드 밖에 둔다. */
  fallbackFocus: RefObject<HTMLElement | null>
}

export default function RankingCard({ month, transactions, previous, fallbackFocus }: Props) {
  const formatWon = useAmountFormatter('EXPENSE')
  const [mode, setMode] = useState('category')
  const [category, setCategory] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const categories = useMemo(() => topCategories(transactions), [transactions])
  const expenses = useMemo(() => topTransactions(transactions), [transactions])
  const before = useMemo(() => previous?.length ? categoryTotals(previous) : null, [previous])
  const byCategory = mode === 'category'

  const rows = byCategory ? categories.map(({ name, amount }, i) => {
    const change = before && expenseChange(amount, before.get(name) ?? 0, formatWon)
    const same = change?.direction === 0
    return (
      <Row key={name} rank={i + 1} category={name} name={name} amount={formatWon(amount)}
        label={`${name} ${formatWon(amount)}${change ? `, ${same ? '전월과 같음' : change.comparison}` : ''}`}
        detail={<span className={styles.bar} aria-hidden="true"><span style={{ width: `${amount / categories[0].amount * 100}%` }} /></span>}
        change={change ? (
          <span className={`${styles.change} ${change.direction > 0 ? styles.increase : change.direction < 0 ? styles.decrease : ''}`}>
            <AmountText>{same ? '전월과 같음' : change.label}</AmountText>
          </span>
        ) : previous === undefined && <Skeleton width={72} height="1lh" className={styles.change} />}
        onSelect={() => setCategory(name)} />
    )
  }) : expenses.map((tx, i) => {
    const detail = `${Number(tx.occurredAt.slice(5, 7))}월 ${Number(tx.occurredAt.slice(8, 10))}일 · ${majorName(tx)}`
    return (
      <Row key={tx.id} rank={i + 1} category={majorName(tx)} name={tx.description} amount={formatWon(tx.amount)}
        label={`${tx.description} ${formatWon(tx.amount)}, ${detail}`}
        detail={<span className={styles.detail}>{detail}</span>} onSelect={() => setSelectedId(tx.id)} />
    )
  })

  return (
    <section aria-labelledby="ranking-title" className={`${ui.card} ${styles.card}`}>
      <div className={ui.pageHeader}>
        <h2 id="ranking-title">{TITLE}</h2>
        {expenses.length > 0 && <SegmentedControl label="랭킹 기준" items={MODES} selectedKey={mode} onSelectionChange={setMode} />}
      </div>
      {rows.length > 0 ? <ol className={styles.list}>{rows}</ol> : <p className={ui.status}>{expenses.length > 0 ? '환불을 빼면 남는 지출이 없어요.' : '지난달 지출이 없어요.'}</p>}
      {byCategory && rows.length > 0 && before && <p className={ui.muted}>금액 아래는 전월과의 차이예요.</p>}
      <MyCategoryDialog month={month} category={category} fallbackFocus={fallbackFocus} onClose={() => setCategory(null)} />
      <TransactionDetailDialog tx={transactions.find((tx) => tx.id === selectedId) ?? null} fallbackFocus={fallbackFocus} onClose={() => setSelectedId(null)} />
    </section>
  )
}

export function RankingCardSkeleton() {
  return (
    <section aria-labelledby="ranking-title" className={`${ui.card} ${styles.card}`}>
      <div className={ui.pageHeader}>
        <h2 id="ranking-title">{TITLE}</h2>
        <Skeleton width={96} height="var(--control-height)" />
      </div>
      <SkeletonRegion>
        <div className={styles.list}>
          {[70, 60, 50, 40, 30].map((width) => (
            <div key={width} className={`${styles.row} ${styles.placeholder}`}>
              <span className={styles.rank} />
              <Skeleton width={36} height={36} radius="var(--radius-md)" className={styles.icon} />
              <span className={styles.name}><Skeleton width={`${width}%`} height="1lh" /></span>
              <span className={styles.amount}><Skeleton width={80} height="1lh" /></span>
            </div>
          ))}
        </div>
      </SkeletonRegion>
    </section>
  )
}
