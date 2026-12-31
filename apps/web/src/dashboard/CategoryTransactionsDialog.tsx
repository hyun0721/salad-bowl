import { useQuery } from '@tanstack/react-query'
import { useState, type RefObject } from 'react'
import { useNavigate } from 'react-router'
import Icon from '../common/Icon'
import ui from '../common/ui.module.css'
import TransactionsDialog from '../transactions/TransactionsDialog'
import { DEFAULT_SORT, type TransactionSort } from '../transactions/transactionQuery'
import { dashboardApi } from './dashboardApi'

type Props = { groupId: number; month: string; category: string | null; minor?: string | null; fallbackFocus?: RefObject<HTMLElement | null>; onClose: () => void }

export default function CategoryTransactionsDialog({ groupId, month, category, minor, fallbackFocus, onClose }: Props) {
  const navigate = useNavigate()
  const [sort, setSort] = useState<TransactionSort>(DEFAULT_SORT)
  // 닫히는 동안에도 제목과 목록이 비지 않게 마지막 선택을 붙잡아 둔다.
  const [lastSelection, setLastSelection] = useState({ category, minor, month })
  if (category !== null && (lastSelection.category !== category || lastSelection.minor !== minor || lastSelection.month !== month)) {
    setLastSelection({ category, minor, month })
    setSort(DEFAULT_SORT)
  }
  const displayedCategory = category ?? lastSelection.category
  const displayedMinor = category !== null ? minor : lastSelection.minor
  const title = displayedMinor == null ? displayedCategory ?? '' : `${displayedCategory} · ${displayedMinor || '미분류'}`
  const transactions = useQuery({
    queryKey: ['summary', groupId, month, 'transactions', displayedCategory, displayedMinor ?? null, sort],
    queryFn: () => dashboardApi.categoryTransactions(groupId, month, displayedCategory!, displayedMinor ?? undefined, sort),
    enabled: category !== null,
  })
  // 대분류에서 한 단계 들어가는 이동이라 push한다. 뒤로가기로 대분류 화면에 돌아온다.
  const showMinors = () => {
    onClose()
    navigate(`/dashboard/minor?${new URLSearchParams({ month, major: displayedCategory ?? '' })}`, { state: { focusSubcategories: true } })
  }

  return (
    <TransactionsDialog isOpen={category !== null} scope={JSON.stringify([month, displayedCategory, displayedMinor])}
      fallbackFocus={fallbackFocus} title={title} category={displayedCategory} transactions={transactions} sort={sort} onSortChange={setSort} showOwner
      action={displayedMinor == null && (
        <button type="button" className={`${ui.button} ${ui.iconButton}`}
          aria-label={`${displayedCategory} 소분류 보기`} title="소분류 보기" onClick={showMinors}>
          <Icon name="list-tree" />
        </button>
      )} onClose={onClose} />
  )
}
