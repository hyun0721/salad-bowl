import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAmountText } from '../../common/AmountMask'
import EmptyState from '../../common/EmptyState'
import Icon from '../../common/Icon'
import Skeleton, { SkeletonRegion } from '../../common/Skeleton'
import ui from '../../common/ui.module.css'
import { usePageTitle } from '../../common/usePageTitle'
import analysisStyles from '../analysis/analysis.module.css'
import inputs from '../inputs/inputs.module.css'
import TaxHeader from '../TaxHeader'
import TaxTabs from '../TaxTabs'
import { useTaxYear } from '../TaxYearProvider'
import {
  actionError, isStale, taxApi, taxKeys, useTaxAnalysis, useTaxSave, useTaxYearView,
  type PaymentMethod, type PlanItem, type TaxAnalysisView, type TaxYearView,
} from '../taxApi'
import { asksPaymentMethod, itemName, METHOD_LABEL } from './planItem'
import PlanItemDialog from './PlanItemDialog'
import styles from './plan.module.css'

/** 서버의 연도 기록당 항목 상한. 완료한 항목도 센다. */
const MAX_ITEMS = 100

/** 소득공제 › 지출계획. 크게 쓸 일만 적고, 체크하면 완료로 보고 목록에서 없앤다. 그룹과 무관하다(useGroups를 쓰지 않는다). */
export default function TaxPlanPage() {
  usePageTitle('지출계획 · 소득공제')
  const { year } = useTaxYear()
  const record = useTaxYearView(year)
  const analysis = useTaxAnalysis(year)
  const view = record.data
  const result = analysis.data
  return (
    <div className={`${inputs.page} ${analysisStyles.page}`}>
      <TaxHeader />
      <TaxTabs />
      {record.isError || analysis.isError ? (
        <div className={inputs.split}>
          <p role="alert" className={ui.alert}>지출계획을 불러오지 못했어요.</p>
          <button type="button" className={ui.button} onClick={() => { void record.refetch(); void analysis.refetch() }}>
            <Icon name="refresh-cw" size={18} />다시 시도
          </button>
        </div>
      ) : view === undefined || result === undefined ? (
        <SkeletonRegion label="지출계획 불러오는 중"><Skeleton height={160} radius="var(--radius-md)" /></SkeletonRegion>
      ) : view === null || result === null ? (
        <section aria-labelledby="tax-plan-empty-title" className={ui.card}>
          <EmptyState icon="calculator" title={<h2 id="tax-plan-empty-title">{year}년 귀속 기록이 없어요</h2>}
            description="입력자료에서 총급여를 먼저 넣으면 지출계획을 적을 수 있어요."
            action={<Link to="/tax/inputs" className={`${ui.button} ${ui.primary} ${ui.linkButton}`}>입력자료로 가기</Link>} />
        </section>
      ) : (
        <PlanList key={year} view={view} analysis={result} />
      )}
    </div>
  )
}

type Completion = { item: PlanItem; paymentMethod?: PaymentMethod }

