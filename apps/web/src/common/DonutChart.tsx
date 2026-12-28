import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { EChart } from './EChart'
import { useChartTheme, type ChartTheme } from './chartTheme'
import type { ChartInstance, ChartOption } from './echarts'
import { formatWon } from './format'
import styles from './DonutChart.module.css'

/** 한 번만 재생하는 차트의 단계 */
export type ChartIntro = 'wait' | 'play' | 'done'
export type DonutSlice = { id: string; label: string; value: number; detail?: string }
type Props = {
  slices: DonutSlice[]
  centerLabel: string
  centerValue: string
  activeId: string | null
  onActiveChange: (id: string | null) => void
  onSelect: (id: string) => void
  compact?: boolean
  formatValue?: (value: number) => string
  className?: string
  intro?: ChartIntro
}

// 8색을 반복하되 빗금으로 구분하고, 25번째부터는 마지막 패턴을 유지한다.
// oxlint-disable-next-line react/only-export-components
export function sliceStyle(index: number): { slot: number; pattern: 'solid' | 'diag45' | 'diag135' } {
  const tier = Math.min(Math.floor(index / 8), 2)
  return { slot: (index % 8) + 1, pattern: (['solid', 'diag45', 'diag135'] as const)[tier] }
}

// oxlint-disable-next-line react/only-export-components
export function donutHeight(compact: boolean): number {
  return compact ? 150 : 200
}

// 높이의 절반에 대한 비율. 강조할 때 조각이 6px 커져도 잘리지 않는다.
const INNER_RADIUS = 0.667
// oxlint-disable-next-line react/only-export-components
export const OUTER_RADIUS = 0.88

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** 가운데 금액이 도넛 구멍(높이 기준 안쪽 지름)을 넘지 않게 글자 크기를 줄인다. 숫자·기호 폭은 글자 크기의 약 0.6배로 어림한다. */
// oxlint-disable-next-line react/only-export-components
export function centerValueSize(text: string, compact: boolean): number {
  const fit = Math.floor((INNER_RADIUS * donutHeight(compact) * 0.9) / (Array.from(text).length * 0.6))
  return Math.max(9, Math.min(compact ? 14 : 18, fit))
}

// oxlint-disable-next-line react/only-export-components
export function buildDonutOption(slices: DonutSlice[], { centerLabel, centerValue, compact, theme, formatValue = formatWon, animated = false }: {
  centerLabel: string; centerValue: string; compact: boolean; theme: ChartTheme; formatValue?: (value: number) => string; animated?: boolean
}) {
  return {
    textStyle: { fontFamily: theme.font, fontSize: 11 },
    tooltip: {
      trigger: 'item',
      textStyle: { fontSize: 12 },
      formatter: (params: { name?: string; dataIndex?: number }) => {
        const slice = slices.find((item) => item.id === params.name)
        return slice ? `${escapeHtml(slice.label)}<br/>${escapeHtml(formatValue(slice.value))}${slice.detail ? ` · ${escapeHtml(slice.detail)}` : ''}` : ''
      },
    },
    // 그룹만 중앙에 배치하고 자식 좌표를 고정해야 두 줄이 다시 같은 위치로 정렬되지 않는다.
    graphic: [{
      type: 'group', silent: true, left: 'center', top: 'middle',
      children: [
        { type: 'text', y: -10,
          style: { text: centerLabel, align: 'center', verticalAlign: 'middle', fill: theme.inkMuted, fontFamily: theme.font, fontSize: compact ? 11 : 12 } },
        { type: 'text', y: 12,
          style: { text: centerValue, align: 'center', verticalAlign: 'middle', fill: theme.ink, fontFamily: theme.font, fontSize: centerValueSize(centerValue, compact), fontWeight: 'bold' } },
      ],
    }],
    series: [{
      type: 'pie', radius: [`${INNER_RADIUS * 100}%`, `${OUTER_RADIUS * 100}%`], center: ['50%', '50%'],
      // 원형 차트는 자체 기본 시간이 있어 series에 직접 둔다. animation을 끄면 강조 전환까지 꺼지므로 시간만 0으로 한다.
      animationDuration: animated ? 600 : 0, animationDurationUpdate: 0, animationEasing: 'cubicOut',
      label: { show: false },
      data: slices.map((slice, index) => {
        const { slot, pattern } = sliceStyle(index)
        return {
          name: slice.id, value: slice.value,
          itemStyle: {
            color: theme.chart[slot - 1],
            ...(pattern === 'solid' ? {} : { decal: {
              symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 4],
              rotation: pattern === 'diag45' ? Math.PI / 4 : -Math.PI / 4, color: theme.surface,
            } }),
          },
        }
      }),
      itemStyle: { borderColor: theme.surface, borderWidth: 2 },
      emphasis: { scale: true, scaleSize: 6, focus: 'self', label: { show: false } },
    }],
  } satisfies ChartOption
}

export default function DonutChart({ slices, centerLabel, centerValue, activeId, onActiveChange, onSelect, compact = false, className, formatValue = formatWon, intro = 'done' }: Props) {
  const theme = useChartTheme()
  const chartRef = useRef<ChartInstance | null>(null)
  const previousId = useRef<string | null>(null)
  const option = useMemo(() => buildDonutOption(slices, { centerLabel, centerValue, compact, theme, formatValue, animated: intro === 'play' }),
    [slices, centerLabel, centerValue, compact, theme, formatValue, intro])

  // 비우지 않고 옵션만 바꾸면 ECharts가 갱신으로 보고 고리를 처음부터 그리지 않는다. EChart가 옵션을 넣기 전에 비운다.
  useLayoutEffect(() => {
    if (intro === 'play') chartRef.current?.clear()
  }, [intro])

  useEffect(() => {
    if (previousId.current !== null) chartRef.current?.dispatchAction({ type: 'downplay', seriesIndex: 0, name: previousId.current })
    if (activeId !== null) chartRef.current?.dispatchAction({ type: 'highlight', seriesIndex: 0, name: activeId })
    previousId.current = activeId
    // 옵션을 다시 그리면 강조 상태가 초기화되므로 현재 선택을 다시 적용한다.
  }, [activeId, option])

  const onEvents = useMemo(() => ({
    click: ({ name }: { name?: string }) => {
      if (name === undefined) return
      // 터치에는 mouseout이 없어 툴팁이 열린 모달 위에 남는다.
      chartRef.current?.dispatchAction({ type: 'hideTip' })
      onSelect(name)
    },
    mouseover: ({ name }: { name?: string }) => { if (name !== undefined) onActiveChange(name) },
    mouseout: () => onActiveChange(null),
  }), [onSelect, onActiveChange])

  return <EChart ref={chartRef} option={option} height={donutHeight(compact)}
    className={[styles.chart, className].filter(Boolean).join(' ')} onEvents={onEvents} />
}
