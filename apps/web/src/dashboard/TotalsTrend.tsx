import { useId, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AmountText, useAmountFormatter, useAmountMask } from '../common/AmountMask'
import { formatMonthLabel } from '../common/format'
import Icon from '../common/Icon'
import LineChart, { type LineSeries } from '../common/LineChart'
import { SkeletonRegion } from '../common/Skeleton'
import ui from '../common/ui.module.css'
import { NARROW, useMediaQuery } from '../common/useMediaQuery'
import ChartViewToggle from './ChartViewToggle'
import { TrendSkeleton } from './ChartSkeletons'
import { dashboardApi } from './dashboardApi'
import TrendRangePicker from './TrendRangePicker'
import { useTrendRange } from './trendRange'
import styles from './CategoryTrend.module.css'
import pageStyles from './DashboardPage.module.css'

const TITLE = '수입·지출 추이'
const kinds = [
  { id: 'INCOME', label: '수입', tone: 'income' },
  { id: 'EXPENSE', label: '지출', tone: 'expense' },
] as const

export default function TotalsTrend({ groupId, month }: { groupId: number; month: string }) {
  const titleId = useId()
  const compact = useMediaQuery(NARROW)
  const { hidden } = useAmountMask()
  const formatIncome = useAmountFormatter('INCOME')
  const formatExpense = useAmountFormatter('EXPENSE')
  const [view, setView] = useState('chart')
  const [shown, setShown] = useState({ INCOME: true, EXPENSE: true })
  const trendRange = useTrendRange(month)
  const { range, error } = trendRange
  const totals = useQuery({
    queryKey: ['summary', groupId, 'totals', range.from, range.to],
    queryFn: () => dashboardApi.totals(groupId, range.from, range.to),
    enabled: error === null,
    placeholderData: (previous, previousQuery) => previousQuery?.queryKey[1] === groupId ? previous : undefined,
  })
  const { data } = totals
  const series = useMemo(() => {
    // formatWon은 부호를 버리므로 환불이 더 큰 달만 부호를 붙인다. 가린 금액에는 붙이지 않는다.
    const signed = (format: (value: number) => string, masked: boolean) =>
      (value: number) => `${value < 0 && !masked ? '-' : ''}${format(value)}`
    return kinds.map((kind): LineSeries & { id: typeof kind.id } => ({
      ...kind,
      values: (kind.id === 'INCOME' ? data?.incomes : data?.expenses) ?? [],
      formatValue: signed(kind.id === 'INCOME' ? formatIncome : formatExpense, hidden[kind.id]),
    }))
  }, [data, formatIncome, formatExpense, hidden])
  const visible = useMemo(() => series.filter((item) => shown[item.id]), [series, shown])
  const empty = series.every((item) => item.values.every((value) => value === 0))

  return (
    <section aria-labelledby={titleId} className={`${ui.card} ${styles.card}`}>
      <div className={styles.header}><h2 id={titleId}>{TITLE}</h2><ChartViewToggle title={TITLE} table value={view} onChange={setView} /></div>
      <TrendRangePicker value={trendRange} compact={compact} />
      {!error && totals.isPending && <SkeletonRegion><TrendSkeleton compact={compact} chips={2} /></SkeletonRegion>}
      {!error && totals.isError && (
        <div className={pageStyles.feedback}>
          <p role="alert" className={ui.alert}>추이를 불러오지 못했어요.</p>
          <button type="button" className={ui.button} onClick={() => void totals.refetch()}><Icon name="refresh-cw" size={18} />다시 시도</button>
        </div>
      )}
      {!error && data && (
        <div aria-busy={totals.isPlaceholderData || undefined} className={totals.isPlaceholderData ? styles.stale : undefined}>
          {empty ? <p className={ui.status}>이 기간에 수입·지출이 없어요.</p> : view === 'chart' ? <>
            <div className={styles.chips} role="group" aria-label="수입·지출 선택">
              {kinds.map(({ id, label, tone }) => (
                <button key={id} type="button" className={styles.chip} aria-pressed={shown[id]}
                  onClick={() => setShown((current) => ({ ...current, [id]: !current[id] }))}>
                  <span aria-hidden="true" className={`${styles.marker} ${styles.point}`} data-tone={tone}
                    style={{ '--marker-color': `var(--amount-${tone})`, '--marker-style': 'solid' } as React.CSSProperties} />
                  {label}
                </button>
              ))}
            </div>
            {visible.length === 0
              ? <p className={ui.status}>수입·지출을 하나 이상 선택하세요.</p>
              : <LineChart hideValueLabels={visible.some((item) => hidden[item.id])} series={visible} months={data.months} compact={compact} className={styles.chart} />}
          </> : (
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <caption className={styles.srOnly}>월별 수입과 지출</caption>
                <thead><tr><th scope="col">월</th>{series.map((item) => <th scope="col" key={item.id}>{item.label}</th>)}</tr></thead>
                <tbody>{data.months.map((value, index) => (
                  <tr key={value}>
                    <th scope="row">{formatMonthLabel(value)}</th>
                    {series.map((item) => <td key={item.id}><AmountText>{item.formatValue!(item.values[index])}</AmountText></td>)}
                  </tr>
                )).reverse()}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
