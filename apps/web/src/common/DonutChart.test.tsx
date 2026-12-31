import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DonutChart, { buildDonutOption, centerValueSize, donutHeight, sliceStyle, type DonutSlice } from './DonutChart'
import type { ChartTheme } from './chartTheme'

const chart = vi.hoisted(() => ({ setOption: vi.fn(), clear: vi.fn(), on: vi.fn(), off: vi.fn(), resize: vi.fn(), dispose: vi.fn(), isDisposed: vi.fn(() => false), dispatchAction: vi.fn() }))
vi.mock('./echarts', () => ({ echarts: { init: vi.fn(() => chart) } }))
beforeEach(() => vi.clearAllMocks())
const theme: ChartTheme = { chart: Array.from({ length: 8 }, (_, i) => `token-${i}`), surface: 'surface', ink: 'ink', inkMuted: 'muted', line: 'line', font: 'font', income: 'income', expense: 'expense' }
const slices: DonutSlice[] = [
  { id: '식비', label: '음식', value: 120000, detail: '48%' },
  { id: '교통', label: '교통', value: 80000, detail: '32%' },
  { id: '쇼핑', label: '쇼핑', value: 50000, detail: '20%' },
]
const opts = { centerLabel: '총지출', centerValue: '₩ 250,000', compact: false, theme }

describe('centerValueSize', () => {
  it('keeps the base size for short amounts and shrinks long ones to fit the hole', () => {
    expect(centerValueSize('₩ 950,000', false)).toBe(18)
    expect(centerValueSize('₩ 950,000', true)).toBe(14)
    expect(centerValueSize('₩ 123,456,789', true)).toBeLessThan(14)
    expect(centerValueSize('₩ 123,456,789,000', true)).toBe(9)
  })
})

describe('buildDonutOption', () => {
  it('maps ids and values with theme tokens and draws no labels around the ring', () => {
    const option = buildDonutOption(slices, opts)
    expect(option.series[0]).toMatchObject({
      type: 'pie', radius: ['66.7%', '88%'], center: ['50%', '50%'], label: { show: false },
      itemStyle: { borderColor: theme.surface, borderWidth: 2 },
      emphasis: { scale: true, scaleSize: 6, focus: 'self', label: { show: false } },
    })
    expect(option.series[0].data).toHaveLength(3)
    slices.forEach((slice, i) => expect(option.series[0].data[i]).toMatchObject({ name: slice.id, value: slice.value, itemStyle: { color: theme.chart[i] } }))
    expect(option.graphic[0]).toMatchObject({ type: 'group', left: 'center', top: 'middle' })
    const [label, value] = option.graphic[0].children
    expect(label.style).toMatchObject({ text: opts.centerLabel, fill: theme.inkMuted, fontSize: 12 })
    expect(value.style).toMatchObject({ text: opts.centerValue, fill: theme.ink, fontSize: centerValueSize(opts.centerValue, false), fontWeight: 'bold' })
  })
  it.each([true, false])('leaves room for the emphasized slice (compact=%s)', (compact) => {
    const [, outer] = buildDonutOption(slices, { ...opts, compact }).series[0].radius
    expect(donutHeight(compact) / 2 * parseFloat(outer) / 100 + 6).toBeLessThan(donutHeight(compact) / 2)
  })
  it('reuses eight colors with diagonal decals', () => {
    const data = buildDonutOption(Array.from({ length: 17 }, (_, i) => ({ ...slices[0], id: `${i}` })), opts).series[0].data
    expect(data[0].itemStyle.decal).toBeUndefined()
    expect(data[8].itemStyle).toMatchObject({ color: theme.chart[0], decal: { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 4], rotation: Math.PI / 4, color: theme.surface } })
    expect(data[16].itemStyle.decal?.rotation).toBe(-Math.PI / 4)
  })
  it('escapes tooltip HTML while formatting won', () => {
    const option = buildDonutOption([{ id: 'id', label: '<b>&"\'{a|b}', value: 120000, detail: '<1%' }], opts)
    expect(option.tooltip.trigger).toBe('item')
    expect(option.tooltip.formatter({ name: 'id', dataIndex: 99 })).toBe('&lt;b&gt;&amp;&quot;&#39;{a|b}<br/>₩ 120,000 · &lt;1%')
  })
})

it('cycles slots and preserves pattern tiers', () => {
  expect(sliceStyle(0)).toEqual({ slot: 1, pattern: 'solid' })
  expect(sliceStyle(7)).toEqual({ slot: 8, pattern: 'solid' })
  expect(sliceStyle(8)).toEqual({ slot: 1, pattern: 'diag45' })
  expect(sliceStyle(15)).toEqual({ slot: 8, pattern: 'diag45' })
  expect(sliceStyle(16)).toEqual({ slot: 1, pattern: 'diag135' })
  expect(sliceStyle(30)).toEqual({ slot: 7, pattern: 'diag135' })
})

