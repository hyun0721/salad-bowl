import { useQuery } from '@tanstack/react-query'
import { useState, type RefObject } from 'react'
import { DialogFrame } from '../common/Dialog'
import FocusFallback from '../common/FocusFallback'
import Icon from '../common/Icon'
import ui from '../common/ui.module.css'
import TransactionPanel from '../transactions/TransactionPanel'
import TransactionsDialog from '../transactions/TransactionsDialog'
import { DEFAULT_FILTER, DEFAULT_SORT, type TransactionSort } from '../transactions/transactionQuery'
import { transactionsApi, type TransactionView } from '../transactions/transactionsApi'
import { expensesOf } from './ranking'

type CategoryProps = { month: string; category: string | null; fallbackFocus: RefObject<HTMLElement | null>; onClose: () => void }

/** 내 지난달 거래 가운데 한 대분류의 지출. 기본 정렬은 홈이 이미 받은 목록을 그대로 쓴다. */
export function MyCategoryDialog({ month, category, fallbackFocus, onClose }: CategoryProps) {
  const [sort, setSort] = useState<TransactionSort>(DEFAULT_SORT)
  // 닫히는 동안에도 제목과 목록이 비지 않게 마지막 분류를 붙잡아 둔다.
  const [shown, setShown] = useState(category)
  if (category !== null && category !== shown) {
    setShown(category)
    setSort(DEFAULT_SORT)
  }
  const transactions = useQuery({
    queryKey: ['transactions', 'mine', month, ...(sort === DEFAULT_SORT ? [] : [DEFAULT_FILTER, sort])],
    queryFn: () => transactionsApi.mine({ from: month, to: month }, DEFAULT_FILTER, sort),
    select: (txs) => expensesOf(txs, shown ?? ''),
    enabled: category !== null,
    // 받은 목록을 창을 열 때 다시 조회하지 않는다. 저장·삭제·업로드는 무효화로 갱신한다.
    staleTime: sort === DEFAULT_SORT ? Infinity : 0,
  })
  return (
    <TransactionsDialog isOpen={category !== null} scope={JSON.stringify([month, shown])} title={shown ?? ''} category={shown}
      transactions={transactions} sort={sort} onSortChange={setSort} fallbackFocus={fallbackFocus} onClose={onClose} />
  )
}

type DetailProps = { tx: TransactionView | null; fallbackFocus: RefObject<HTMLElement | null>; onClose: () => void }

export function TransactionDetailDialog({ tx, fallbackFocus, onClose }: DetailProps) {
  // 닫히거나 삭제되는 동안에도 마지막 내용을 유지한다.
  const [shown, setShown] = useState(tx)
  if (tx !== null && tx !== shown) setShown(tx)
  return (
    <DialogFrame isOpen={tx !== null} title={shown?.description ?? ''} fullHeight onOpenChange={(open) => { if (!open) onClose() }}
      headerAction={<button type="button" className={`${ui.button} ${ui.iconButton} ${ui.ghost}`} aria-label="닫기" onClick={onClose}><Icon name="x" /></button>}>
      {() => shown && <>
        <FocusFallback to={fallbackFocus} />
        <TransactionPanel key={shown.id} tx={shown} onDeleted={onClose} />
      </>}
    </DialogFrame>
  )
}
