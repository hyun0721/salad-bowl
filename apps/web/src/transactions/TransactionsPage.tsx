import TransactionBulkEdit from './TransactionBulkEdit'
import { AmountText, useAmountMask } from '../common/AmountMask'
import SegmentedControl from '../common/SegmentedControl'
import { menuLabel } from '../app/menu'
import PageHeader from '../common/PageHeader'
import SearchField from '../common/SearchField'
import TransactionFilter from './TransactionFilter'
import SortButton from '../common/SortButton'
import Select from '../common/Select'
import { useIsMutating, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import EmptyState from '../common/EmptyState'
import Icon from '../common/Icon'
import { DialogFrame } from '../common/Dialog'
import { hasDialogEntry } from '../common/DialogHistory'
import { NARROW, useMediaQuery, useNarrowWhileOpen } from '../common/useMediaQuery'
import ui from '../common/ui.module.css'
import { defaultYearMonth, formatSignedWon } from '../common/format'
import { useMonthSlide } from '../common/useMonthSlide'
import { usePageTitle } from '../common/usePageTitle'
import { useGroups } from '../groups/GroupProvider'
import { groupsApi } from '../groups/groupsApi'
import ManualTransactionForm, { type AddDraft } from './ManualTransactionForm'
import TransactionList, { TransactionListSkeleton } from './TransactionList'
import TransactionPanel, { type EditDraft } from './TransactionPanel'
import PeriodPicker from './PeriodPicker'
import { periodLabel } from './period'
import { categoryLabel, linkSearch, parseLink, type SpendingCategory, type TransactionLink } from './transactionLink'
import type { MonthRange } from '../dashboard/trendRange'
import panelStyles from './TransactionPanel.module.css'
import styles from './TransactionsPage.module.css'
import { transactionsApi } from './transactionsApi'
import { categoriesApi } from './categoriesApi'
import { DEFAULT_FILTER, DEFAULT_SORT, SORT_OPTIONS, isFilterApplied, readStoredFilter, storeFilter, type TransactionFilterValue, type TransactionSort } from './transactionQuery'

type Scope = 'mine' | 'group'
type Props = { today?: Date }
/** 넓은 화면에서 거래 상세·추가를 띄우는 자리. 좁은 화면은 늘 하단 시트다. */
type DetailView = 'modal' | 'sidebar'

/** 열린 폼의 저장하지 않은 입력. 어떤 폼의 것인지 key로 구분한다. */
type Draft = { key: 'add'; values: AddDraft } | { key: number; values: EditDraft }

const VIEW_STORAGE_KEY = 'saladbowl.transactionDetailView'

function readDetailView(): DetailView {
  try {
    return window.localStorage.getItem(VIEW_STORAGE_KEY) === 'sidebar' ? 'sidebar' : 'modal'
  } catch {
    return 'modal'
  }
}

function rememberDetailView(view: DetailView) {
  try {
    window.localStorage.setItem(VIEW_STORAGE_KEY, view)
  } catch {
    // 저장소를 못 쓰면 이번 화면 동안만 기억한다.
  }
}

function PanelHeader({ title, actions }: { title: string; actions: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // 오른쪽 패널은 모달과 달리 포커스를 가져가지 않으므로 처음 열릴 때 제목으로 포커스를 옮긴다.
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <div className={panelStyles.header}>
      <h2 ref={ref} tabIndex={-1}>{title}</h2>
      {actions}
    </div>
  )
}

/** 주소에 조건이 있으면 대시보드에서 연 목록이다. 메뉴로 다시 들어오면 새로 그려 처음 상태로 돌아간다. */
export default function TransactionsPage({ today }: Props) {
  const [params] = useSearchParams()
  const link = parseLink(params)
  return <TransactionsView key={link ? 'link' : 'menu'} today={today} link={link} />
}

function TransactionsView({ today, link }: Props & { link: TransactionLink | null }) {
  const compact = useMediaQuery(NARROW)
  const title = menuLabel('/transactions')
  usePageTitle(title)
  const { selectedGroupId, isLoading: groupsLoading, isError: groupsError, retry: retryGroups } = useGroups()
  const linked = link !== null
  const [scope, setScope] = useState<Scope>(link?.scope ?? 'mine')
  const [category, setCategory] = useState<SpendingCategory | null>(link?.category ?? null)
  const [period, setPeriod] = useState<MonthRange>(() => {
    if (link) return link.period
    const month = defaultYearMonth(today ?? new Date())
    return { from: month, to: month }
  })
  const { from, to } = period
  const singleMonth = from === to
  // 멤버 선택은 그룹별로 기억한다. 헤더에서 그룹을 바꾸면 이전 그룹의 멤버 id가 남지 않는다.
  const [member, setMember] = useState<{ groupId: number; userId: number } | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<TransactionFilterValue>(() => linked ? DEFAULT_FILTER : readStoredFilter())
  const [sort, setSort] = useState<TransactionSort>(DEFAULT_SORT)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [view, setView] = useState(readDetailView)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set())
  const [bulkOpen, setBulkOpen] = useState(false)
  const selectionButton = useRef<HTMLButtonElement>(null)
  const { hidden: hiddenAmounts } = useAmountMask()

  // 그룹이 없어지면 화면은 '내 거래'로 보이는데, 이미 선택된 것을 눌러도 변경이 없으므로 scope를 맞춰 둔다.
  // 새로고침 직후처럼 그룹 목록이 아직 없을 때는 기다린다.
  const awaitingGroup = scope === 'group' && selectedGroupId === null && (groupsLoading || groupsError)
  if (selectedGroupId === null && scope === 'group' && !awaitingGroup) {
    setScope('mine')
    // 그룹 목록에서 연 내 거래가 내 목록에도 있으면 선택을 해제해야 패널이 닫힌다.
    setSelectedId(null)
  }

  const { search: currentSearch, state: locationState } = useLocation()
  const navigate = useNavigate()
  const nextSearch = linked ? linkSearch({ period, scope, category }) : null
  useEffect(() => {
    // 창이 쌓은 기록은 닫을 때 사라지므로, 닫혀서 원래 기록으로 돌아온 뒤에 맞춘다.
    if (nextSearch === null || nextSearch === currentSearch || hasDialogEntry(locationState)) return
    void navigate({ search: nextSearch }, { replace: true, state: locationState })
  }, [nextSearch, currentSearch, locationState, navigate])

  const groupId = scope === 'group' ? selectedGroupId : null
  const categories = useQuery({
    queryKey: groupId === null ? ['categories'] : ['categories', 'group', groupId],
    queryFn: () => groupId === null ? categoriesApi.list() : categoriesApi.group(groupId),
    staleTime: 5 * 60 * 1000,
    enabled: !awaitingGroup,
  })
  const inGroup = groupId !== null
  const memberId = member !== null && member.groupId === groupId ? member.userId : null
  const list = useQuery({
    queryKey: groupId === null
      ? ['transactions', 'mine', from, to, filter, sort, category]
      : ['transactions', 'group', groupId, from, to, memberId, filter, sort, category],
    queryFn: () => (groupId === null
      ? transactionsApi.mine(period, filter, sort, category)
      : transactionsApi.group(groupId, period, memberId, filter, sort, category)),
    enabled: !awaitingGroup,
  })
  const detail = useQuery({
    queryKey: ['groups', groupId],
    queryFn: () => groupsApi.detail(groupId!),
    enabled: groupId !== null,
  })

  const items = useMemo(() => {
    const keyword = search.trim().normalize('NFC').toLowerCase()
    const all = list.data ?? []
    if (!keyword) return all
    return all.filter((tx) => [tx.description, tx.categoryMajor, tx.categoryMinor, tx.memo ?? '']
      .some((text) => text.normalize('NFC').toLowerCase().includes(keyword)))
  }, [list.data, search])

  const empty = list.data !== undefined && items.length === 0

  const selectionScope = JSON.stringify([selectedGroupId, groupId, from, to, memberId, filter, search, category])
  const [previousScope, setPreviousScope] = useState(selectionScope)
  const [previousItems, setPreviousItems] = useState(items)
  if (previousScope !== selectionScope) {
    setPreviousScope(selectionScope)
    setSelectedIds(new Set())
    setBulkOpen(false)
  }
  if (list.data && previousItems !== items) {
    setPreviousItems(items)
    if (previousScope === selectionScope) {
      const editableIds = new Set(items.filter((tx) => tx.editable).map((tx) => tx.id))
      if ([...selectedIds].some((id) => !editableIds.has(id))) {
        setSelectedIds(new Set([...selectedIds].filter((id) => editableIds.has(id))))
      }
    }
  }
  const selectedItems = (list.data ? items : previousItems).filter((tx) => selectedIds.has(tx.id) && tx.editable)
  const total = selectedItems.some((tx) => hiddenAmounts[tx.type])
    ? '₩ •••••' : formatSignedWon(selectedItems.reduce((sum, tx) => sum + tx.amount, 0))

  // 분류 조건은 원화 지출만 남기므로 그대로 더하면 추이 금액과 같다.
  const conditionTotal = hiddenAmounts.EXPENSE ? '₩ •••••' : formatSignedWon(items.reduce((sum, tx) => sum + tx.amount, 0))

  // 선택한 거래는 현재 목록에서 찾는다. 월·멤버·그룹이 바뀌어 목록에 없으면 패널을 보이지 않는다.
  const selected = list.data?.find((tx) => tx.id === selectedId) ?? null
  // 닫힘 애니메이션 동안 마지막 내용을 유지한다.
  const current = adding ? 'add' : selected
  const [shown, setShown] = useState<'add' | typeof selected>(current)
  if (current !== null && current !== shown) setShown(current)
  // 추가한 거래의 달을 다시 불러오는 동안에도 시트를 유지한다.
  const open = adding || selected !== null || (shown === 'add' && selectedId !== null && list.isFetching)
  const narrow = useNarrowWhileOpen(open)
  const inSidebar = !narrow && view === 'sidebar'
  // 저장 요청 중에 자리를 바꾸면 폼이 다시 그려져 진행 상태와 오류를 잃으므로 전환을 막는다.
  const saving = useIsMutating() > 0
  const shownId = shown === 'add' ? 'add' : shown?.id ?? null

  // 모달↔사이드바 전환으로 폼이 다시 그려져도 입력을 이어 쓰도록 페이지가 보관한다.
  const draft = useRef<Draft | null>(null)
  const saveAddDraft = useCallback((values: AddDraft) => { draft.current = { key: 'add', values } }, [])
  const saveEditDraft = useCallback((values: EditDraft) => {
    if (typeof shownId === 'number') draft.current = { key: shownId, values }
  }, [shownId])

  const listRef = useRef<HTMLElement>(null)
  useMonthSlide(listRef, to)
  const listHeadingRef = useRef<HTMLHeadingElement>(null)
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current === open) return
    wasOpen.current = open
    if (open) return
    draft.current = null
    // 전환 버튼처럼 연 요소가 사라졌으면 RAC가 포커스를 되돌리지 못한다. 그 거래 행, 없으면 목록 제목으로 옮긴다.
    const id = shownId
    requestAnimationFrame(() => {
      const active = document.activeElement
      if (active && active !== document.body && active.isConnected) return
      const row = typeof id === 'number' ? listRef.current?.querySelector<HTMLElement>(`[data-key="${id}"]`) : null
      ;(row ?? listHeadingRef.current)?.focus()
    })
  }, [open, shownId])
  const focusListAfterDelete = useRef(false)
  useEffect(() => {
    // 삭제한 행이 사라진 뒤 목록 제목으로 포커스를 옮긴다.
    if (!focusListAfterDelete.current) return
    focusListAfterDelete.current = false
    listHeadingRef.current?.focus()
  })

  function closePanel() {
    setAdding(false)
    setSelectedId(null)
  }

  function changeSelectionMode(next: boolean) {
    closePanel()
    setSelecting(next)
    setSelectedIds(new Set())
    setBulkOpen(false)
    selectionButton.current?.focus()
    // 모달이 닫히며 사라진 편집 버튼으로 포커스를 복귀시키는 프레임 뒤에 되돌린다.
    requestAnimationFrame(() => selectionButton.current?.focus())
  }

  const searchTag = useCallback((tag: string) => setSearch('#' + tag), [])

  const panelTitle = shown === 'add' ? '거래 추가 (수동)' : shown?.description ?? ''
  const body = shown === 'add' ? (
    <ManualTransactionForm loadDraft={() => (draft.current?.key === 'add' ? draft.current.values : undefined)}
      onDraftChange={saveAddDraft} onDone={(created) => {
      // 조회 기간 밖에 추가한 거래도 목록과 상세 패널에 보이도록 그 달로 옮긴다.
      setAdding(false)
      setScope('mine')
      setCategory(null)
      const month = created.occurredAt.slice(0, 7)
      if (month < from || month > to) setPeriod({ from: month, to: month })
      setSelectedId(created.id)
    }} />
  ) : shown && (
    <TransactionPanel key={shown.id} tx={shown} onDraftChange={saveEditDraft}
      loadDraft={() => (draft.current?.key === shown.id ? draft.current.values : undefined)}
      onDeleted={() => { focusListAfterDelete.current = true; setSelectedId(null) }} />
  )

  function changeView(next: DetailView) {
    setView(next)
    rememberDetailView(next)
  }

  const headerActions = (
    <div className={panelStyles.headerActions}>
      {!narrow && (
        <button type="button" className={`${ui.button} ${panelStyles.iconButton}`}
          aria-label={inSidebar ? '가운데 창으로 보기' : '오른쪽 패널로 보기'} title={inSidebar ? '가운데 창으로 보기' : '오른쪽 패널로 보기'}
          disabled={saving} onClick={() => changeView(inSidebar ? 'modal' : 'sidebar')}>
          <Icon name={inSidebar ? 'panel-center' : 'panel-right'} size={18} />
        </button>
      )}
      <button type="button" className={`${ui.button} ${panelStyles.iconButton} ${ui.ghost}`} aria-label="닫기" onClick={closePanel}><Icon name="x" /></button>
    </div>
  )

  function changeScope(next: Scope) {
    setScope(next)
    setMember(null)
    setSelectedId(null)
  }

  function applyFilter(next: TransactionFilterValue) {
    setFilter(next)
    // 대시보드에서 연 목록의 필터로 메뉴에서 쓰던 필터를 덮어쓰지 않는다.
    if (!linked) storeFilter(next)
    setSelectedId(null)
  }

  function clearCategory() {
    setCategory(null)
    setSelectedId(null)
    listHeadingRef.current?.focus()
  }

  function changePeriod(next: MonthRange) {
    setPeriod(next)
    // 다른 기간으로 이동하면 돌아왔을 때 이전 거래가 다시 열리지 않게 한다.
    setSelectedId(null)
  }

  const selectionAction = (
    <button ref={selectionButton} type="button" className={`${ui.button} ${compact ? ui.iconButton : ''}`}
      aria-label="선택" aria-pressed={selecting} disabled={saving}
      onClick={() => changeSelectionMode(!selecting)}><Icon name="check" />{!compact && '선택'}</button>
  )
  const addAction = (
    <button type="button" className={`${ui.button} ${ui.primary}`} aria-label="거래 추가" disabled={selecting}
      onClick={() => { setAdding(true); setSelectedId(null) }}><Icon name="plus" />추가</button>
  )

  return (
    <div className={`${styles.page} ${selecting ? styles.selecting : ''}`} data-fit-viewport="">
      <PageHeader title={title} action={compact ? undefined : <div className={ui.row}>{selectionAction}{addAction}</div>} />
      <div className={`${ui.row} ${styles.filters}`}>
        <div className={styles.primaryRow}>
          <PeriodPicker value={period} onChange={changePeriod} />
          <SegmentedControl label="범위" items={[{ id: 'mine', label: compact ? '나' : '내 거래', ariaLabel: '내 거래' }, { id: 'group', label: compact ? '그룹' : '그룹 거래', ariaLabel: '그룹 거래', isDisabled: selectedGroupId === null }]}
            selectedKey={scope} onSelectionChange={(id) => changeScope(id as Scope)} />
          {compact && addAction}
        </div>
        {!compact && inGroup && detail.data && (
          <Select label="멤버"
            items={[{ id: 'all', label: '전체' }, ...detail.data.members.map((m) => ({ id: m.userId, label: m.nickname }))]}
            selectedKey={memberId ?? 'all'}
            onSelectionChange={(key) => setMember(key == null || key === 'all' ? null : { groupId, userId: Number(key) })} />
        )}
        {!compact && inGroup && detail.isError && (
          <>
            <p role="alert" className={ui.alert}>멤버 목록을 불러오지 못했어요.</p>
            <button type="button" className={ui.button} onClick={() => void detail.refetch()}><Icon name="refresh-cw" size={18} />멤버 목록 다시 시도</button>
          </>
        )}
        <div className={styles.secondaryRow}>
          {compact && <SearchField label="검색" value={search} onChange={setSearch} placeholder="검색" className={styles.search} />}
          <TransactionFilter member={compact && inGroup ? {
            value: memberId,
            items: detail.data?.members.map((m) => ({ id: m.userId, label: m.nickname })),
            isError: detail.isError,
            onRetry: () => { void detail.refetch() },
            onApply: (id) => setMember(id === null ? null : { groupId, userId: id }),
          } : undefined} categories={categories.data ?? []} value={filter}
            condition={category ? { category, onClear: () => setCategory(null) } : undefined}
            missingCategories={categories.data ? undefined : categories.isError ? { onRetry: () => void categories.refetch() } : 'loading'} onApply={applyFilter} />
          <SortButton options={SORT_OPTIONS} value={sort} defaultValue={DEFAULT_SORT} onApply={setSort} />
          {!compact && <SearchField label="검색" value={search} onChange={setSearch} placeholder="내용·카테고리·메모 검색" className={styles.search} />}
          {compact && selectionAction}
        </div>
      </div>
      {category && <div className={styles.condition}>
        <button type="button" className={styles.conditionChip} aria-label={`${categoryLabel(category)} 조건 지우기`} onClick={clearCategory}>
          <span>{categoryLabel(category)}</span><Icon name="x" size={14} />
        </button>
        {list.data && <span className={styles.conditionTotal}>{items.length.toLocaleString('ko-KR')}건 합계 <strong><AmountText>{conditionTotal}</AmountText></strong></span>}
      </div>}
      {selectedGroupId === null && !awaitingGroup && <p className={ui.muted}>그룹에 속하면 그룹 거래를 볼 수 있어요.</p>}

      {selecting && <div className={styles.selectionBar} role="region" aria-label="거래 선택">
        <span role="status">{selectedIds.size}건 선택 · 합계 <AmountText>{total}</AmountText></span>
        <div className={ui.row}>
          <button type="button" className={ui.button} disabled={saving}
            onClick={() => setSelectedIds(new Set(items.filter((tx) => tx.editable).map((tx) => tx.id)))}>전체 선택</button>
          <button type="button" className={ui.button} disabled={saving || selectedIds.size === 0}
            onClick={() => setSelectedIds(new Set())}>선택 해제</button>
          <button type="button" className={`${ui.button} ${ui.primary}`} disabled={saving || selectedIds.size === 0 || list.isFetching}
            onClick={() => setBulkOpen(true)}>{saving ? '저장 중' : <><Icon name="pencil" size={18} />편집</>}</button>
          <button type="button" className={ui.button} disabled={saving} onClick={() => changeSelectionMode(false)}>취소</button>
        </div>
      </div>}
      {bulkOpen && <TransactionBulkEdit items={selectedItems} groupId={groupId} categories={categories.data ?? []}
        onClose={() => setBulkOpen(false)} onDone={() => changeSelectionMode(false)} />}
      <div className={styles.layout}>
        <section ref={listRef} aria-labelledby="list-title" className={`${ui.card} ${styles.listCard}`}>
          <h2 id="list-title" ref={listHeadingRef} tabIndex={-1} className={styles.visuallyHidden}>거래 목록</h2>
          {groupsError && awaitingGroup ? (
            <div className={ui.row}>
              <p role="alert" className={ui.alert}>그룹을 불러오지 못했어요.</p>
              <button type="button" className={ui.button} onClick={retryGroups}><Icon name="refresh-cw" size={18} />그룹 목록 다시 시도</button>
            </div>
          ) : list.isPending && <TransactionListSkeleton showOwner={inGroup} />}
          {list.isError && (
            <div className={ui.row}>
              <p role="alert" className={ui.alert}>거래를 불러오지 못했어요.</p>
              <button type="button" className={ui.button} onClick={() => void list.refetch()}><Icon name="refresh-cw" size={18} />다시 시도</button>
            </div>
          )}
          {/* 결과가 없어지는 순간을 알리려면 내용보다 알림 영역이 먼저 있어야 한다. */}
          <div role="status" aria-label="조회 결과" className={empty ? styles.emptyState : styles.visuallyHidden}>
            {empty && (list.data.length > 0 ? (
              <EmptyState icon="search" title="검색 결과가 없어요." description={`${periodLabel(period)} ${inGroup ? '그룹' : '내'} 거래${isFilterApplied(filter) || memberId !== null || category ? ' 중 선택한 조건' : ''}에서 찾았어요.`}
                action={<button type="button" className={ui.button} onClick={() => { setSearch(''); listHeadingRef.current?.focus() }}>검색어 지우기</button>} />
            ) : isFilterApplied(filter) || category ? (
              <EmptyState icon="funnel" title="조건에 맞는 거래가 없어요." description={`필터를 초기화하면 ${memberId !== null ? '선택한 멤버의 ' : ''}이 ${singleMonth ? '달' : '기간'} 거래를 모두 볼 수 있어요.`}
                action={<button type="button" className={ui.button} onClick={() => { applyFilter(DEFAULT_FILTER); setCategory(null); listHeadingRef.current?.focus() }}>필터 초기화</button>} />
            ) : (
              <EmptyState icon="receipt" title={`이 ${singleMonth ? '달' : '기간'}에 거래가 없어요.`} description={inGroup ? '멤버가 공개한 거래가 있으면 여기에 보여요.' : '홈에서 엑셀을 올리거나 위의 추가 버튼으로 입력하세요.'}
                action={!inGroup && <Link to="/" className={`${ui.button} ${ui.linkButton}`}>홈으로 가기</Link>} />
            ))}
          </div>
          {items.length > 0 && (
            <TransactionList key={JSON.stringify([groupId, from, to, memberId, search, filter, sort, category])} sort={sort} byMonth={!singleMonth} items={items} showOwner={inGroup} selectedId={selectedId}
              selectedIds={selecting ? selectedIds : undefined} onSelectionChange={setSelectedIds} saving={saving} onTagClick={searchTag}
              onSelect={(id) => { setSelectedId(id); setAdding(false) }} />
          )}
        </section>
        {inSidebar && open && (
          <aside aria-label={shown === 'add' ? '거래 추가' : '거래 상세'} className={`${ui.card} ${styles.panel}`}>
            <PanelHeader key={`header-${shown === 'add' ? 'add' : shown?.id}`} title={panelTitle} actions={headerActions} />
            {body}
          </aside>
        )}
      </div>
      {!inSidebar && shown && (
        <DialogFrame isOpen={open} onOpenChange={(next) => { if (!next) closePanel() }} title={panelTitle} fullHeight
          headerAction={headerActions}>
          {() => body}
        </DialogFrame>
      )}
    </div>
  )
}
