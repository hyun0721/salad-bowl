import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import ConfirmDialog from '../../common/ConfirmDialog'
import Dialog from '../../common/Dialog'
import MoneyField from '../../common/MoneyField'
import SegmentedControl from '../../common/SegmentedControl'
import Select from '../../common/Select'
import TextField from '../../common/TextField'
import ui from '../../common/ui.module.css'
import { majorOptions, minorOptions, useCategories } from '../../transactions/categoriesApi'
import listStyles from '../../transactions/TransactionsPage.module.css'
import { CATEGORY_LABEL } from '../analysis/format'
import SaveError from '../inputs/SaveError'
import { seoulYear, useTaxYear } from '../TaxYearProvider'
import {
  actionError, isStale, taxApi, taxKeys, useTaxSave,
  type Category, type PaymentMethod, type PlanItem, type PlanItemInput, type TaxYearView,
} from '../taxApi'
import { blockedReason, itemName, METHOD_LABEL, suggestedCategory } from './planItem'
import styles from './plan.module.css'

const MAX_WON = 9_999_999_999_999
const QUICK = [10_000, 100_000, 500_000, 1_000_000]
const METHODS = (['UNDECIDED', 'CREDIT', 'DEBIT_CASH'] as const).map((id) => ({ id, label: METHOD_LABEL[id] }))

const seoulMonth = (now: Date) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric' }).format(now))

/** 고를 수 있는 예정한 달. 올해는 이번 달부터이고, 지난해와 다음 해는 모든 달이다. */
function monthChoices(year: number, thisYear: number, now: Date) {
  const current = year === thisYear && seoulYear(now) === thisYear ? seoulMonth(now) : null
  const first = current ?? 1
  return {
    months: Array.from({ length: 13 - first }, (_, i) => first + i),
    initial: current !== null ? Math.min(12, current + 1) : year < thisYear ? 12 : 1,
  }
}

type Props = { view: TaxYearView; item: PlanItem | null; onClose: () => void; onRowGone: () => void }

