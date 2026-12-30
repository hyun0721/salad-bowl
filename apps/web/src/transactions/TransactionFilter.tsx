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
import { TYPE_LABELS } from './TransactionPanel'
import { DEFAULT_FILTER, TRANSACTION_TYPES, isFilterApplied, type TransactionFilterValue } from './transactionQuery'
import type { TransactionType } from './transactionsApi'

type Props = {
  categories: CategoryOption[]
  value: TransactionFilterValue
  onApply: (next: TransactionFilterValue) => void
  /** 이 창 밖에서 정한 조건. 적용 표시와 초기화에만 함께 넣는다. */
  condition?: { onClear: () => void }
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
  const remaining = candidates.map((c) => ({ major: c.major, count: c.minors.filter((m) => isPicked(excludes, c.major, m.minor)).length, total: c.minors.length }))
  if (remaining.every((c) => c.count === c.total)) return '전체'
  const majors = remaining.filter((c) => c.count > 0)
  const partial = majors.some((c) => c.count < c.total) ? ' · 일부' : ''
  return majors.length === 0 ? '선택 안 함' : majors.length <= 2 ? majors.map((c) => c.major).join(', ') + partial : `${majors.length}/${candidates.length}개${partial}`
}

export default function TransactionFilter({ categories, value, onApply, member, condition }: Props) {
  const [open, setOpen] = useState(false)
  const [draftMember, setDraftMember] = useState(member?.value ?? null)
  const [draft, setDraft] = useState(value)
  const [step, setStep] = useState<TransactionType | null>(null)
  const [expanded, setExpanded] = useState<string[]>([])
  const [error, setError] = useState('')
  const returnType = useRef<TransactionType | null>(null)
  const mobile = useNarrowWhileOpen(open)
  const applied = isFilterApplied(value) || member?.value != null || condition !== undefined

  function toggle(next: boolean) {
    if (next) { setDraftMember(member?.value ?? null); setDraft(value); setStep(null); setError('') }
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
    if (draft.types.length === 0) return setError('거래 종류를 하나 이상 선택하세요.')
    if (draft.types.some((t) => {
      const candidates = categories.filter((c) => c.type === t).flatMap((c) => c.minors.map((m) => isPicked(draft.excludes[t], c.major, m.minor)))
      return candidates.length > 0 && !candidates.some(Boolean)
    })) return setError('카테고리를 하나 이상 선택하세요.')
    member?.onApply(draftMember)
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
                    onChange={(on) => set(keys, on)}>{c.major}</Checkbox>
                  <span className={styles.summary}>{count}/{keys.length}</span>
                  <button type="button" className={`${ui.button} ${ui.iconButton}`} aria-label={`${c.major} 펼치기`} aria-expanded={isOpen}
                    onClick={() => setExpanded(isOpen ? expanded.filter((m) => m !== c.major) : [...expanded, c.major])}>
                    <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} />
                  </button>
                </div>
                {isOpen && (
                  <div className={styles.minors}>
                    {c.minors.map((m) => (
                      <Checkbox key={m.minor} isSelected={selected.has(key(c.major, m.minor))}
                        onChange={(on) => set([key(c.major, m.minor)], on)}>{m.minor || '미분류'}</Checkbox>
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
                    <button key={t} type="button" className={styles.type} aria-pressed={draft.types.includes(t)}
                      onClick={() => toggleType(t)}>{draft.types.includes(t) && <Icon name="check" size={16} />}{TYPE_LABELS[t]}</button>
                  ))}
                </div>
              </div>
              {draft.types.map((t) => {
                const label = `${TYPE_LABELS[t]} 카테고리`
                const text = summary(draft.excludes[t], categories.filter((c) => c.type === t))
                return (
                  <button key={t} type="button" ref={(node) => { if (returnType.current === t && node) { node.focus(); returnType.current = null } }} className={styles.row} aria-label={`${label} ${text}`}
                    onClick={() => { returnType.current = t; setStep(t); setExpanded([]) }}>
                    <span>{label}</span><span className={styles.summary}>{text}</span><Icon name="chevron-right" />
                  </button>
                )
              })}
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
