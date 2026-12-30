import { useRef, useState } from 'react'
import { Button, DialogTrigger } from 'react-aria-components'
import Select from '../common/Select'
import Checkbox from '../common/Checkbox'
import Icon from '../common/Icon'
import { ResponsiveOverlay } from '../common/ResponsiveOverlay'
import { useNarrowWhileOpen } from '../common/useMediaQuery'
import ui from '../common/ui.module.css'
import optionStyles from '../common/OptionButton.module.css'
import styles from './TransactionFilter.module.css'
import type { CategoryOption } from './categoriesApi'
import { categoryLabel, type SpendingCategory } from './transactionLink'
import { TYPE_LABELS } from './TransactionPanel'
import { DEFAULT_FILTER, TRANSACTION_TYPES, isFilterApplied, type TransactionFilterValue } from './transactionQuery'
import type { TransactionType } from './transactionsApi'

type Props = {
  categories: CategoryOption[]
  value: TransactionFilterValue
  onApply: (next: TransactionFilterValue) => void
  /** 대시보드에서 넘어온 지출 분류. 그 분류만 고른 상태로 열고, 선택을 바꿔 적용하면 조건 대신 바꾼 선택을 쓴다. */
  condition?: { category: SpendingCategory; onClear: () => void }
  /** 카테고리 목록이 아직 없는 이유. 조건이 있으면 선택을 정확히 보일 수 없어 목록이 올 때까지 바꾸지 못하게 한다. */
  missingCategories?: 'loading' | { onRetry: () => void }
  member?: {
    value: number | null
    items?: { id: number; label: string }[]
    isError: boolean
    onRetry: () => void
    onApply: (id: number | null) => void
  }
}
type Excludes = string[] | undefined

const focusButton = (node: HTMLButtonElement | null) => { node?.focus() }
const key = (major: string, minor: string) => `${major}\t${minor}`
/** 추이와 같이 빈 분류를 '미분류'로 센다. */
const label = (name: string) => name.trim() ? name : '미분류'
const isPicked = (excludes: Excludes, major: string, minor: string) => !excludes?.includes(major) && !excludes?.includes(key(major, minor))

/** 현재 후보의 제외값만 압축하고 다른 범위의 제외값은 보존한다. */
function compact(majors: CategoryOption[], selected: Set<string>, excludes: Excludes): string[] {
  const absent = (excludes ?? []).filter((item) => !majors.some((c) => item === c.major || c.minors.some((m) => item === key(c.major, m.minor))))
  return [...absent, ...majors.flatMap((c) => {
    const keys = c.minors.map((m) => key(c.major, m.minor)).filter((k) => !selected.has(k))
    return keys.length > 0 && keys.length === c.minors.length ? [c.major] : keys
  })]
}

function summary(excludes: Excludes, candidates: CategoryOption[]): string {
  const remaining = candidates.map((c) => ({ major: label(c.major), count: c.minors.filter((m) => isPicked(excludes, c.major, m.minor)).length, total: c.minors.length }))
  if (remaining.every((c) => c.count === c.total)) return '전체'
  const majors = remaining.filter((c) => c.count > 0)
  const partial = majors.some((c) => c.count < c.total) ? ' · 일부' : ''
  return majors.length === 0 ? '선택 안 함' : majors.length <= 2 ? majors.map((c) => c.major).join(', ') + partial : `${majors.length}/${candidates.length}개${partial}`
}

/** 조건의 분류가 후보에 없으면(다른 범위의 분류 등) 그 분류를 더해 선택 상태를 보인다. */
function withCondition(categories: CategoryOption[], { major, minor }: SpendingCategory): CategoryOption[] {
  const matched = categories.filter((c) => c.type === 'EXPENSE' && label(c.major) === major)
  if (matched.some((c) => minor === null || c.minors.some((m) => label(m.minor) === minor))) return categories
  const missing = { minor: minor ?? '', count: 0 }
  return matched.length > 0
    ? categories.map((c) => c === matched[0] ? { ...c, minors: [...c.minors, missing] } : c)
    : [...categories, { type: 'EXPENSE', major, count: 0, minors: [missing] }]
}

function conditionFilter(categories: CategoryOption[], { major, minor }: SpendingCategory): TransactionFilterValue {
  const majors = categories.filter((c) => c.type === 'EXPENSE')
  const picked = majors.filter((c) => label(c.major) === major)
    .flatMap((c) => c.minors.filter((m) => minor === null || label(m.minor) === minor).map((m) => key(c.major, m.minor)))
  return { types: ['EXPENSE'], excludes: { EXPENSE: compact(majors, new Set(picked), []) } }
}