/** 지출계획 항목 추가(item이 null)·수정·삭제. 분류는 거래에서 쓰는 지출 분류만 고른다. onRowGone은 이 창을 연 행이 사라질 때(삭제, 달 변경) 창을 닫기 전에 부른다. */
export default function PlanItemDialog({ view, item, onClose, onRowGone }: Props) {
  const formId = useId()
  const year = view.taxYear
  const { choices } = useTaxYear()
  const categories = useCategories()
  const list = (categories.data ?? []).filter((c) => c.type === 'EXPENSE')
  const [{ months, initial }] = useState(() => monthChoices(year, choices[1], new Date()))
  const [major, setMajor] = useState(item?.categoryMajor ?? '')
  const [minor, setMinor] = useState(item?.categoryMinor ?? '')
  const [category, setCategory] = useState<Category>(item?.deductionCategory ?? 'GENERAL')
  const [choosing, setChoosing] = useState(false)
  const [amount, setAmount] = useState<number | null>(item?.amount ?? null)
  const [month, setMonth] = useState(item?.plannedMonth ?? initial)
  const [description, setDescription] = useState(item?.description ?? '')
  const [method, setMethod] = useState<PaymentMethod>(item?.paymentMethod ?? 'UNDECIDED')
  const save = useTaxSave((body: PlanItemInput) => (item
    ? taxApi.savePlanItem(year, item.id, { ...body, rowVersion: item.rowVersion }) : taxApi.addPlanItem(year, body)))
  const categoryRef = useRef<HTMLDivElement>(null)
  // [바꾸기]를 누르면 그 버튼이 사라지므로 새로 나온 선택지로 포커스를 옮긴다.
  useEffect(() => { if (choosing) categoryRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus() }, [choosing])
  const blocked = blockedReason(major, minor)
  const monthItems = [...new Set([...months, month])].sort((a, b) => a - b).map((m) => ({ id: m, label: `${year}년 ${m}월` }))
  // 2027년 귀속부터는 대중교통 구분이 없다.
  const categoryItems = (['GENERAL', 'MARKET', 'TRANSIT', 'CULTURE'] as const).filter((id) => id !== 'TRANSIT' || year <= 2026)
    .map((id) => ({ id, label: CATEGORY_LABEL[id] }))

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!major || blocked || amount === null) return
    save.mutate({
      categoryMajor: major, categoryMinor: minor || null, description: description.trim() || null,
      deductionCategory: category, paymentMethod: method, amount, plannedMonth: month,
    }, { onSuccess: () => { if (item && item.plannedMonth !== month) onRowGone(); onClose() } })
  }

  const submit = (
    <button type="submit" form={formId} className={`${ui.button} ${ui.primary} ${ui.cta} ${item ? '' : styles.single}`}
      disabled={save.isPending || blocked !== null || (!major && list.length === 0)}>{item ? '저장' : '추가'}</button>
  )
  return (
    <Dialog title={item ? '지출계획 수정' : '지출계획 추가'} onClose={onClose} closeDisabled={save.isPending} centered
      footer={item ? <div className={ui.confirmActions}><DeleteItem year={year} item={item} onDeleted={() => { onRowGone(); onClose() }} />{submit}</div> : submit}>
      <form id={formId} className={ui.stack} onSubmit={onSubmit}>
        <SaveError error={save.error} year={year} onReload={onClose} />
        <div className={listStyles.categoryFields}>
          <Select variant="field" label="대분류" placeholder="선택" requiredMessage="대분류를 선택하세요." selectedKey={major ? `major:${major}` : null}
            isDisabled={!major && list.length === 0}
            items={[...new Set([major, ...majorOptions(list)])].filter(Boolean).map((value) => ({ id: `major:${value}`, label: value }))}
            onSelectionChange={(key) => {
              const next = String(key ?? '').slice(6)
              if (!next || next === major) return
              setMajor(next); setMinor(''); setCategory(suggestedCategory(next)); setChoosing(false)
            }} />
          <Select variant="field" label="소분류" selectedKey={minor ? `minor:${minor}` : 'none'} isDisabled={!major}
            items={[{ id: 'none', label: '소분류 없음' }, ...[...new Set([minor, ...minorOptions(list, major)])].filter(Boolean).map((value) => ({ id: `minor:${value}`, label: value }))]}
            onSelectionChange={(key) => { if (key != null) setMinor(key === 'none' ? '' : String(key).slice(6)) }} />
        </div>
        {categories.isSuccess && list.length === 0 && <p className={ui.muted}>엑셀을 먼저 업로드하면 분류를 선택할 수 있어요.</p>}
        {categories.isError && (
          <div className={ui.row}>
            <p role="alert" className={ui.alert}>분류를 불러오지 못했어요.</p>
            <button type="button" className={ui.button} onClick={() => void categories.refetch()}>분류 다시 시도</button>
          </div>
        )}
        {blocked ? <p role="alert" className={ui.alert}>{blocked} 적어도 공제액이 늘지 않아 추가하지 않아요.</p>
          : choosing ? (
            <div ref={categoryRef}>
              <SegmentedControl label="공제 구분" fullWidth items={categoryItems} selectedKey={category} onSelectionChange={(id) => setCategory(id as Category)} />
            </div>
          ) : (
            <div className={styles.suggestion}>
              <p>공제 구분: {CATEGORY_LABEL[category]}{major && category === suggestedCategory(major) && <span className={styles.sub}> (분류에 맞춘 제안)</span>}</p>
              <button type="button" className={ui.button} aria-label="공제 구분 바꾸기" onClick={() => setChoosing(true)}>바꾸기</button>
            </div>
          )}
        <MoneyField label="대략 얼마나 쓸까요?" value={amount} onChange={setAmount} isRequired minValue={1} />
        <div className={styles.quick}>
          {QUICK.map((add) => (
            <button key={add} type="button" className={ui.button} aria-label={`${add / 10_000}만원 더하기`}
              onClick={() => setAmount(Math.min(MAX_WON, (amount ?? 0) + add))}>+{add / 10_000}만</button>
          ))}
        </div>
        <Select variant="field" label="예정한 달" items={monthItems} selectedKey={month} onSelectionChange={(key) => { if (key != null) setMonth(Number(key)) }} />
        <TextField label="내용 (선택)" value={description} onChange={setDescription} maxLength={50} />
        <div className={ui.field}>
          <span aria-hidden="true">결제수단</span>
          <SegmentedControl label="결제수단" fullWidth items={METHODS} selectedKey={method} onSelectionChange={(id) => setMethod(id as PaymentMethod)} />
        </div>
      </form>
    </Dialog>
  )
}

function DeleteItem({ year, item, onDeleted }: { year: number; item: PlanItem; onDeleted: () => void }) {
  const client = useQueryClient()
  const reload = () => Promise.all([
    client.invalidateQueries({ queryKey: taxKeys.year(year) }), client.invalidateQueries({ queryKey: taxKeys.analysis(year) }),
  ])
  const remove = useMutation({
    mutationFn: () => taxApi.deletePlanItem(year, item.id, item.rowVersion),
    onSuccess: reload,
    onError: (error) => { if (isStale(error)) void reload() },
  })
  return (
    <ConfirmDialog centered triggerLabel="삭제" title="지출계획을 삭제할까요?" description={`${itemName(item)} 계획을 지워요. 복구할 수 없어요.`}
      confirmLabel="삭제" isPending={remove.isPending} error={remove.error ? actionError(remove.error) : null}
      onOpen={() => remove.reset()} onConfirm={(close) => remove.mutate(undefined, { onSuccess: () => { close(); onDeleted() } })} />
  )
}
