import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../api/errors'
import ConfirmDialog from '../../common/ConfirmDialog'
import Checkbox from '../../common/Checkbox'
import Dialog from '../../common/Dialog'
import MoneyField from '../../common/MoneyField'
import SegmentedControl from '../../common/SegmentedControl'
import Select from '../../common/Select'
import TextField from '../../common/TextField'
import ui from '../../common/ui.module.css'
import YearMonthField from '../../common/YearMonthField'
import { useGroups } from '../../groups/GroupProvider'
import { majorOptions, minorOptions, useCategories } from '../../transactions/categoriesApi'
import listStyles from '../../transactions/TransactionsPage.module.css'
import { CATEGORY_LABEL } from '../analysis/format'
import SaveError from '../inputs/SaveError'
import { seoulYear } from '../TaxYearProvider'
import {
  actionError, isStale, reloadYears, taxApi, usePlanSave,
  type Category, type PaymentMethod, type PlanItem, type PlanItemInput,
} from '../taxApi'
import { blockedReason, itemName, METHOD_LABEL, plannedYearMonth, suggestedCategory } from './planItem'
import styles from './plan.module.css'

const MAX_WON = 9_999_999_999_999
const QUICK = [10_000, 100_000, 500_000, 1_000_000]
const METHODS = (['UNDECIDED', 'CREDIT', 'DEBIT_CASH'] as const).map((id) => ({ id, label: METHOD_LABEL[id] }))

const seoulMonth = (now: Date) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: 'numeric' }).format(now))

/** 고를 수 있는 예정한 달은 한국 시각 이번 달부터 다음 해 12월까지다. 첫 값은 다음 해를 보고 있으면 그해 1월, 아니면 올해의 다음 달이다. */
function monthChoices(year: number, now: Date) {
  const thisYear = seoulYear(now)
  const month = seoulMonth(now)
  const of = (m: number) => `${thisYear}-${String(m).padStart(2, '0')}`
  return { min: of(month), max: `${thisYear + 1}-12`, initial: year > thisYear ? `${thisYear + 1}-01` : of(Math.min(12, month + 1)) }
}

/** 한 해 100건을 넘을 때의 서버 문구(`planItems: …`). 보고 있지 않은 해일 수 있어 화면이 미리 막지 못한다. */
function limitMessage(error: unknown): Record<string, string> | undefined {
  const text = error instanceof ApiError ? /^planItems: (.+)$/.exec(error.message)?.[1] : undefined
  return text ? { VALIDATION_FAILED: `${text}.` } : undefined
}

const isMissingGroup = (error: unknown) => error instanceof ApiError && error.status === 404
  && error.code === 'NOT_FOUND' && error.message === 'group not found'

type Props = { year: number; item: PlanItem | null; onClose: () => void; onRowGone: () => void; onSaved: (saved: PlanItem) => void }

