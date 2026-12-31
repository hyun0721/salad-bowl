import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { menuLabel } from '../app/menu'
import Icon from '../common/Icon'
import PageHeader from '../common/PageHeader'
import { AmountText, useAmountFormatter } from '../common/AmountMask'
import Skeleton, { SkeletonRegion } from '../common/Skeleton'
import TotalsCards, { TotalsCardsSkeleton } from '../common/TotalsCards'
import ui from '../common/ui.module.css'
import { defaultYearMonth, formatMonthLabel, shiftMonth } from '../common/format'
import { usePageTitle } from '../common/usePageTitle'
import CoverageSection from '../imports/CoverageSection'
import { summarize } from '../transactions/summary'
import { transactionsApi } from '../transactions/transactionsApi'
import RankingCard, { RankingCardSkeleton } from './RankingCard'
import TaxCard from './TaxCard'
import styles from './HomePage.module.css'

type Props = { today?: Date }

function Comparison({ difference }: { difference: number }) {
  const formatWon = useAmountFormatter('EXPENSE')
  return (
    <p className={styles.comparison}>
      {difference === 0 ? '지출이 전월과 같아요.'
        : <AmountText>{`전월보다 ${formatWon(difference)} ${difference > 0 ? '더' : '덜'} 썼어요.`}</AmountText>}
    </p>
  )
}

export default function HomePage({ today: todayProp }: Props) {
  const navigate = useNavigate()
  const title = menuLabel('/')
  usePageTitle(title)
  const [mountedAt] = useState(() => new Date())
  const today = todayProp ?? mountedAt
  const month = defaultYearMonth(today)
  const [params, setParams] = useSearchParams()
  const summaryRef = useRef<HTMLHeadingElement>(null)

  const mine = useQuery({ queryKey: ['transactions', 'mine', month], queryFn: () => transactionsApi.mine({ from: month, to: month }) })
  const previousMonth = shiftMonth(month, -1)
  const before = useQuery({ queryKey: ['transactions', 'mine', previousMonth], queryFn: () => transactionsApi.mine({ from: previousMonth, to: previousMonth }) })
  // 전월 비교는 덧붙는 정보라, 조회에 실패하면 오류를 띄우지 않고 전월 거래가 없을 때처럼 숨긴다.
  const previous = before.isError ? [] : before.data
  const totals = mine.data?.length ? summarize(mine.data) : null
  const monthName = `${Number(month.slice(5))}월`

  return (
    <>
      <PageHeader title={title} />

      {/* 문서 순서는 좁은 화면 순서(요약 → 랭킹 → 소득공제 → 등록 현황)다. 넓은 화면은 두 열이 따로 쌓여, 한쪽 카드의 높이가 다른 쪽에 빈칸을 만들지 않는다. */}
      <div className={styles.twoColumns}>
        <div className={styles.side}>
          <section aria-labelledby="summary-title" className={ui.card}>
            <h2 id="summary-title" ref={summaryRef} tabIndex={-1}>지난달 내 요약 ({formatMonthLabel(month)})</h2>
            {mine.isPending && <SkeletonRegion><TotalsCardsSkeleton embedded /></SkeletonRegion>}
            {mine.isError && (
              <div className={ui.row}>
                <p role="alert" className={ui.alert}>지난달 거래를 불러오지 못했어요.</p>
                <button type="button" className={ui.button} aria-label="요약 다시 시도" onClick={() => void mine.refetch()}><Icon name="refresh-cw" size={18} />다시 시도</button>
              </div>
            )}
            {mine.data?.length === 0 && <>
              <p className={ui.status}>{monthName} 거래를 올리면 요약과 랭킹을 볼 수 있어요.</p>
              <button type="button" className={`${ui.button} ${ui.primary} ${ui.cta} ${styles.upload}`}
                onClick={() => setParams((p) => { p.set('month', month); return p }, { replace: true })}><Icon name="upload" size={18} />{monthName} 거래 올리기</button>
            </>}
            {totals && <>
              <TotalsCards embedded income={totals.income} expense={totals.expense} onSelect={() => navigate('/transactions')} />
              {previous === undefined && <div className={styles.comparison}><Skeleton width="12em" height="1lh" /></div>}
              {previous && previous.length > 0 && <Comparison difference={totals.expense - summarize(previous).expense} />}
            </>}
          </section>

          {(mine.isPending || totals) && (
            mine.data ? <RankingCard month={month} transactions={mine.data} previous={previous} fallbackFocus={summaryRef} /> : <RankingCardSkeleton />
          )}
        </div>

        <div className={styles.main}>
          <TaxCard today={today} />
          <div className={styles.coverage}>
            <CoverageSection today={today} initialMonth={params.get('month')}
              onInitialMonthHandled={() => setParams((p) => { p.delete('month'); return p }, { replace: true })} />
          </div>
        </div>
      </div>
    </>
  )
}
