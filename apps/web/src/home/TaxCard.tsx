import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { AmountText, useAmountFormatter, useAmountText } from '../common/AmountMask'
import Icon from '../common/Icon'
import Skeleton, { SkeletonRegion } from '../common/Skeleton'
import ui from '../common/ui.module.css'
import tax from '../tax/analysis/analysis.module.css'
import { generalGuide, planGuide } from '../tax/analysis/conclusion'
import { generalCategories } from '../tax/analysis/format'
import { taxApi, taxKeys, useTaxAnalysis, type TaxAnalysisView } from '../tax/taxApi'
import { seoulYear, useTaxYear } from '../tax/TaxYearProvider'
import styles from './TaxCard.module.css'

/** 소득공제 추천 화면(RecommendStep)과 같은 순서로 고른 결론. 비교할 남은 계획이 없으면 현재 기준 추천을 쓴다. */
function conclusionOf({ deduction: d, lawRates, forecast, guide, status }: TaxAnalysisView, won: (amount: number) => string) {
  if (!d || !lawRates) return null
  const plan = forecast && planGuide(forecast, status === 'READY', won)
  if (plan) return { lead: `아직 안 정한 ${generalCategories(d)} 지출은`, ...plan }
  return guide && { lead: `앞으로 ${generalCategories(d)} 지출은`, ...generalGuide(guide, d, lawRates, won) }
}

const day = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`

function Basis({ analysis: { asOfDateMin: min, asOfDateMax: max, estimated }, suffix = '' }: { analysis: TaxAnalysisView; suffix?: string }) {
  if (!min || !max) return <p className={ui.muted}>지출계획만 반영한 예상이에요.</p>
  return (
    <p className={ui.muted}>
      {estimated && <><span className={tax.badge}>추정</span> </>}
      {min === max ? day(min) : `${day(min)} ~ ${day(max)}`} 입력자료 기준{suffix}
    </p>
  )
}

/** 결론 대신 보이는 올해 안내. 세법이 없으면 자료를 넣어도 바로 추천할 수 없으므로 그대로 적는다. */
function nextStep(analysis: TaxAnalysisView | null, year: number, hasLaw: boolean) {
  if (analysis?.status === 'LAW_PENDING') return { text: `${year}년 귀속 세법이 등록되면 추천을 보여드려요. 저장한 자료는 남아요.` }
  if (analysis?.status === 'INCOMPLETE') {
    return {
      text: hasLaw ? `빈 칸 ${analysis.blankCount}개를 채우면 유리한 결제수단을 알려드려요.`
        : `빈 칸 ${analysis.blankCount}개를 채워 두면, ${year}년 귀속 세법이 등록된 뒤 추천을 보여드려요.`,
      action: '입력자료로 가기',
    }
  }
  return {
    text: hasLaw ? '총급여와 쓴 금액을 넣으면 유리한 결제수단을 알려드려요.' : `${year}년 자료를 미리 넣어 두면, 세법이 등록된 뒤 추천을 보여드려요.`,
    action: '입력자료 넣기',
  }
}

type CardProps = { title?: string; year?: number; onOpen?: () => void; children: ReactNode }

function Card({ title = '소득공제 추천', year, onOpen, children }: CardProps) {
  return (
    <section aria-labelledby="home-tax-title" className={`${ui.card} ${styles.card}`}>
      <div className={ui.pageHeader}>
        <div className={styles.title}>
          <h2 id="home-tax-title">{title}</h2>
          {year && <span className={ui.muted}>{year}년</span>}
        </div>
        {onOpen && <Link to="/tax/analysis" onClick={onOpen} className={styles.more}>분석 보기<Icon name="chevron-right" size={16} /></Link>}
      </div>
      {children}
    </section>
  )
}

/** 홈의 소득공제 카드. 올해 추천 결론을 보이고, 새해라 올해 자료가 없으면 지난해 결과와 올해 할 일을 보인다. */
export default function TaxCard({ today }: { today: Date }) {
  const year = seoulYear(today)
  const { setYear } = useTaxYear()
  const won = useAmountFormatter('expense')
  const amount = useAmountText('expense')
  const current = useTaxAnalysis(year)
  const analysis = current.data
  const conclusion = analysis && conclusionOf(analysis, won)
  const starting = analysis === null || (analysis?.status === 'NO_INPUT' && !conclusion)
  const last = useTaxAnalysis(year - 1, starting)
  const law = useQuery({ queryKey: taxKeys.currentLaw(year), queryFn: () => taxApi.currentLaw(year), enabled: analysis === null })
  // 꺼 둔 조회의 지난 실패는 이 카드의 실패가 아니다.
  const needed = [current, ...(starting ? [last] : []), ...(analysis === null ? [law] : [])]

  // 이미 받은 결과가 있으면 뒤에서 다시 읽다 실패해도 그대로 보인다.
  if (needed.some((query) => query.isLoadingError)) {
    return (
      <Card>
        <div className={ui.row}>
          <p role="alert" className={ui.alert}>소득공제 추천을 불러오지 못했어요.</p>
          <button type="button" className={ui.button} aria-label="소득공제 다시 시도"
            onClick={() => needed.forEach((query) => { if (query.isLoadingError) void query.refetch() })}><Icon name="refresh-cw" size={18} />다시 시도</button>
        </div>
      </Card>
    )
  }
  if (analysis === undefined || needed.some((query) => query.isPending)) {
    return <Card><SkeletonRegion><Skeleton height={112} radius="var(--radius-sm)" /></SkeletonRegion></Card>
  }
  if (analysis && conclusion) {
    return (
      <Card year={year} onOpen={() => setYear(year)}>
        <div className={tax.conclusion}>
          <p>{conclusion.lead}</p>
          <p className={tax.big}>{conclusion.method}</p>
          {conclusion.note && <p className={tax.sub}><AmountText>{conclusion.note}</AmountText></p>}
        </div>
        <Basis analysis={analysis} />
      </Card>
    )
  }

  const { text, action } = nextStep(analysis, year, analysis ? analysis.law !== null : law.data !== null)
  const next = (
    <div className={styles.next}>
      <p>{text}</p>
      {action && <Link to="/tax/inputs" onClick={() => setYear(year)} className={`${ui.button} ${ui.primary} ${ui.linkButton}`}>{action}</Link>}
    </div>
  )
  const result = starting && last.data?.status === 'READY' ? last.data : null
  if (!result?.deduction) return <Card year={year}>{next}</Card>
  return (
    <Card title="소득공제 결과" year={year - 1} onOpen={() => setYear(year - 1)}>
      <div className={styles.result}>
        <p className={tax.big}>{amount(result.deduction.amount)}</p>
        <Basis analysis={result} suffix=" · 환급액이 아니에요" />
      </div>
      {next}
    </Card>
  )
}
