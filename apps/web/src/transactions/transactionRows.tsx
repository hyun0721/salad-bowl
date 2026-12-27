import { useCallback } from 'react'
import { extractTags, removeTags } from './memoTags'
import { TransactionAmount, useSpokenTransactionAmount } from '../common/AmountMask'
import type { DataColumn } from '../common/DataTable'
import { formatDateTime } from '../common/format'
import ui from '../common/ui.module.css'
import styles from './TransactionsPage.module.css'
import { TYPE_LABELS } from './TransactionPanel'
import type { TransactionView } from './transactionsApi'

// 대분류 하나만 모아 보는 창은 제목이 대분류라 showMajor=false로 소분류만 보인다.
const category = (tx: TransactionView, showMajor: boolean) =>
  [showMajor ? tx.categoryMajor : null, tx.categoryMinor].filter(Boolean).join(' · ')
const editedBadge = (tx: TransactionView) => tx.edited && <span className={`${ui.badge} ${ui.badgePending}`}>수정됨</span>
const hiddenBadge = (tx: TransactionView) => tx.hidden && <span className={ui.badge}>숨김</span>
function TagChips({ memo, onTagClick }: { memo: string | null; onTagClick?: (tag: string) => void }) {
  return extractTags(memo).map((tag) => onTagClick
    ? <button key={tag} type="button" className={styles.tagChip}
        onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
        onClick={(event) => { event.stopPropagation(); onTagClick(tag) }}>#{tag}</button>
    : <span key={tag} className={styles.tagChip}>#{tag}</span>)
}

/** 거래 목록과 대시보드 거래 창이 같이 쓰는 표 열. */
// oxlint-disable-next-line react/only-export-components
export function transactionColumns(showOwner: boolean, showMajor = true, onTagClick?: (tag: string) => void, timeOnly = false): DataColumn<TransactionView>[] {
  return [
    { id: 'occurredAt', label: timeOnly ? '시각' : '일시', width: '110px', sortValue: (tx) => tx.occurredAt,
      render: (tx) => <span className={styles.when}>{timeOnly ? tx.occurredAt.slice(11, 16) : formatDateTime(tx.occurredAt)}</span> },
    ...(showOwner ? [{ id: 'owner', label: '멤버', width: '100px', render: (tx: TransactionView) => tx.ownerNickname }] : []),
    { id: 'category', label: showMajor ? '카테고리' : '소분류', render: (tx) => <>{category(tx, showMajor)}{editedBadge(tx)}</> },
    { id: 'description', label: '내용', isRowHeader: true, render: (tx) => <>{tx.description}{hiddenBadge(tx)}<TagChips memo={tx.memo} onTagClick={onTagClick} /></> },
    { id: 'paymentMethod', label: '결제수단', width: '110px', render: (tx) => tx.paymentMethod },
    { id: 'amount', label: '금액', width: '120px', align: 'end', sortValue: (tx) => tx.amount,
      render: (tx) => <span className={styles.amount} data-type={tx.type}><TransactionAmount type={tx.type} amount={tx.amount} /></span> },
  ]
}

/** 카드 행의 접근성 이름. 스크린리더는 행 이름만 읽고 넘어가므로 내용과 함께 금액·분류까지 담는다. */
// oxlint-disable-next-line react/only-export-components
export function useTransactionName(showOwner: boolean) {
  const amount = useSpokenTransactionAmount()
  return useCallback((tx: TransactionView) => (
    [tx.description, `${TYPE_LABELS[tx.type]} ${amount(tx.type, tx.amount)}`, category(tx, true), showOwner && tx.ownerNickname].filter(Boolean).join(', ')
  ), [amount, showOwner])
}

/** 좁은 화면의 거래·분류·부가 정보는 항상 세 줄로 표시한다. */
export function TransactionCard({ tx, showOwner, showMajor = true, onTagClick, timeOnly = false }: { tx: TransactionView; showOwner: boolean; showMajor?: boolean; timeOnly?: boolean; onTagClick?: (tag: string) => void }) {
  const tags = extractTags(tx.memo)
  const memo = removeTags(tx.memo, tags).trim()
  return (
    <>
      <div className={styles.cardTop}>
        <span>{tx.description}</span>
        <span className={styles.amount} data-type={tx.type}><TransactionAmount type={tx.type} amount={tx.amount} /></span>
      </div>
      <div className={styles.cardBody}>
        <span className={styles.cardInfo}>{category(tx, showMajor)}</span>
        <span className={styles.when}>{timeOnly ? tx.occurredAt.slice(11, 16) : formatDateTime(tx.occurredAt)}</span>
      </div>
      <div className={styles.cardThird}>
        {(tags.length > 0 || memo) && <div className={styles.cardAnnotations}>
          <TagChips memo={tx.memo} onTagClick={onTagClick} />
          {memo && <span className={styles.cardMemo}><span className={styles.memoLabel}>메모</span>{memo}</span>}
        </div>}
        {(tx.edited || tx.hidden || showOwner) && <div className={styles.cardIdentity}>
          {editedBadge(tx)}{hiddenBadge(tx)}
          {showOwner && <span className={styles.cardOwner}>{tx.ownerNickname}</span>}
        </div>}
      </div>
    </>
  )
}
