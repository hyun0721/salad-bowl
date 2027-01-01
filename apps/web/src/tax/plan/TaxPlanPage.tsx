import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAmountText } from '../../common/AmountMask'
import { formatMonthLabel } from '../../common/format'
import Icon from '../../common/Icon'
import { useGroups } from '../../groups/GroupProvider'
import Skeleton, { SkeletonRegion } from '../../common/Skeleton'
import ui from '../../common/ui.module.css'
import { usePageTitle } from '../../common/usePageTitle'
import analysisStyles from '../analysis/analysis.module.css'
import inputs from '../inputs/inputs.module.css'
import TaxHeader from '../TaxHeader'
import TaxTabs from '../TaxTabs'
import { useTaxYear } from '../TaxYearProvider'
import {
  actionError, isStale, reloadYears, taxApi, usePlanItems, usePlanSave, useTaxAnalysis,
  type PaymentMethod, type PlanItem, type TaxAnalysisView,
} from '../taxApi'
import { asksPaymentMethod, itemName, METHOD_LABEL, plannedYearMonth } from './planItem'
import PlanItemDialog from './PlanItemDialog'
import styles from './plan.module.css'

/** 서버의 회원당 한 해 항목 상한. 완료한 항목도 센다. */
const MAX_ITEMS = 100

/** 소득공제 › 지출계획. 계획은 본인 소유이고, 고른 그룹에 공유할 수 있다. */
export default function TaxPlanPage() {
  usePageTitle('지출계획 · 소득공제')
  const { year, setYear } = useTaxYear()
  const plans = usePlanItems(year)
  const analysis = useTaxAnalysis(year)
  // 알림에서 옮겨 간 해. 그 해의 목록이 그려지면 제목으로 포커스를 옮긴다.
  const jumpedTo = useRef<number | null>(null)
  const takeJump = () => {
    const arrived = jumpedTo.current === year
    jumpedTo.current = null
    return arrived
  }
  return (
    <div className={`${inputs.page} ${analysisStyles.page}`}>
      <TaxHeader note="개인 자료 · 고른 그룹에만 공유돼요" />
      <TaxTabs />
      {plans.isError || analysis.isError ? (
        <div className={inputs.split}>
          <p role="alert" className={ui.alert}>지출계획을 불러오지 못했어요.</p>
          <button type="button" className={ui.button} onClick={() => { void plans.refetch(); void analysis.refetch() }}>
            <Icon name="refresh-cw" size={18} />다시 시도
          </button>
        </div>
      ) : plans.data === undefined || analysis.data === undefined ? (
        <SkeletonRegion label="지출계획 불러오는 중"><Skeleton height={160} radius="var(--radius-md)" /></SkeletonRegion>
      ) : (
        <PlanList key={year} year={year} items={plans.data} analysis={analysis.data} takeJump={takeJump} onJump={(to) => { jumpedTo.current = to; setYear(to) }} />
      )}
    </div>
  )
}

type Completion = { item: PlanItem; paymentMethod?: PaymentMethod }

type ListProps = { year: number; items: PlanItem[]; /** null이면 연도 기록이 없다. */ analysis: TaxAnalysisView | null; takeJump: () => boolean; onJump: (year: number) => void }

