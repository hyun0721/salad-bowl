import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useAmountText } from '../../common/AmountMask'
import ConfirmDialog from '../../common/ConfirmDialog'
import HelpButton from '../../common/HelpButton'
import Icon from '../../common/Icon'
import ui from '../../common/ui.module.css'
import { actionError, isStale, taxApi, taxKeys, type CardView, type TaxYearView } from '../taxApi'
import { sumAmounts } from './amounts'
import CardStatementDialog from './CardStatementDialog'
import styles from './inputs.module.css'

/** 서버의 연도 기록당 카드 자료 상한(PR 3). 넘으면 서버가 400을 준다. */
const MAX_CARDS = 50

type Props = { view: TaxYearView; defaultAsOfDate: string }

/** 신용·체크 자료 목록. 카드사마다 한 건이다. */
export default function CardStatementList({ view, defaultAsOfDate }: Props) {
  const [editing, setEditing] = useState<CardView | 'new' | null>(null)
  const [deleted, setDeleted] = useState<CardView | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  // 삭제한 행은 연도를 다시 읽은 뒤에 사라진다. 그때 포커스가 갈 곳이 없으므로 섹션 제목으로 옮긴다.
  const removed = deleted !== null && !view.cards.some((card) => card.id === deleted.id)
  useEffect(() => { if (removed) titleRef.current?.focus() }, [removed])
  const full = view.cards.length >= MAX_CARDS
  return (
    <section aria-labelledby="tax-cards-title" className={ui.card}>
      <div className={styles.split}>
        <div className={styles.titleWithHelp}>
          <h2 id="tax-cards-title" ref={titleRef} tabIndex={-1}>신용·체크 자료</h2>
          <HelpButton title="신용·체크 자료">카드사마다 1월 1일부터 기준일까지의 누계를 한 건씩 등록하세요. 같은 카드사명을 다시 등록해도 돼요.</HelpButton>
        </div>
        <button type="button" className={ui.button} aria-label="신용·체크 자료 추가" disabled={full} onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} />추가
        </button>
      </div>
      <p role="status" className={ui.srOnly}>{removed ? `${deleted.issuerName} 자료를 삭제했어요.` : ''}</p>
      {full && <p className={ui.muted}>신용·체크 자료는 연도마다 {MAX_CARDS}건까지 등록할 수 있어요.</p>}
      {view.cards.length === 0 ? (
        <p className={ui.status}>등록한 신용·체크 자료가 없어요.</p>
      ) : (
        <ul className={styles.list}>
          {view.cards.map((card) => <CardRow key={card.id} year={view.taxYear} card={card} onEdit={() => setEditing(card)}
            onDeleted={() => setDeleted(card)} />)}
        </ul>
      )}
      {editing && (
        <CardStatementDialog year={view.taxYear} card={editing === 'new' ? null : editing} defaultAsOfDate={defaultAsOfDate}
          onClose={() => setEditing(null)} />
      )}
    </section>
  )
}

function CardRow({ year, card, onEdit, onDeleted }: { year: number; card: CardView; onEdit: () => void; onDeleted: () => void }) {
  const expense = useAmountText('expense')
  const client = useQueryClient()
  const reload = () => client.invalidateQueries({ queryKey: taxKeys.year(year) })
  // 삭제는 204라 연도를 다시 읽는다. 다른 곳에서 바뀌었어도 새로 불러와 최신 목록을 보인다.
  const remove = useMutation({
    mutationFn: () => taxApi.deleteCard(year, card.id, card.rowVersion),
    onSuccess: async () => {
      await reload()
      // 다시 읽지 못했으면 행이 남아 있다. 나중에 사라질 때 포커스를 빼앗지 않도록 알리지 않는다.
      if (!client.getQueryState(taxKeys.year(year))?.isInvalidated) onDeleted()
    },
    onError: (error) => { if (isStale(error)) void reload() },
  })
  return (
    <li className={styles.split}>
      <div className={styles.rowInfo}>
        <div className={styles.nameWithStatus}>
          <p className={styles.name}>{card.issuerName}</p>
          {card.blankCount === 0 && <span role="img" aria-label="완료" className={styles.completeIcon}><Icon name="circle-check" size={18} /></span>}
        </div>
        {card.blankCount > 0 && <p className={styles.note}>미완료 · 빈 칸 {card.blankCount}개</p>}
        <p className={ui.muted}>기준일 {card.asOfDate} · 합계 {expense(sumAmounts(card.amounts))}{card.memo && ` · ${card.memo}`}</p>
      </div>
      <div className={styles.actions}>
        <button type="button" className={`${ui.button} ${ui.iconButton}`} aria-label={`${card.issuerName} 자료 편집`} onClick={onEdit}><Icon name="pencil" size={18} /></button>
        <ConfirmDialog centered triggerLabel="삭제" triggerIcon="trash" triggerIconOnly triggerAriaLabel={`${card.issuerName} 자료 삭제`}
          title={`${card.issuerName} 자료를 삭제할까요?`} description="이 자료의 금액 8칸이 지워지고 연도 합계표에서 빠져요. 복구할 수 없어요."
          confirmLabel="삭제" isPending={remove.isPending} error={remove.error ? actionError(remove.error) : null}
          onOpen={() => remove.reset()} onConfirm={(close) => remove.mutate(undefined, { onSuccess: close })} />
      </div>
    </li>
  )
}
