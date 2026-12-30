import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Selection, SortDescriptor } from 'react-aria-components'
import CategoryIcon from '../common/CategoryIcon'
import Checkbox from '../common/Checkbox'
import { useScrollActivity } from '../common/useScrollActivity'
import scrollStyles from '../common/ScrollActivity.module.css'
import CardList from '../common/CardList'
import cardStyles from '../common/CardList.module.css'
import DataTable from '../common/DataTable'
import { visibleGroups } from '../common/visibleGroups'
import tableStyles from '../common/DataTable.module.css'
import Skeleton, { SkeletonRegion } from '../common/Skeleton'
import { NARROW, useMediaQuery } from '../common/useMediaQuery'
import styles from './TransactionsPage.module.css'
import { TransactionCard, transactionColumns, useTransactionName } from './transactionRows'
import TransactionDayHeader, { TransactionDayHeaderSkeleton, TransactionMonthHeader } from './TransactionDayHeader'
import { summarize } from './summary'
import type { TransactionSort } from './transactionQuery'
import type { TransactionView } from './transactionsApi'

type Props = {
  sort?: TransactionSort
  /** 여러 달을 볼 때 날짜 대신 접을 수 있는 월로 묶는다. */
  byMonth?: boolean
  items: TransactionView[]
  showOwner: boolean
  selectedId: number | null
  onSelect: (id: number) => void
  selectedIds?: Set<number>
  onSelectionChange?: (ids: Set<number>) => void
  onTagClick?: (tag: string) => void
  saving?: boolean
  /** 대분류 하나만 모은 창이면 행마다 같은 대분류 이름과 아이콘을 반복하지 않는다. */
  singleCategory?: boolean
  /** 상세에서 돌아올 때 포커스를 받을 거래. 처음 300건 밖에 있어도 바로 그린다. */
  revealId?: number | null
}

const RENDER_BATCH = 300

const selectionCheckbox = () => <Checkbox slot="selection" />

export default function TransactionList({ items, showOwner, selectedId, onSelect, selectedIds, onSelectionChange, saving = false, onTagClick, sort = 'DATE_DESC', byMonth = false, singleCategory = false, revealId = null }: Props) {
  const narrow = useMediaQuery(NARROW)
  const transactionName = useTransactionName(showOwner)
  const [tableSort, setTableSort] = useState<SortDescriptor>()
  const grouped = !narrow && tableSort ? tableSort.column === 'occurredAt' : sort.startsWith('DATE_')
  const keyLength = byMonth ? 7 : 10
  const groupKey = useCallback((tx: TransactionView) => tx.occurredAt.slice(0, keyLength), [keyLength])
  const totals = useMemo(() => {
    const result = new Map<string, TransactionView[]>()
    for (const tx of items) {
      const key = groupKey(tx)
      const group = result.get(key) ?? []
      group.push(tx)
      result.set(key, group)
    }
    return new Map([...result].map(([key, txs]) => [key, { count: txs.length, ...summarize(txs) }]))
  }, [items, groupKey])
  const folding = byMonth && grouped
  const dayGrouped = grouped && !byMonth
  const [expanded, setExpanded] = useState(() => new Set(items.slice(0, 1).map(groupKey)))
  // 추가한 거래처럼 접힌 달의 거래를 열면 그 달을 펼쳐, 닫은 뒤 그 행으로 돌아갈 수 있게 한다.
  const [openedId, setOpenedId] = useState<number | null>(null)
  if (openedId !== selectedId) {
    const opened = items.find((tx) => tx.id === selectedId)
    if (opened || selectedId === null) setOpenedId(selectedId)
    if (opened && !expanded.has(groupKey(opened))) setExpanded(new Set([...expanded, groupKey(opened)]))
  }
  const toggleMonth = (month: string) => setExpanded((current) => {
    const next = new Set(current)
    if (!next.delete(month)) next.add(month)
    return next
  })
  const isCollapsed = (key: string) => folding && !expanded.has(key)
  const groupHeader = (key: string) => folding
    ? <TransactionMonthHeader month={key} {...totals.get(key)!} expanded={expanded.has(key)} onToggle={() => toggleMonth(key)} />
    : <TransactionDayHeader date={key} income={totals.get(key)!.income} expense={totals.get(key)!.expense} />
  const onScroll = useScrollActivity()
  const [renderCount, setRenderCount] = useState(RENDER_BATCH)
  const revealIndex = useMemo(() => revealId === null ? -1 : items.findIndex((tx) => tx.id === revealId), [items, revealId])
  const visibleCount = Math.max(renderCount, revealIndex + 1)
  const scrollRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const listedCount = folding ? items.filter((tx) => !isCollapsed(groupKey(tx))).length : items.length
  const hasMore = visibleCount < listedCount
  useEffect(() => {
    if (!hasMore || !sentinelRef.current) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setRenderCount(visibleCount + RENDER_BATCH)
    }, { root: scrollRef.current, rootMargin: '600px' })
    observer.observe(sentinelRef.current)
    return () => observer.disconnect()
  }, [hasMore, visibleCount])
  const selecting = selectedIds !== undefined
  const select = (keys: Selection) => {
    onSelectionChange?.(new Set(items.filter((tx) => tx.editable && (keys === 'all' || keys.has(tx.id))).map((tx) => tx.id)))
  }
  const disabledKeys = useMemo(() => items.filter((tx) => saving || !tx.editable).map((tx) => tx.id), [items, saving])
  const selection = selectedIds ? {
    selectionMode: 'multiple' as const, selectionBehavior: 'toggle' as const,
    selectedKeys: selectedIds, onSelectionChange: select, disabledKeys,
  } : undefined
  // 선택이 바뀔 때마다 목록을 다시 그리지 않도록 열과 카드 내용의 정체성을 유지한다.
  const columns = useMemo(() => selecting
    ? [{ id: 'selection', label: '선택', width: '48px', render: selectionCheckbox }, ...transactionColumns(showOwner, !singleCategory, onTagClick, dayGrouped)]
    : transactionColumns(showOwner, !singleCategory, onTagClick, dayGrouped), [selecting, showOwner, onTagClick, dayGrouped, singleCategory])
  const renderCard = useCallback((tx: TransactionView) => (
    <div className={styles.cardRow}>
      {selecting ? <div className={styles.cardCheck}>{selectionCheckbox()}</div>
        : !singleCategory && <span className={styles.cardIcon}><CategoryIcon name={tx.categoryMajor} /></span>}
      <div className={styles.cardContent}><TransactionCard tx={tx} showOwner={showOwner} showMajor={!singleCategory} onTagClick={onTagClick} timeOnly={dayGrouped} /></div>
    </div>
  ), [selecting, showOwner, onTagClick, dayGrouped, singleCategory])
  const cardGroups = grouped && narrow
    ? visibleGroups(items, groupKey, visibleCount, isCollapsed).map((group) => ({ ...group, header: groupHeader(group.id) })) : undefined
  function changeTableSort(next: SortDescriptor) {
    setTableSort(next)
    // 순서를 바꾸면 처음 연 목록처럼 맨 앞 달만 펼친다.
    const months = [...totals.keys()].sort()
    const first = next.direction === 'descending' ? months.at(-1) : months[0]
    if (byMonth && first) setExpanded(new Set([first]))
  }
  const cards = (
    <CardList groups={cardGroups} collapsible={folding} label="거래 목록" items={items.slice(0, visibleCount)} textValue={transactionName} currentId={selectedId}
      selection={selection} onAction={selecting ? undefined : (id) => onSelect(Number(id))}>
      {renderCard}
    </CardList>
  )
  return (
    <>
      <div ref={scrollRef} className={`${styles.listScroll} ${scrollStyles.scroll}`} onScroll={onScroll}>
        {narrow ? cards : <DataTable sortDescriptor={tableSort} onSortChange={changeTableSort}
          grouping={grouped ? { key: groupKey, header: groupHeader, isCollapsed, onToggle: folding ? toggleMonth : undefined } : undefined} label="거래 목록" columns={columns} selection={selection} items={items} rowText={(tx) => tx.description}
          visibleRows={{ count: visibleCount, onSort: () => { setRenderCount(RENDER_BATCH); scrollRef.current?.scrollTo?.({ top: 0 }) } }}
          currentId={selectedId} onRowAction={selecting ? undefined : (id) => onSelect(Number(id))} />}
        {hasMore && <div ref={sentinelRef} aria-hidden="true" style={{ height: 1 }} />}
      </div>
      <span role="status" className={styles.visuallyHidden}>{Math.min(visibleCount, listedCount)} / {items.length}건 표시</span>
    </>
  )
}