function PlanList({ year, items: plans, analysis, takeJump, onJump }: ListProps) {
  const won = useAmountText('expense')
  const groups = useGroups()
  const client = useQueryClient()
  const groupsFetching = useIsFetching({ queryKey: ['groups'], exact: true })
  const refreshedUnknownIds = useRef(new Set<string>())
  const { choices } = useTaxYear()
  const [editing, setEditing] = useState<PlanItem | 'new' | null>(null)
  const [asking, setAsking] = useState<number | null>(null)
  const [lastCompleted, setLastCompleted] = useState<number | null>(null)
  const [movedAway, setMovedAway] = useState<PlanItem | null>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (groups.isLoading || groups.isError || groupsFetching) return
    const known = new Set(groups.groups.map((group) => group.groupId))
    const missing = [...new Set(plans.flatMap((item) => item.sharedGroupIds).filter((id) => !known.has(id)))].sort((a, b) => a - b).join(',')
    if (!missing || refreshedUnknownIds.current.has(missing)) return
    refreshedUnknownIds.current.add(missing)
    void client.invalidateQueries({ queryKey: ['groups'], exact: true })
  }, [client, groups.groups, groups.isLoading, groups.isError, groupsFetching, plans])
  useEffect(() => {
    if (takeJump()) titleRef.current?.focus()
  }, [takeJump])
  const reload = (error: unknown) => {
    if (isStale(error)) void reloadYears(client, year)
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
  const complete = usePlanSave(({ item, paymentMethod }: Completion) =>
    taxApi.completePlanItem(item.id, { paymentMethod, rowVersion: item.rowVersion }))
  const reopen = usePlanSave((item: PlanItem) => taxApi.reopenPlanItem(item.id, item.rowVersion))
  const pending = complete.isPending || reopen.isPending
  const error = complete.error ?? reopen.error

  const overdueIds = analysis?.overduePlanItemIds ?? []
  const overdue = plans.filter((i) => i.completedOn === null && overdueIds.includes(i.id))
  const open = plans.filter((i) => i.completedOn === null && !overdueIds.includes(i.id))
  const months = [...new Set(open.map((i) => i.plannedMonth))].sort((a, b) => a - b)
  const done = plans.filter((i) => i.completedOn !== null)
    .sort((a, b) => a.completedOn!.localeCompare(b.completedOn!) || a.id - b.id)
  // 완료한 날은 하루 단위라, 이 화면에서 방금 체크한 것이 있으면 그것을 최근으로 본다.
  const latest = done.find((i) => i.id === lastCompleted) ?? done.at(-1)
  const full = plans.length >= MAX_ITEMS
  // 다음 해 계획은 아직 쓴 지출이 될 수 없다. choices의 가운데가 올해다.
  const future = year > choices[1]

  function finish(completion: Completion) {
    reopen.reset()
    setMovedAway(null)
    complete.mutate(completion, {
      onSuccess: () => { setAsking(null); setLastCompleted(completion.item.id); toTitle() },
      onError: reload,
    })
  }

  const row = (item: PlanItem) => (
    <PlanRow key={item.id} item={item} groups={groups.isLoading || groups.isError ? null : groups.groups} asking={asking === item.id} disabled={pending || future}
      onCheck={() => (asksPaymentMethod(item, analysis?.deduction ?? null) ? setAsking(item.id) : finish({ item }))}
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
      <div className={movedAway ? `${inputs.split} ${styles.moved}` : ui.srOnly}>
        <p role="status">{movedAway && <span key={`${movedAway.id}:${movedAway.rowVersion}`}>{formatMonthLabel(plannedYearMonth(movedAway))} 계획으로 저장했어요.</span>}</p>
        {movedAway && choices.includes(movedAway.plannedYear) && (
          <button type="button" className={ui.button} onClick={() => onJump(movedAway.plannedYear)}>{movedAway.plannedYear}년 보기</button>
        )}
      </div>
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
      {analysis === null && (
        <div className={`${inputs.split} ${styles.outside}`}>
          <p className={ui.muted}>총급여를 입력하면 예상 공제액과 결제수단 추천을 볼 수 있어요.</p>
          <Link to="/tax/inputs" className={`${ui.button} ${ui.linkButton}`}>입력자료로 가기</Link>
        </div>
      )}
      <div className={`${inputs.split} ${styles.outside}`}>
        <p role="status" className={ui.muted}>{latest && `완료 ${done.length}건 · 최근: ${itemName(latest)}`}</p>
        {latest && (
          <button type="button" className={`${ui.button} ${ui.quiet}`} disabled={pending} aria-label={`${itemName(latest)} 완료 되돌리기`}
            onClick={() => { complete.reset(); setMovedAway(null); reopen.mutate(latest, { onSuccess: toTitle, onError: reload }) }}>되돌리기</button>
        )}
      </div>
      {editing && (
        <PlanItemDialog year={year} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onRowGone={() => { rowGone.current = true; setMovedAway(null) }}
          onSaved={(saved) => setMovedAway(saved.plannedYear === year ? null : saved)} />
      )}
    </>
  )
}

const sum = (items: PlanItem[]) => items.reduce((n, i) => n + i.amount, 0)

type RowProps = {
  item: PlanItem; groups: ReturnType<typeof useGroups>['groups'] | null; asking: boolean; disabled: boolean
  onCheck: () => void; onPay: (method: PaymentMethod) => void; onCancel: () => void; onEdit: () => void
}

function PlanRow({ item, groups, asking, disabled, onCheck, onPay, onCancel, onEdit }: RowProps) {
  const won = useAmountText('expense')
  const name = itemName(item)
  const sharedNames = groups?.filter((group) => item.sharedGroupIds.includes(group.groupId)).map((group) => group.name)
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
          {item.sharedGroupIds.length > 0 && (sharedNames === undefined || sharedNames.length > 0) && (
            <span className={styles.shared}><Icon name="users" size={16} /><span><span className={ui.srOnly}>그룹에 공유: </span>{sharedNames?.join(', ') ?? '그룹에 공유 중'}</span></span>
          )}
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