/** 지출계획 항목 추가(item이 null)·수정·삭제. 분류는 거래에서 쓰는 지출 분류만 고른다. onRowGone은 이 창을 연 행이 사라질 때(삭제, 달 변경) 창을 닫기 전에 부른다. */
export default function PlanItemDialog({ year, item, onClose, onRowGone, onSaved }: Props) {
  const formId = useId()
  const client = useQueryClient()
  const groups = useGroups()
  const categories = useCategories()
  const list = (categories.data ?? []).filter((c) => c.type === 'EXPENSE')
  const [{ min, max, initial }] = useState(() => monthChoices(year, new Date()))
  const [major, setMajor] = useState(item?.categoryMajor ?? '')
  const [minor, setMinor] = useState(item?.categoryMinor ?? '')
  const [category, setCategory] = useState<Category>(item?.deductionCategory ?? 'GENERAL')
  const [choosing, setChoosing] = useState(false)
  const [amount, setAmount] = useState<number | null>(item?.amount ?? null)
  const [month, setMonth] = useState(item ? plannedYearMonth(item) : initial)
  const [description, setDescription] = useState(item?.description ?? '')
  const [method, setMethod] = useState<PaymentMethod>(item?.paymentMethod ?? 'UNDECIDED')
  const [shared, setShared] = useState<number[]>(item?.sharedGroupIds ?? [])
  const save = usePlanSave((body: PlanItemInput) => (item
    ? taxApi.savePlanItem(item.id, { ...body, rowVersion: item.rowVersion }) : taxApi.addPlanItem(body)), item?.plannedYear)
  const categoryRef = useRef<HTMLDivElement>(null)
  const saveErrorRef = useRef<HTMLDivElement>(null)
  const groupErrorRef = useRef<HTMLParagraphElement>(null)
  // [바꾸기]를 누르면 그 버튼이 사라지므로 새로 나온 선택지로 포커스를 옮긴다.
  useEffect(() => { if (choosing) categoryRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus() }, [choosing])
  useEffect(() => {
    if (!save.error) return
    const alert = isMissingGroup(save.error) ? groupErrorRef.current : saveErrorRef.current?.querySelector<HTMLElement>('[role="alert"]')
    alert?.scrollIntoView({ block: 'nearest' })
  }, [save.error])
  const blocked = blockedReason(major, minor)
  const [plannedYear, plannedMonth] = month.split('-').map(Number)
  // 2027년 귀속부터는 대중교통 구분이 없다. 고른 값(category)은 남겨 두어 2026년으로 되돌리면 대중교통으로 돌아온다.
  const hasTransit = plannedYear <= 2026
  const noTransit = category === 'TRANSIT' && !hasTransit
  const savedCategory = noTransit ? 'GENERAL' : category
  const categoryItems = (['GENERAL', 'MARKET', 'TRANSIT', 'CULTURE'] as const).filter((id) => id !== 'TRANSIT' || hasTransit)
    .map((id) => ({ id, label: CATEGORY_LABEL[id] }))

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!major || blocked || amount === null) return
    const available = groups.groups
    const selected = available.filter((group) => shared.includes(group.groupId)).map((group) => group.groupId)
    const changed = item && available.some((group) => shared.includes(group.groupId) !== item.sharedGroupIds.includes(group.groupId))
    const sharedGroupIds = !groups.isLoading && !groups.isError && (item ? changed : selected.length > 0)
      ? { sharedGroupIds: selected } : {}
    save.mutate({
      categoryMajor: major, categoryMinor: minor || null, description: description.trim() || null,
      deductionCategory: savedCategory, paymentMethod: method, amount, plannedYear, plannedMonth, ...sharedGroupIds,
    }, {
      onSuccess: (saved) => { if (item && plannedYearMonth(item) !== month) onRowGone(); onSaved(saved); onClose() },
      onError: (error) => { if (isMissingGroup(error)) void client.invalidateQueries({ queryKey: ['groups'], exact: true }) },
    })
  }

  const submit = (
    <button type="submit" form={formId} className={`${ui.button} ${ui.primary} ${ui.cta} ${item ? '' : styles.single}`}
      disabled={save.isPending || blocked !== null || (!major && list.length === 0)}>{item ? '저장' : '추가'}</button>
  )
  return (
    <Dialog title={item ? '지출계획 수정' : '지출계획 추가'} onClose={onClose} closeDisabled={save.isPending} centered
      footer={item ? <div className={ui.confirmActions}><DeleteItem item={item} onDeleted={() => { onRowGone(); onClose() }} />{submit}</div> : submit}>
      <form id={formId} className={ui.stack} onSubmit={onSubmit}>
        {save.error && !isMissingGroup(save.error) && (
          <div ref={saveErrorRef}><SaveError error={save.error} year={year} onReload={onClose} overrides={limitMessage(save.error)} /></div>
        )}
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
              <SegmentedControl label="공제 구분" fullWidth items={categoryItems} selectedKey={savedCategory} onSelectionChange={(id) => setCategory(id as Category)} />
            </div>
          ) : (
            <div className={styles.suggestion}>
              <p>공제 구분: {CATEGORY_LABEL[savedCategory]}{major && category === suggestedCategory(major) && <span className={styles.sub}> (분류에 맞춘 제안)</span>}</p>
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
        <div>
          <YearMonthField label="예정한 달" value={month} onChange={setMonth} minValue={min} maxValue={max} />
          <p role="status" className={`${ui.muted} ${styles.monthNote}`}>{noTransit && '2027년부터는 대중교통 구분이 없어 일반으로 저장해요.'}</p>
        </div>
        <TextField label="내용 (선택)" value={description} onChange={setDescription} maxLength={50} />
        <div className={ui.field}>
          <span aria-hidden="true">결제수단</span>
          <SegmentedControl label="결제수단" fullWidth items={METHODS} selectedKey={method} onSelectionChange={(id) => setMethod(id as PaymentMethod)} />
        </div>
        {(groups.isLoading || groups.isError || groups.groups.length > 0 || isMissingGroup(save.error)) && (
          <div role="group" aria-labelledby={`${formId}-sharing-title`} aria-describedby={`${formId}-sharing-note`} className={`${ui.field} ${styles.sharing}`}>
            <span id={`${formId}-sharing-title`}>그룹에 공유 (선택)</span>
            {isMissingGroup(save.error) && (
              <p ref={groupErrorRef} role="alert" className={ui.alert}>공유할 그룹에서 나왔거나 그룹이 없어졌어요. 저장하지 않았어요. 그룹을 확인한 뒤 다시 저장해 주세요.</p>
            )}
            {groups.isError ? (
              <div className={ui.row}>
                <p role="alert" className={ui.alert}>그룹을 불러오지 못했어요. 지금 {item ? '저장하면 공유 설정은 그대로예요.' : '추가하면 공유하지 않아요.'}</p>
                <button type="button" className={ui.button} onClick={groups.retry}>그룹 다시 시도</button>
              </div>
            ) : groups.isLoading ? <p className={ui.muted}>그룹을 불러오는 중이에요.</p> : groups.groups.length > 0 && (
              <div className={styles.sharingLabels}>
                {groups.groups.map((group) => <Checkbox key={group.groupId} isSelected={shared.includes(group.groupId)}
                  onChange={(checked) => setShared((current) => checked ? [...current, group.groupId] : current.filter((id) => id !== group.groupId))}
                  isDisabled={save.isPending}>{group.name}</Checkbox>)}
              </div>
            )}
            <p id={`${formId}-sharing-note`} className={ui.muted}>그룹 멤버에게 분류, 내용, 금액, 예정한 달, 완료 여부가 보여요. 수정은 나만 할 수 있어요. 그룹에서 보는 화면은 준비 중이에요.</p>
          </div>
        )}
      </form>
    </Dialog>
  )
}

function DeleteItem({ item, onDeleted }: { item: PlanItem; onDeleted: () => void }) {
  const client = useQueryClient()
  const reload = () => reloadYears(client, item.plannedYear)
  const remove = useMutation({
    mutationFn: () => taxApi.deletePlanItem(item.id, item.rowVersion),
    onSuccess: reload,
    onError: (error) => { if (isStale(error)) void reload() },
  })
  return (
    <ConfirmDialog centered triggerLabel="삭제" title="지출계획을 삭제할까요?" description={`${itemName(item)} 계획을 지워요. 복구할 수 없어요.`}
      confirmLabel="삭제" isPending={remove.isPending} error={remove.error ? actionError(remove.error) : null}
      onOpen={() => remove.reset()} onConfirm={(close) => remove.mutate(undefined, { onSuccess: () => { close(); onDeleted() } })} />
  )
}
