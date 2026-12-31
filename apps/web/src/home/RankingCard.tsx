import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router'
import { shiftMonth } from '../common/format'
import Icon from '../common/Icon'
import CategoryTransactionsDialog from '../dashboard/CategoryTransactionsDialog'
import { dashboardApi } from '../dashboard/dashboardApi'
import { useGroups } from '../groups/GroupProvider'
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
const MODES = [{ id: 'category', label: '분류' }, { id: 'transaction', label: '거래' }, { id: 'group', label: '그룹' }]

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

function CategoryRows({ categories, before, loading, onSelect }: {
  categories: { name: string; amount: number }[]
  before: Map<string, number> | null
  loading: boolean
  onSelect: (name: string) => void
}) {
  const formatWon = useAmountFormatter('EXPENSE')
  return <ol className={styles.list}>{categories.map(({ name, amount }, i) => {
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
        ) : loading && <Skeleton width={72} height="1lh" className={styles.change} />}
        onSelect={() => onSelect(name)} />
    )
  })}</ol>
}

function GroupError({ retry }: { retry: () => void }) {
  return <div className={ui.pageHeader}>
    <p role="alert" className={ui.alert}>그룹 지출을 불러오지 못했어요.</p>
    <button type="button" className={ui.button} onClick={retry}><Icon name="refresh-cw" size={18} />다시 시도</button>
  </div>
}

function GroupRanking({ groupId, name, month, fallbackFocus }: {
  groupId: number; name: string; month: string; fallbackFocus: RefObject<HTMLElement | null>
}) {
  const [category, setCategory] = useState<string | null>(null)
  const summary = useQuery({ queryKey: ['summary', groupId, month], queryFn: () => dashboardApi.summary(groupId, month) })
  const previousMonth = shiftMonth(month, -1)
  const previous = useQuery({ queryKey: ['summary', groupId, previousMonth], queryFn: () => dashboardApi.summary(groupId, previousMonth) })
  const categories = (summary.data?.byCategory ?? []).map(({ category: name, expense: amount }) => ({ name, amount }))
    .filter(({ amount }) => amount > 0).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'ko')).slice(0, 5)
  const before = !previous.isError && previous.data && (previous.data.income !== 0 || previous.data.byCategory.length > 0)
    ? new Map(previous.data.byCategory.map(({ category, expense }) => [category, expense])) : null
  return <>
    {summary.isPending && <RankingRowsSkeleton />}
    {summary.isError && <GroupError retry={() => void summary.refetch()} />}
    {summary.data && <>
      {categories.length > 0
        ? <CategoryRows categories={categories} before={before} loading={previous.isPending} onSelect={setCategory} />
        : <p className={ui.status}>{summary.data.byCategory.length ? '환불을 빼면 남는 지출이 없어요.' : '지난달 그룹 지출이 없어요.'}</p>}
      <p className={ui.muted}>{name} 그룹 합계예요.{categories.length > 0 && before ? ' 금액 아래는 전월과의 차이예요.' : ''}</p>
    </>}
    <CategoryTransactionsDialog groupId={groupId} month={month} category={category} fallbackFocus={fallbackFocus} onClose={() => setCategory(null)} />
  </>
}

function GroupRankingContent({ month, fallbackFocus }: Pick<Props, 'month' | 'fallbackFocus'>) {
  const { groups, selectedGroupId, isLoading, isError, retry } = useGroups()
  if (isLoading) return <RankingRowsSkeleton />
  if (isError) return <GroupError retry={retry} />
  const group = groups.find(({ groupId }) => groupId === selectedGroupId)
  if (!group) return <div className={ui.pageHeader}>
    <p className={ui.status}>그룹에 속하면 그룹 지출 랭킹을 볼 수 있어요.</p>
    <Link to="/groups" className={ui.button}>그룹 만들기</Link>
  </div>
  return <GroupRanking key={group.groupId} groupId={group.groupId} name={group.name} month={month} fallbackFocus={fallbackFocus} />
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

  const rows = expenses.map((tx, i) => {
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
        <SegmentedControl label="랭킹 기준" items={MODES} selectedKey={mode} onSelectionChange={setMode} />
      </div>
      {mode === 'group' ? <GroupRankingContent month={month} fallbackFocus={fallbackFocus} /> : <>
        {byCategory && categories.length > 0
          ? <CategoryRows categories={categories} before={before} loading={previous === undefined} onSelect={setCategory} />
          : !byCategory && rows.length > 0 ? <ol className={styles.list}>{rows}</ol>
            : <p className={ui.status}>{expenses.length > 0 ? '환불을 빼면 남는 지출이 없어요.' : '지난달 지출이 없어요.'}</p>}
        {byCategory && categories.length > 0 && before && <p className={ui.muted}>금액 아래는 전월과의 차이예요.</p>}
      </>}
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
        <Skeleton width={144} height="var(--control-height)" />
      </div>
      <RankingRowsSkeleton />
    </section>
  )
}

function RankingRowsSkeleton() {
  return (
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
  )
}