/** 켜진 종류의 제외값만 순서와 관계없이 비교한다. */
function sameSelection(a: TransactionFilterValue, b: TransactionFilterValue): boolean {
  const text = ({ types, excludes }: TransactionFilterValue) => JSON.stringify(types.map((t) => [t, [...(excludes[t] ?? [])].sort()]))
  return text(a) === text(b)
}

export default function TransactionFilter({ categories: options, value, onApply, member, condition, missingCategories }: Props) {
  const [open, setOpen] = useState(false)
  const [draftMember, setDraftMember] = useState(member?.value ?? null)
  // 고치기 전에는 null이다. 창을 연 뒤에 카테고리 목록이 와도 조건에 맞는 선택을 보인다.
  const [edited, setDraft] = useState<TransactionFilterValue | null>(null)
  const [step, setStep] = useState<TransactionType | null>(null)
  const [expanded, setExpanded] = useState<string[]>([])
  const [error, setError] = useState('')
  const returnType = useRef<TransactionType | null>(null)
  const mobile = useNarrowWhileOpen(open)
  const unavailable = condition !== undefined && missingCategories !== undefined
  const categories = condition && !unavailable ? withCondition(options, condition.category) : options
  const initial = condition ? conditionFilter(categories, condition.category) : value
  const draft = edited ?? initial
  const keepsCondition = condition !== undefined && sameSelection(draft, initial)
  // 연 채로 목록이 사라지면(그룹이 바뀐 경우) 이전 목록으로 고치던 선택을 버린다.
  if (unavailable && (edited !== null || step !== null)) { setDraft(null); setStep(null) }
  const applied = isFilterApplied(value) || member?.value != null || condition !== undefined

  function toggle(next: boolean) {
    if (next) { setDraftMember(member?.value ?? null); setDraft(null); setStep(null); setError('') }
    setOpen(next)
  }
  function setExcludes(type: TransactionType, excludes: string[]) {
    setDraft({ ...draft, excludes: { ...draft.excludes, [type]: excludes } })
  }
  function toggleType(type: TransactionType) {
    const types = draft.types.includes(type) ? draft.types.filter((t) => t !== type) : TRANSACTION_TYPES.filter((t) => t === type || draft.types.includes(t))
    setDraft({ ...draft, types })
  }
  function apply() {
    if (keepsCondition) {
      member?.onApply(draftMember)
      return setOpen(false)
    }
    if (draft.types.length === 0) return setError('거래 종류를 하나 이상 선택하세요.')
    // 고치지 않은 값은 지금 후보에 없는 분류만 골랐더라도 다시 적용할 수 있다.
    if (edited !== null && draft.types.some((t) => {
      const candidates = categories.filter((c) => c.type === t).flatMap((c) => c.minors.map((m) => isPicked(draft.excludes[t], c.major, m.minor)))
      return candidates.length > 0 && !candidates.some(Boolean)
    })) return setError('카테고리를 하나 이상 선택하세요.')
    member?.onApply(draftMember)
    condition?.onClear()
    onApply(draft)
    setOpen(false)
  }

  function categoryStep(type: TransactionType) {
    const majors = categories.filter((c) => c.type === type)
    const excludes = draft.excludes[type]
    const selected = new Set(majors.flatMap((c) => c.minors.filter((m) => isPicked(excludes, c.major, m.minor)).map((m) => key(c.major, m.minor))))
    const total = majors.reduce((sum, c) => sum + c.minors.length, 0)
    function set(keys: string[], on: boolean) {
      keys.forEach((k) => (on ? selected.add(k) : selected.delete(k)))
      setExcludes(type, compact(majors, selected, excludes))
    }
    return (
      <>
        <button type="button" ref={focusButton} className={`${ui.button} ${styles.back}`} onClick={() => setStep(null)}>
          <Icon name="chevron-left" />{TYPE_LABELS[type]} 카테고리
        </button>
        <Checkbox isSelected={selected.size === total} isIndeterminate={selected.size > 0 && selected.size < total}
          onChange={(on) => set(majors.flatMap((c) => c.minors.map((m) => key(c.major, m.minor))), on)}>모든 카테고리</Checkbox>
        <div className={styles.list}>
          {majors.map((c) => {
            const keys = c.minors.map((m) => key(c.major, m.minor))
            const count = keys.filter((k) => selected.has(k)).length
            const isOpen = expanded.includes(c.major)
            return (
              <div key={c.major}>
                <div className={styles.major}>
                  <Checkbox isSelected={count === keys.length} isIndeterminate={count > 0 && count < keys.length}
                    onChange={(on) => set(keys, on)}>{label(c.major)}</Checkbox>
                  <span className={styles.summary}>{count}/{keys.length}</span>
                  <button type="button" className={`${ui.button} ${ui.iconButton}`} aria-label={`${label(c.major)} 펼치기`} aria-expanded={isOpen}
                    onClick={() => setExpanded(isOpen ? expanded.filter((m) => m !== c.major) : [...expanded, c.major])}>
                    <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} />
                  </button>
                </div>
                {isOpen && (
                  <div className={styles.minors}>
                    {c.minors.map((m) => (
                      <Checkbox key={m.minor} isSelected={selected.has(key(c.major, m.minor))}
                        onChange={(on) => set([key(c.major, m.minor)], on)}>{label(m.minor)}</Checkbox>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className={`${optionStyles.actions} ${optionStyles.ctaActions}`}>
          <button type="button" className={`${ui.button} ${ui.primary} ${ui.cta}`} onClick={() => setStep(null)}>확인</button>
        </div>
      </>
    )
  }

  return (
    <DialogTrigger isOpen={open} onOpenChange={toggle}>
      <Button type="button" className={`${ui.button} ${ui.iconButton} ${optionStyles.trigger} ${applied ? optionStyles.applied : ''}`}
        data-applied={applied || undefined} aria-label={applied ? '필터, 적용됨' : '필터'}>
        <Icon name={applied ? 'funnel-filled' : 'funnel'} />
      </Button>
      <ResponsiveOverlay mobile={mobile} title="내역 필터" closeButton>
        <div className={optionStyles.panel}>
          {step ? categoryStep(step) : (
            <>
              {member?.items && <Select label="멤버" variant="field"
                items={[{ id: 'all', label: '전체' }, ...member.items]} selectedKey={draftMember ?? 'all'}
                onSelectionChange={(key) => setDraftMember(key == null || key === 'all' ? null : Number(key))} />}
              {member?.isError && <>
                <p role="alert" className={ui.alert}>멤버 목록을 불러오지 못했어요.</p>
                <button type="button" className={ui.button} onClick={member.onRetry}><Icon name="refresh-cw" size={18} />멤버 목록 다시 시도</button>
              </>}
              <div className={optionStyles.group}>
                <span className={optionStyles.legend}>거래 종류</span>
                <div className={styles.types}>
                  {TRANSACTION_TYPES.map((t) => (
                    <button key={t} type="button" className={styles.type} aria-pressed={draft.types.includes(t)} disabled={unavailable}
                      onClick={() => toggleType(t)}>{draft.types.includes(t) && <Icon name="check" size={16} />}{TYPE_LABELS[t]}</button>
                  ))}
                </div>
              </div>
              {draft.types.map((t) => {
                const title = `${TYPE_LABELS[t]} 카테고리`
                const text = keepsCondition ? categoryLabel(condition.category) : summary(draft.excludes[t], categories.filter((c) => c.type === t))
                return (
                  <button key={t} type="button" ref={(node) => { if (returnType.current === t && node) { node.focus(); returnType.current = null } }} className={styles.row} aria-label={`${title} ${text}`} disabled={unavailable}
                    onClick={() => { returnType.current = t; setStep(t); setExpanded([]) }}>
                    <span>{title}</span><span className={styles.summary}>{text}</span><Icon name="chevron-right" />
                  </button>
                )
              })}
              {unavailable && (missingCategories !== 'loading' ? <>
                <p role="alert" className={ui.alert}>카테고리 목록을 불러오지 못했어요.</p>
                <button type="button" className={ui.button} onClick={missingCategories.onRetry}><Icon name="refresh-cw" size={18} />카테고리 목록 다시 시도</button>
              </> : <p role="status" className={ui.muted}>카테고리 목록을 불러오는 중이에요.</p>)}
              {error && <p role="alert" className={ui.alert}>{error}</p>}
              <div className={`${optionStyles.actions} ${optionStyles.ctaActions}`}>
                {/* 초기화는 바로 반영해 저장한 필터도 지운다. */}
                <button type="button" className={ui.button} onClick={() => { setDraft(DEFAULT_FILTER); setDraftMember(null); setError(''); member?.onApply(null); condition?.onClear(); onApply(DEFAULT_FILTER) }}>초기화</button>
                <button type="button" className={`${ui.button} ${ui.primary} ${ui.cta}`} onClick={apply}>적용</button>
              </div>
            </>
          )}
        </div>
      </ResponsiveOverlay>
    </DialogTrigger>
  )
}
