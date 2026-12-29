import { useIsMutating, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import Dialog from '../common/Dialog'
import FocusFallback from '../common/FocusFallback'
import Icon from '../common/Icon'
import stepper from '../common/Stepper.module.css'
import Skeleton, { SkeletonRegion } from '../common/Skeleton'
import { toast } from '../common/Toast'
import ui from '../common/ui.module.css'
import { currentYearMonth, defaultYearMonth, formatMonthLabel, isYearMonth } from '../common/format'
import CoverageCalendar from './CoverageCalendar'
import calendarStyles from './CoverageCalendar.module.css'
import { coverageApi, type CoverageMonth } from './coverageApi'
import type { ImportResult } from './importsApi'
import MonthDataDialog from './MonthDataDialog'
import UploadForm from './UploadForm'
import UploadHistoryDialog from './UploadHistoryDialog'

type Props = { today: Date; initialMonth?: string | null; onInitialMonthHandled?: () => void }

/** 한 해의 월별 등록 현황. 미등록 월은 업로드 창, 등록된 월은 데이터 관리 창을 연다. initialMonth가 있으면 그 달 창을 연다. */
export default function CoverageSection({ today, initialMonth, onInitialMonthHandled }: Props) {
  const requested = isYearMonth(initialMonth) && initialMonth <= currentYearMonth(today) ? initialMonth : null
  // 1월에는 지난달이 작년이므로, 달력도 지난달이 있는 연도부터 보여준다.
  const [year, setYear] = useState(() => Number((requested ?? defaultYearMonth(today)).slice(0, 4)))
  const [lastRequested, setLastRequested] = useState(requested)
  const [uploadMonth, setUploadMonth] = useState<string | null>(null)
  const [managed, setManaged] = useState<CoverageMonth | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  // 창이 달력을 가리므로 업로드가 끝난 표시(칸 채우기·알림)는 창을 닫을 때 보인다.
  const uploaded = useRef<{ before: Set<string>; count: number } | null>(null)
  const [registeredBefore, setRegisteredBefore] = useState<Set<string>>()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const uploading = useIsMutating({ mutationKey: ['upload'] }) > 0
  const coverage = useQuery({ queryKey: ['coverage', year], queryFn: () => coverageApi.get(year) })

  function changeYear(next: number) {
    setNotice(null)
    setRegisteredBefore(undefined)
    setYear(next)
  }

  // 달력에서 다른 연도를 보던 중에 요청이 오면 그 달의 연도로 옮긴다.
  if (requested !== lastRequested) {
    setLastRequested(requested)
    if (requested) changeYear(Number(requested.slice(0, 4)))
  }

  /** 연도를 직접 옮기면 아직 열지 못한 요청은 버린다. 남겨 두면 나중에 창이 갑자기 열린다. */
  function stepYear(next: number) {
    changeYear(next)
    if (initialMonth) onInitialMonthHandled?.()
  }

  function onUploaded(result: ImportResult) {
    const count = (uploaded.current?.count ?? 0) + result.createdRows + result.updatedRows
    // 한 창에서 여러 번 올려도 첫 업로드 전 상태와 견준다. 이 시점의 목록은 아직 다시 받기 전이다.
    const before = uploaded.current?.before ?? new Set(coverage.data?.map((c) => c.month))
    uploaded.current = { before, count }
  }

  function showUploaded() {
    if (!uploaded.current) return
    const { before, count } = uploaded.current
    uploaded.current = null
    setRegisteredBefore(before)
    if (count > 0) toast(`거래 ${count.toLocaleString('ko-KR')}건을 반영했어요.`, { bowl: true })
  }

  useEffect(() => {
    if (!initialMonth) return
    if (!requested) { onInitialMonthHandled?.(); return }
    // 요청한 달의 연도를 아직 받지 못했으면 기다린다(실패하면 다시 시도가 성공할 때까지).
    if (!coverage.data || year !== Number(requested.slice(0, 4))) return
    const entry = coverage.data.find((c) => c.month === requested)
    if (entry) setManaged(entry)
    else setUploadMonth(requested)
    onInitialMonthHandled?.()
  }, [initialMonth, requested, coverage.data, year, onInitialMonthHandled])

  return (
    <section aria-labelledby="coverage-title" className={ui.card}>
      <div className={ui.pageHeader}>
        <h2 id="coverage-title" ref={titleRef} tabIndex={-1}>월별 등록 현황</h2>
        <div className={ui.row}>
          <div className={stepper.stepper}>
            <button type="button" className={`${ui.button} ${stepper.step}`} aria-label="이전 연도" onClick={() => stepYear(year - 1)}><Icon name="chevron-left" size={18} /></button>
            <span aria-live="polite" className={`${stepper.value} ${stepper.text} ${stepper.year}`}>{year}년</span>
            <button type="button" className={`${ui.button} ${stepper.step}`} aria-label="다음 연도" onClick={() => stepYear(year + 1)}><Icon name="chevron-right" size={18} /></button>
          </div>
          <button type="button" className={`${ui.button} ${ui.iconButton}`} aria-label="업로드 이력" onClick={() => setHistoryOpen(true)}><Icon name="history" /></button>
        </div>
      </div>
      <p className={ui.muted}>거래 일자 기준 · 미등록 월을 누르면 업로드할 수 있어요</p>
      {notice && <p role="status" className={ui.status}>{notice}</p>}
      {coverage.isPending && <SkeletonRegion><ul className={calendarStyles.grid}>
        {Array.from({ length: 12 }, (_, i) => <li key={i} className={`${calendarStyles.cell} ${calendarStyles.future}`}>
          <Skeleton width={28} height="1lh" /><Skeleton width="65%" height="1lh" />
        </li>)}
      </ul></SkeletonRegion>}
      {coverage.isError && (
        <div className={ui.row}>
          <p role="alert" className={ui.alert}>등록 현황을 불러오지 못했어요.</p>
          <button type="button" className={ui.button} onClick={() => void coverage.refetch()}><Icon name="refresh-cw" size={18} />다시 시도</button>
        </div>
      )}
      {coverage.data && (
        <CoverageCalendar year={year} today={today} coverage={coverage.data} registeredBefore={registeredBefore} onPickMissing={(month) => { setNotice(null); setUploadMonth(month) }}
          onPickRegistered={(entry) => { setNotice(null); setManaged(entry) }} />
      )}
      {uploadMonth && (
        <Dialog title={`${formatMonthLabel(uploadMonth)} 데이터 업로드`} onClose={() => { setUploadMonth(null); showUploaded() }} closeDisabled={uploading}>
          <FocusFallback to={titleRef} />
          <p className={ui.status}>뱅크샐러드에서 내려받은 엑셀(.xlsx)을 올려 주세요. 여러 달이 들어 있어도 거래 일자에 맞게 반영돼요.</p>
          <p className={ui.muted}>뱅크샐러드 앱에서 기간을 3개월 이하로 선택해 가계부 엑셀을 내려받아요.</p>
          <p className={ui.muted}>이미 있는 거래는 건너뛰고, 내가 고친 카테고리·메모는 유지돼요.</p>
          <UploadForm onDone={onUploaded} />
        </Dialog>
      )}
      {managed && (
        <MonthDataDialog coverage={managed} onUploaded={onUploaded} onClose={() => { setManaged(null); showUploaded() }}
          onDeleted={(message) => { setManaged(null); setNotice(message) }} />
      )}
      {historyOpen && <UploadHistoryDialog onClose={() => setHistoryOpen(false)} />}
    </section>
  )
}
