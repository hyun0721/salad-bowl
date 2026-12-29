import type { UseQueryResult } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useAmountText } from '../common/AmountMask'
import CategoryIcon from '../common/CategoryIcon'
import { DialogFrame } from '../common/Dialog'
import FocusFallback from '../common/FocusFallback'
import Icon from '../common/Icon'
import Skeleton from '../common/Skeleton'
import SortButton from '../common/SortButton'
import ui from '../common/ui.module.css'
import TransactionList, { TransactionListSkeleton } from './TransactionList'
import TransactionPanel from './TransactionPanel'
import { DEFAULT_SORT, SORT_OPTIONS, type TransactionSort } from './transactionQuery'
import type { TransactionView } from './transactionsApi'
import styles from './TransactionsDialog.module.css'

type Props = {
  isOpen: boolean
  /** 보여 주는 거래 묶음의 이름표. 바뀌거나 다시 열면 상세가 아니라 목록부터 보인다. */
  scope: string
  title: string
  category: string | null
  transactions: UseQueryResult<TransactionView[]>
  sort: TransactionSort
  onSortChange: (sort: TransactionSort) => void
  showOwner?: boolean
  /** 목록을 볼 때 머리글에 더하는 버튼. */
  action?: ReactNode
  fallbackFocus?: RefObject<HTMLElement | null>
  onClose: () => void
}

/** 한 대분류의 지출 거래 목록과 상세. 조회는 사용처가 맡고, 닫히는 동안에도 마지막 내용을 넘겨준다. */
export default function TransactionsDialog({ isOpen, scope, title, category, transactions, sort, onSortChange, showOwner = false, action, fallbackFocus, onClose }: Props) {
  const formatWon = useAmountText('EXPENSE')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [lastId, setLastId] = useState<number | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const summaryRef = useRef<HTMLParagraphElement>(null)
  const focusId = useRef<number | null>(null)
  const openScope = isOpen ? scope : null
  const [lastScope, setLastScope] = useState(openScope)
  if (lastScope !== openScope) {
    setLastScope(openScope)
    setSelectedId(null)
    setLastId(null)
  }
  const items = transactions.data ?? []
  const selected = items.find((tx) => tx.id === selectedId)
  const total = -items.reduce((sum, tx) => sum + tx.amount, 0)
  useEffect(() => { if (!isOpen) focusId.current = null }, [isOpen])
  useEffect(() => {
    if (selectedId !== null || focusId.current === null || transactions.isFetching) return
    const id = focusId.current
    requestAnimationFrame(() => {
      if (!isOpen || focusId.current !== id) return
      focusId.current = null
      ;(listRef.current?.querySelector<HTMLElement>(`[data-key="${id}"]`) ?? summaryRef.current)?.focus()
    })
  }, [selectedId, isOpen, transactions.data, transactions.isFetching])
  const backToList = () => {
    focusId.current = selectedId
    setSelectedId(null)
  }
  const showTransaction = (id: number) => {
    focusId.current = null
    setSelectedId(id)
    setLastId(id)
  }

  return (
    <DialogFrame isOpen={isOpen} title={selected?.description ?? title} onOpenChange={(open) => { if (!open) onClose() }}
      titleIcon={!selected && <CategoryIcon name={category} />} tinted={!selected && !transactions.isError}
      closeOnOutsideClick wide pinnedHeader headerAction={
        <div className={ui.row}>
          {selected && <button type="button" className={`${ui.button} ${ui.iconButton}`}
            aria-label="거래 목록으로 돌아가기" onClick={backToList}><Icon name="chevron-left" /></button>}
          {!selected && action}
          {!selected && <SortButton options={SORT_OPTIONS} value={sort} defaultValue={DEFAULT_SORT} onApply={(next) => { onSortChange(next); setLastId(null) }} />}
          <button type="button" className={`${ui.button} ${ui.iconButton} ${ui.ghost}`} aria-label="닫기" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
      }>
      {() => (
        <div className={styles.dialogBody}>
          {fallbackFocus && <FocusFallback to={fallbackFocus} />}
          {selected ? <div className={styles.dialogList}>
            <TransactionPanel key={selected.id} tx={selected} onSaved={backToList} onDeleted={backToList} />
          </div> : <>
          {transactions.isPending && <>
            <div className={styles.summary}><Skeleton width={140} height="1lh" /></div>
            <div className={styles.transactionList}>
              <TransactionListSkeleton showOwner={showOwner} singleCategory dayHeader={sort.startsWith('DATE_')} />
            </div>
          </>}
          {transactions.isError && <div className={ui.row}>
            <p role="alert" className={ui.alert}>거래를 불러오지 못했어요.</p>
            <button type="button" className={ui.button} onClick={() => void transactions.refetch()}><Icon name="refresh-cw" size={18} />다시 시도</button>
          </div>}
          {transactions.isSuccess && <>
            <p ref={summaryRef} tabIndex={-1} className={styles.summary}>{items.length}건 · 합계 {formatWon(total)}</p>
            {items.length === 0 ? <p className={ui.status}>거래가 없어요.</p> : (
              <div ref={listRef} className={styles.transactionList} data-dialog-list="">
                <TransactionList key={sort} items={items} showOwner={showOwner} singleCategory sort={sort} selectedId={null} revealId={lastId} onSelect={showTransaction} />
              </div>
            )}
          </>}
          </>}
        </div>
      )}
    </DialogFrame>
  )
}