const props = { slices, ...opts, activeId: null as string | null, onActiveChange: vi.fn(), onSelect: vi.fn() }
it('hides the container and connects selection and hover handlers', () => {
  const { container } = render(<DonutChart {...props} />)
  expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
  expect(container.firstChild).toHaveStyle({ height: '200px' })
  const handler = (event: string) => chart.on.mock.calls.find(([name]) => name === event)![1]
  handler('click')({ name: '식비' })
  expect(props.onSelect).toHaveBeenCalledWith('식비')
  // 터치에는 mouseout이 없어 툴팁이 열린 모달 위에 남는다.
  expect(chart.dispatchAction).toHaveBeenCalledWith({ type: 'hideTip' })
  handler('mouseover')({ name: '식비' })
  expect(props.onActiveChange).toHaveBeenLastCalledWith('식비')
  handler('mouseout')({ name: '식비' })
  expect(props.onActiveChange).toHaveBeenLastCalledWith(null)
})
it('downplays the previous selection before highlighting the next and clears it', () => {
  const { rerender } = render(<DonutChart {...props} activeId="식비" />)
  expect(chart.dispatchAction).toHaveBeenLastCalledWith({ type: 'highlight', seriesIndex: 0, name: '식비' })
  chart.dispatchAction.mockClear()
  rerender(<DonutChart {...props} activeId="쇼핑" />)
  expect(chart.dispatchAction.mock.calls).toEqual([
    [{ type: 'downplay', seriesIndex: 0, name: '식비' }],
    [{ type: 'highlight', seriesIndex: 0, name: '쇼핑' }],
  ])
  chart.dispatchAction.mockClear()
  rerender(<DonutChart {...props} activeId={null} />)
  expect(chart.dispatchAction).toHaveBeenCalledExactlyOnceWith({ type: 'downplay', seriesIndex: 0, name: '쇼핑' })
})

it('keeps options and event subscriptions stable when only activeId changes', () => {
  const { rerender } = render(<DonutChart {...props} />)
  chart.setOption.mockClear()
  chart.on.mockClear()
  chart.off.mockClear()
  rerender(<DonutChart {...props} activeId="식비" />)
  rerender(<DonutChart {...props} activeId="쇼핑" />)
  expect(chart.setOption).not.toHaveBeenCalled()
  expect(chart.on).not.toHaveBeenCalled()
  expect(chart.off).not.toHaveBeenCalled()
})
it('uses replacement callbacks for chart events', () => {
  const { rerender } = render(<DonutChart {...props} />)
  const onSelect = vi.fn()
  const onActiveChange = vi.fn()
  rerender(<DonutChart {...props} onSelect={onSelect} onActiveChange={onActiveChange} />)
  const handler = (event: string) => chart.on.mock.calls.filter(([name]) => name === event).at(-1)![1]
  handler('click')({ name: '식비' })
  handler('mouseover')({ name: '쇼핑' })
  expect(onSelect).toHaveBeenCalledWith('식비')
  expect(onActiveChange).toHaveBeenCalledWith('쇼핑')
})
it('looks up tooltip content by id rather than data order', () => {
  const { tooltip } = buildDonutOption(slices, opts)
  expect(tooltip.formatter({ name: '쇼핑', dataIndex: 0 })).toBe('쇼핑<br/>₩ 50,000 · 20%')
  expect(tooltip.formatter({ name: 'missing', dataIndex: 0 })).toBe('')
})
it.each([false, true])('separates the center text vertically (compact=%s)', (compact) => {
  const [label, value] = buildDonutOption(slices, { ...opts, compact }).graphic[0].children
  expect(label.y + label.style.fontSize / 2).toBeLessThan(value.y - value.style.fontSize / 2)
  expect(label.style.verticalAlign).toBe('middle')
  expect(value.style.verticalAlign).toBe('middle')
})

it('updates options for changed data while retaining the active highlight', () => {
  const { rerender } = render(<DonutChart {...props} activeId="식비" />)
  chart.setOption.mockClear()
  chart.dispatchAction.mockClear()
  const nextSlices = slices.map((slice) => ({ ...slice, value: slice.value * 2 }))
  rerender(<DonutChart {...props} slices={nextSlices} activeId="식비" />)
  expect(chart.setOption).toHaveBeenCalledOnce()
  expect(chart.setOption.mock.calls[0][0].series[0].data[0].value).toBe(240000)
  expect(chart.dispatchAction).toHaveBeenLastCalledWith({ type: 'highlight', seriesIndex: 0, name: '식비' })
})

it('accepts masked tooltip formatting and updates it while mounted', () => {
  const formatValue = () => '₩ •••••'
  expect(buildDonutOption(slices, { ...opts, formatValue }).tooltip.formatter({ name: '식비' })).toBe('음식<br/>₩ ••••• · 48%')
  const { rerender } = render(<DonutChart {...props} />)
  rerender(<DonutChart {...props} formatValue={formatValue} centerValue="₩ •••••" />)
  const option = chart.setOption.mock.calls.at(-1)![0]
  expect(option.tooltip.formatter({ name: '식비' })).not.toContain('120,000')
  expect(option.graphic[0].children[1].style.text).toBe('₩ •••••')
})

it('draws the ring once while playing and swaps later options without replaying', () => {
  const lastSeries = () => chart.setOption.mock.lastCall![0].series[0]
  const { rerender } = render(<DonutChart {...props} intro="wait" />)
  expect(lastSeries()).toMatchObject({ animationDuration: 0, animationDurationUpdate: 0 })
  rerender(<DonutChart {...props} intro="play" />)
  expect(chart.clear).toHaveBeenCalledOnce()
  expect(lastSeries()).toMatchObject({ animationDuration: 600 })
  rerender(<DonutChart {...props} intro="done" activeId="식비" />)
  expect(chart.dispatchAction).toHaveBeenLastCalledWith({ type: 'highlight', seriesIndex: 0, name: '식비' })
  expect(chart.clear).toHaveBeenCalledOnce()
  expect(lastSeries()).toMatchObject({ animationDuration: 0, animationDurationUpdate: 0 })
})