function PlanList({ view, analysis }: { view: TaxYearView; analysis: TaxAnalysisView }) {
  const won = useAmountText('expense')
  const client = useQueryClient()
  const { choices } = useTaxYear()
  const year = view.taxYear
  const [editing, setEditing] = useState<PlanItem | 'new' | null>(null)
  const [asking, setAsking] = useState<number | null>(null)
  const [lastCompleted, setLastCompleted] = useState<number | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const reload = (error: unknown) => {
    if (!isStale(error)) return
    void client.invalidateQueries({ queryKey: taxKeys.year(year) })
    void client.invalidateQueries({ queryKey: taxKeys.analysis(year) })
  }
  // 체크한 행은 사라지므로 포커스를 목록 제목으로 옮긴다.
  const toTitle = () => titleRef.current?.focus()
  // 창에서 지우거나 달을 바꾸면 창을 연 행이 사라진다. 창이 닫힌 뒤에 옮겨야 창의 포커스 가둠에 막히지 않는다.
  const rowGone = useRef(false)
  useEffect(() => {
    if (editing || !rowGone.current) return
    rowGone.current = false
    titleRef.current?.focus()
  }, [editing])
  const complete = useTaxSave(({ item, paymentMethod }: Completion) =>
    taxApi.completePlanItem(year, item.id, { paymentMethod, rowVersion: item.rowVersion }))
  const reopen = useTaxSave((item: PlanItem) => taxApi.reopenPlanItem(year, item.id, item.rowVersion))
  const pending = complete.isPending || reopen.isPending
  const error = complete.error ?? reopen.error

  const overdue = view.planItems.filter((i) => i.completedOn === null && analysis.overduePlanItemIds.includes(i.id))
  const open = view.planItems.filter((i) => i.completedOn === null && !analysis.overduePlanItemIds.includes(i.id))
  const months = [...new Set(open.map((i) => i.plannedMonth))].sort((a, b) => a - b)
  const done = view.planItems.filter((i) => i.completedOn !== null)
    .sort((a, b) => a.completedOn!.localeCompare(b.completedOn!) || a.id - b.id)
  // 완료한 날은 하루 단위라, 이 화면에서 방금 체크한 것이 있으면 그것을 최근으로 본다.
  const latest = done.find((i) => i.id === lastCompleted) ?? done.at(-1)
  const full = view.planItems.length >= MAX_ITEMS
  // 다음 해 계획은 아직 쓴 지출이 될 수 없다. choices의 가운데가 올해다.
  const future = year > choices[1]

  function finish(completion: Completion) {
    reopen.reset()
    complete.mutate(completion, {
      onSuccess: () => { setAsking(null); setLastCompleted(completion.item.id); toTitle() },
      onError: reload,
    })
  }

  const row = (item: PlanItem) => (
    <PlanRow key={item.id} item={item} asking={asking === item.id} disabled={pending || future}
      onCheck={() => (asksPaymentMethod(item, analysis.deduction) ? setAsking(item.id) : finish({ item }))}
      onPay={(paymentMethod) => finish({ item, paymentMethod })} onCancel={() => setAsking(null)} onEdit={() => setEditing(item)} />
  )

  return (
    <>
      <section aria-labelledby="tax-plan-title" className={ui.card}>
        <div className={inputs.split}>
          <h2 id="tax-plan-title" ref={titleRef} tabIndex={-1}>남은 계획 {open.length}건</h2>
          <button type="button" className={`${ui.button} ${ui.primary}`} aria-label="지출계획 추가" disabled={full} onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} />추가
          </button>
        </div>
        <p className={styles.total}>{won(sum(open))}</p>
        {full && <p className={ui.muted}>지출계획은 완료한 것을 포함해 연도마다 {MAX_ITEMS}건까지 적을 수 있어요.</p>}
        {future && open.length > 0 && <p className={ui.muted}>완료 체크는 {year}년이 되면 할 수 있어요.</p>}
      </section>
      {error && <p role="alert" className={ui.alert}>{actionError(error)}</p>}
      {overdue.length > 0 && (
        <section aria-labelledby="tax-plan-overdue" className={styles.group}>
          <div className={styles.groupHead}><h2 id="tax-plan-overdue" className={styles.warn}>확인이 필요해요</h2><span>예상에서 뺐어요</span></div>
          <ul className={styles.list}>{overdue.map(row)}</ul>
          <p className={`${ui.muted} ${styles.outside}`}>예정한 달이 지났어요. 썼으면 체크하고, 미뤘으면 달을 바꾸세요.</p>
        </section>
      )}
      {months.map((month) => {
        const items = open.filter((i) => i.plannedMonth === month)
        return (
          <section key={month} aria-labelledby={`tax-plan-${month}`} className={styles.group}>
            <div className={styles.groupHead}><h2 id={`tax-plan-${month}`}>{month}월</h2><span>{won(sum(items))}</span></div>
            <ul className={styles.list}>{items.map(row)}</ul>
          </section>
        )
      })}
      {open.length + overdue.length === 0 && <section className={ui.card}><p className={ui.status}>남은 계획이 없어요.</p></section>}
      <div className={`${inputs.split} ${styles.outside}`}>
        <p role="status" className={ui.muted}>{latest && `완료 ${done.length}건 · 최근: ${itemName(latest)}`}</p>
        {latest && (
          <button type="button" className={`${ui.button} ${ui.quiet}`} disabled={pending} aria-label={`${itemName(latest)} 완료 되돌리기`}
            onClick={() => { complete.reset(); reopen.mutate(latest, { onSuccess: toTitle, onError: reload }) }}>되돌리기</button>
        )}
      </div>
      {editing && (
        <PlanItemDialog view={view} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onRowGone={() => { rowGone.current = true }} />
      )}
    </>
  )
}

const sum = (items: PlanItem[]) => items.reduce((n, i) => n + i.amount, 0)

type RowProps = {
  item: PlanItem; asking: boolean; disabled: boolean
  onCheck: () => void; onPay: (method: PaymentMethod) => void; onCancel: () => void; onEdit: () => void
}

function PlanRow({ item, asking, disabled, onCheck, onPay, onCancel, onEdit }: RowProps) {
  const won = useAmountText('expense')
  const name = itemName(item)
  const checkRef = useRef<HTMLButtonElement>(null)
  const askRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (asking) askRef.current?.focus() }, [asking])
  return (
    <li className={styles.row}>
      <button ref={checkRef} type="button" className={`${ui.button} ${ui.iconButton} ${ui.ghost}`} aria-label={`${name} 지출 완료`}
        disabled={disabled} onClick={onCheck}><span className={styles.check} /></button>
      <button type="button" className={styles.edit} onClick={onEdit}>
        <span className={styles.info}>
          <span className={styles.name}>{name}</span>
          <span className={styles.sub}>{item.categoryMajor}{item.categoryMinor && ` › ${item.categoryMinor}`} · {METHOD_LABEL[item.paymentMethod]}</span>
        </span>
        <span className={styles.amount}>{won(item.amount)}</span>
        <span className={ui.srOnly}> 수정</span>
      </button>
      {asking && (
        <div role="group" aria-label={`${name} 결제수단`} className={styles.ask}>
          <span>무엇으로 결제했나요?</span>
          <div className={styles.askButtons}>
            <button ref={askRef} type="button" className={ui.button} disabled={disabled} onClick={() => onPay('CREDIT')}>신용카드</button>
            <button type="button" className={ui.button} disabled={disabled} onClick={() => onPay('DEBIT_CASH')}>체크·현금</button>
            <button type="button" className={`${ui.button} ${ui.quiet}`} onClick={() => { onCancel(); checkRef.current?.focus() }}>취소</button>
          </div>
        </div>
      )}
    </li>
  )
}
