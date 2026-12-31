import { useMemo } from 'react'
import { EChart } from './EChart'
import { useChartTheme, type ChartTheme } from './chartTheme'
import type { ChartOption } from './echarts'
import { formatMonthLabel, formatWon } from './format'

// styleIndex: 일부만 보여 줄 때도 색이 바뀌지 않도록 전체 목록에서의 순번을 넘긴다. 없으면 배열 순번.
// tone: 수입·지출 선. 금액 색과 정해진 점 모양을 쓰고 선 끝에 이름을 붙인다. formatValue는 이 선의 말풍선 금액에만 쓴다.
export type LineSeries = { id: string; label: string; values: number[]; styleIndex?: number; tone?: 'income' | 'expense'; formatValue?: (value: number) => string }
type Props = { series: LineSeries[]; months: string[]; compact?: boolean; className?: string; formatValue?: (value: number) => string; hideValueLabels?: boolean }

// oxlint-disable-next-line react/only-export-components
export function lineStyleFor(index: number): { slot: number; dash: 'solid' | 'dashed' | 'dotted' } {
  return { slot: (index % 8) + 1, dash: (['solid', 'dashed', 'dotted'] as const)[Math.min(Math.floor(index / 8), 2)] }
}

// oxlint-disable-next-line react/only-export-components
export function monthLabels(months: string[]): string[] {
  const crossesYear = months.some((month) => month.slice(0, 4) !== months[0].slice(0, 4))
  return months.map((month, index) => {
    const [year, m] = month.split('-')
    return Number(m) === 1 || (index === 0 && crossesYear) ? `${year}.${Number(m)}` : `${Number(m)}월`
  })
}

// oxlint-disable-next-line react/only-export-components
export function compactWon(value: number): string {
  const amount = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (amount < 10000) return value.toLocaleString('ko-KR')
  if (amount < 100000) return `${sign}${Number((amount / 10000).toFixed(1))}만`
  return `${sign}${Math.round(amount / 10000)}만`
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** 두 선의 끝 값이 비슷하면 이름 하나를 한 줄(14px) 옮긴다. 위쪽 절반에서는 작은 값을 내리고, 아래쪽 절반에서는 큰 값을 올려 차트 위 끝과 가로축 글자를 피한다. */
function endLabelShift(series: LineSeries[], index: number): number {
  if (series.length < 2) return 0
  const values = series.flatMap((item) => item.values)
  const min = Math.min(0, ...values)
  const span = Math.max(0, ...values) - min
  const ends = series.map((item) => item.values.at(-1) ?? 0)
  const highest = Math.max(...ends)
  if (highest - Math.min(...ends) > span * 0.15) return 0
  const isHighest = index === ends.indexOf(highest)
  if (highest - min > span / 2) return isHighest ? 0 : 14
  return isHighest ? -14 : 0
}

type TooltipItem = { dataIndex?: number; seriesIndex?: number; seriesName?: string; value?: number; marker?: string }

// oxlint-disable-next-line react/only-export-components
export function buildLineOption(series: LineSeries[], months: string[], { theme, compact, formatValue = formatWon, hideValueLabels = false }: { theme: ChartTheme; compact: boolean; formatValue?: (value: number) => string; hideValueLabels?: boolean }) {
  const grid = compact ? { left: 32, right: 8, top: 12, bottom: 24 } : { left: 48, right: 16, top: 16, bottom: 32 }
  return {
    textStyle: { fontFamily: theme.font, color: theme.ink, fontSize: 11 },
    // 선 끝 이름이 잘리지 않을 여백
    grid: series.some((item) => item.tone) ? { ...grid, right: 36 } : grid,
    xAxis: {
      type: 'category', data: monthLabels(months),
      axisLabel: { color: theme.inkMuted },
      axisLine: { lineStyle: { color: theme.line } },
      axisTick: { lineStyle: { color: theme.line } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: theme.inkMuted, show: !hideValueLabels, formatter: (value: number) => hideValueLabels ? '' : compactWon(value) },
      splitLine: { lineStyle: { color: theme.line } },
    },
    tooltip: {
      trigger: 'axis', backgroundColor: theme.surface, borderColor: theme.line,
      textStyle: { color: theme.ink, fontFamily: theme.font, fontSize: 12 },
      formatter: (params: TooltipItem[]) => {
        const month = months[params[0]?.dataIndex ?? -1]
        if (!month) return ''
        const rows = [...params].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
          .map((item) => `${item.marker ?? ''}${escapeHtml(item.seriesName ?? '')} ${escapeHtml((series[item.seriesIndex ?? -1]?.formatValue ?? formatValue)(item.value ?? 0))}`)
        return [escapeHtml(formatMonthLabel(month)), ...rows].join('<br/>')
      },
    },
    series: series.map((item, index) => {
      const { slot, dash } = lineStyleFor(item.styleIndex ?? index)
      const color = item.tone ? theme[item.tone] : theme.chart[slot - 1]
      return {
        id: item.id, name: item.label, type: 'line', data: item.values,
        symbol: item.tone === 'expense' ? 'rect' : 'circle', symbolSize: item.tone ? 8 : 6,
        itemStyle: { color }, lineStyle: { width: 2, type: dash, color },
        emphasis: { focus: 'series' },
        // endLabel은 크기가 바뀔 때마다 어긋남이 쌓여 마지막 점의 라벨로 이름을 적는다.
        ...(item.tone && {
          showAllSymbol: true,
          label: {
            show: true, position: 'right' as const, color: theme.ink, offset: [0, endLabelShift(series, index)],
            formatter: ({ dataIndex }: { dataIndex: number }) => dataIndex === item.values.length - 1 ? item.label : '',
          },
        }),
      }
    }),
  } satisfies ChartOption
}

export default function LineChart({ series, months, compact = false, className, formatValue = formatWon, hideValueLabels = false }: Props) {
  const theme = useChartTheme()
  const option = useMemo(() => buildLineOption(series, months, { theme, compact, formatValue, hideValueLabels }), [series, months, compact, theme, formatValue, hideValueLabels])
  // iOS PWA에서 첫 진입 시 선이 터치 전까지 보이지 않아 최초 애니메이션만 끈다.
  return <EChart option={option} height={compact ? 240 : 300} className={className} skipInitialAnimation />
}
