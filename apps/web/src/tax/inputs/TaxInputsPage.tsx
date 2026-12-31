import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useAmountText } from '../../common/AmountMask'
import EmptyState from '../../common/EmptyState'
import Icon from '../../common/Icon'
import Skeleton, { SkeletonRegion } from '../../common/Skeleton'
import ui from '../../common/ui.module.css'
import { usePageTitle } from '../../common/usePageTitle'
import TaxHeader from '../TaxHeader'
import TaxTabs from '../TaxTabs'
import { useTaxYear } from '../TaxYearProvider'
import { taxApi, taxKeys, useTaxYearView, type TaxYearView } from '../taxApi'
import BasicInfoDialog from './BasicInfoDialog'
import CardStatementList from './CardStatementList'
import CashReceiptSection from './CashReceiptSection'
import DeleteYearDialog from './DeleteYearDialog'
import YearTotalsTable from './YearTotalsTable'
import styles from './inputs.module.css'

/** 소득공제 › 입력자료. 선택 연도의 기록 하나를 보여 주고 고친다. 그룹과 무관하다(useGroups를 쓰지 않는다). */
export default function TaxInputsPage() {
  usePageTitle('입력자료 · 소득공제')
  const { year } = useTaxYear()
  const record = useTaxYearView(year)
  const view = record.data
  // 기록이 없을 때만 만들 때 기억될 현재 적용 세법을 읽는다. 기록이 있으면 기록이 기억한 버전을 쓴다(TAX-66).
  const law = useQuery({ queryKey: taxKeys.currentLaw(year), queryFn: () => taxApi.currentLaw(year), enabled: view === null })
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const lawPending = view ? view.lawVersion === null : view === null && law.isSuccess && law.data === null
  const childTiersApply = (view ? view.lawVersion?.childTiersApply : law.data?.childTiersApply) ?? false
  // 새 자료의 기준일은 이미 넣은 자료의 것으로 미리 채워 기준일 불일치(TAX-27)를 줄인다. 바꿀 수 있다.
  const defaultAsOfDate = view?.cards.at(-1)?.asOfDate ?? view?.cashReceipt?.asOfDate ?? ''

  return (
    <div className={styles.page}>
      <TaxHeader />
      <TaxTabs />
      {record.isPending && (
        <SkeletonRegion label="입력자료 불러오는 중"><Skeleton height={160} radius="var(--radius-md)" /></SkeletonRegion>
      )}
      {record.isError && (
        <div className={styles.split}>
          <p role="alert" className={ui.alert}>입력자료를 불러오지 못했어요.</p>
          <button type="button" className={ui.button} onClick={() => void record.refetch()}><Icon name="refresh-cw" size={18} />다시 시도</button>
        </div>
      )}
      {lawPending && <p className={ui.status}>{year}년 귀속 세법은 준비 중이에요. 자료는 저장되며, 분석은 세법이 등록된 뒤 볼 수 있어요.</p>}
      {view === null && law.isError && <div className={styles.split}>
        <p role="alert" className={ui.alert}>현재 세법을 불러오지 못했어요. 다시 시도해 주세요.</p>
        <button type="button" className={ui.button} onClick={() => void law.refetch()}><Icon name="refresh-cw" size={18} />다시 시도</button>
      </div>}
      {view === null && (
        <section aria-labelledby="tax-empty-title" className={ui.card}>
          <EmptyState icon="calculator" title={<h2 id="tax-empty-title">{year}년 귀속 기록이 없어요</h2>}
            description="기본정보(예상 총급여·근로기간)를 입력하면 이 연도의 기록이 만들어져요."
            action={<button type="button" className={`${ui.button} ${ui.primary}`} disabled={!law.isSuccess} onClick={() => setEditing(true)}>기본정보 입력</button>} />
        </section>
      )}
      {view && (
        <>
          <div className={styles.columns}>
            <div className={styles.column}>
              <BasicInfoCard view={view} onEdit={() => setEditing(true)} />
              <CardStatementList key={view.taxYear} view={view} defaultAsOfDate={defaultAsOfDate} />
              <CashReceiptSection view={view} defaultAsOfDate={defaultAsOfDate} />
            </div>
            <YearTotalsTable view={view} />
          </div>
          <section aria-label="연도 기록 삭제" className={ui.card}>
            <div className={styles.split}>
              <p>이 연도의 기본정보·입력자료·금액을 모두 지워요. 지출계획은 남아요.</p>
              <button type="button" className={`${ui.button} ${ui.quiet}`} onClick={() => setDeleting(true)}>{year}년 기록 삭제</button>
            </div>
          </section>
        </>
      )}
      {editing && view !== undefined && (
        <BasicInfoDialog year={year} view={view} childTiersApply={childTiersApply} onClose={() => setEditing(false)} />
      )}
      {deleting && view && <DeleteYearDialog view={view} onClose={() => setDeleting(false)} />}
    </div>
  )
}

function BasicInfoCard({ view, onEdit }: { view: TaxYearView; onEdit: () => void }) {
  const income = useAmountText('income')
  const fullYear = view.workStartMonth === 1 && view.workEndMonth === 12
  return (
    <section aria-labelledby="tax-basic-title" className={ui.card}>
      <div className={styles.split}>
        <h2 id="tax-basic-title">기본정보</h2>
        <button type="button" className={ui.button} aria-label="기본정보 수정" onClick={onEdit}>수정</button>
      </div>
      <dl className={styles.facts}>
        <dt>예상 총급여</dt>
        <dd className={styles.amount}>{income(view.totalSalary)}</dd>
        <dt>근로기간</dt>
        <dd>{view.workStartMonth}월 ~ {view.workEndMonth}월{!fullYear && <span className={styles.note}>근로기간 확인 필요</span>}</dd>
        {view.lawVersion?.childTiersApply && <><dt>자녀등 수</dt><dd>{view.childCount}명</dd></>}
      </dl>
    </section>
  )
}