const SKELETON_ROWS = Array.from({ length: 8 }, (_, i) => i)

/** 넓은 화면은 DataTable, 좁은 화면은 CardList와 같은 클래스로 그려 데이터가 와도 목록 자리가 밀리지 않는다. */
export function TransactionListSkeleton({ showOwner, singleCategory = false, dayHeader = false }: { showOwner: boolean; singleCategory?: boolean; dayHeader?: boolean }) {
  const narrow = useMediaQuery(NARROW)
  const columns = transactionColumns(showOwner, !singleCategory)
  const header = dayHeader && <TransactionDayHeaderSkeleton />
  return (
    <SkeletonRegion className={styles.listScroll}>
      {narrow ? (
        <div className={cardStyles.list}>
          {header && <div className={cardStyles.groupHeader}>{header}</div>}
          {SKELETON_ROWS.map((i) => (
            <div key={i} className={`${cardStyles.card} ${styles.skeletonCard}`}>
              <div className={styles.cardRow}>
                {!singleCategory && <Skeleton width={38} height={38} radius={12} />}
                <div className={styles.cardContent}>
                  <div className={styles.cardTop}><Skeleton width={`${50 - (i % 3) * 8}%`} height={12} /><Skeleton width={72} height={12} className={styles.skeletonInset} /></div>
                  <div className={styles.cardBody}><Skeleton width="40%" height={12} /><Skeleton width={64} height={12} className={`${styles.when} ${styles.skeletonInset}`} /></div>
                  <div className={styles.cardThird} />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <table className={tableStyles.table}>
          <thead className={tableStyles.head}>
            <tr>{columns.map((c) => (
              <th key={c.id} className={tableStyles.cell} style={{ width: c.width }}><Skeleton width={36} height="1lh" /></th>
            ))}</tr>
          </thead>
          <tbody>
            {header && <tr><td colSpan={columns.length} className={tableStyles.groupCell}>{header}</td></tr>}
            {SKELETON_ROWS.map((i) => (
              <tr key={i} className={`${tableStyles.row} ${styles.skeletonCard}`}>
                {columns.map((c) => (
                  <td key={c.id} className={tableStyles.cell}>
                    <Skeleton width={c.width ? '70%' : `${60 - (i % 3) * 10}%`} height={12} className={c.align === 'end' ? styles.skeletonEnd : undefined} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SkeletonRegion>
  )
}
