import { createRef } from 'react'
import { act, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { EChart } from './EChart'
import { echarts, type ChartInstance } from './echarts'
import { buildDonutOption } from './DonutChart'
import { buildLineOption } from './LineChart'

const theme = { chart: ['#000'], surface: '#fff', ink: '#000', inkMuted: '#333', line: '#ddd', font: 'sans-serif', income: '#b42318', expense: '#1d4ed8' }
afterEach(() => vi.restoreAllMocks())
it.each(['donut', 'line', 'totals'])('removes old %s tooltip amounts from real chart DOM on masking', async (kind) => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300)
  echarts.setPlatformAPI({ measureText: (text) => ({ width: text.length * 7 }) })
  const ref = createRef<ChartInstance>()
  const option = (masked: boolean) => ({ animation: false, ...(kind === 'donut'
    ? buildDonutOption([{ id: 'a', label: '식비', value: 12345 }], { theme, compact: false, centerLabel: '합계', centerValue: masked ? '₩ •••••' : '₩ 12,345', formatValue: masked ? () => '₩ •••••' : undefined })
    : kind === 'totals'
    ? buildLineOption([{ id: 'INCOME', label: '수입', values: [12345], tone: 'income', formatValue: masked ? () => '₩ •••••' : undefined }], ['2026-01'], { theme, compact: true, hideValueLabels: masked })
    : buildLineOption([{ id: 'a', label: '식비', values: [12345] }], ['2026-01'], { theme, compact: false, formatValue: masked ? () => '₩ •••••' : undefined, hideValueLabels: masked })) })
  const { container, rerender } = render(<EChart ref={ref} option={option(false)} height={300} />)
  act(() => { ref.current!.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: 0 }) })
  await vi.waitFor(() => expect(container.textContent).toContain('12,345'))
  rerender(<EChart ref={ref} option={option(true)} height={300} />)
  expect(container.innerHTML).not.toContain('12,345')
  act(() => { ref.current!.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: 0 }) })
  await vi.waitFor(() => expect(container.textContent).toContain('₩ •••••'))
  expect(container.innerHTML).not.toContain('12,345')
})

it.each([['equal', [5, 7], [1, 7]], ['zero', [5, 0], [1, 0]], ['one month', [7], [7]], ['near the top', [100, 100], [1, 90]], ['near the axis', [100, 8], [1, 0]], ['around zero', [100, 0], [-1, -1]], ['twelve months', Array(12).fill(5), Array(12).fill(5)]])('keeps both end labels apart and inside the narrow chart (%s)', (_name, incomes, expenses) => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(311)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(240)
  echarts.setPlatformAPI({ measureText: (text) => ({ width: text.length * 11 }) })
  const ref = createRef<ChartInstance>()
  const option = { animation: false, ...buildLineOption([
    { id: 'INCOME', label: '수입', values: incomes, tone: 'income' },
    { id: 'EXPENSE', label: '지출', values: expenses, tone: 'expense' },
  ], incomes.map((_, i) => `2026-${String(i + 1).padStart(2, '0')}`), { theme, compact: true }) }
  const { container } = render(<EChart ref={ref} option={option} height={240} />)
  const positions = () => ['수입', '지출'].map((label) => {
    const text = [...container.querySelectorAll('text')].find((node) => node.textContent === label)!
    return text.getAttribute('transform')!.match(/[\d.]+/g)!.map(Number)
  })
  act(() => { ref.current!.getZr().flush() })
  const [income, expense] = positions()
  // 크기 알림이나 화면 회전으로 다시 그려도 이름이 밀리지 않아야 한다.
  act(() => { ref.current!.resize(); ref.current!.getZr().flush() })
  expect(positions()).toEqual([income, expense])
  expect(Math.abs(income[1] - expense[1])).toBeGreaterThanOrEqual(13)
  for (const [x, y] of [income, expense]) {
    expect(x + 22).toBeLessThanOrEqual(311)
    // 가로축(아래 여백 24px) 밑으로 내려가면 월 글자와 겹친다.
    expect(y).toBeLessThanOrEqual(240 - 24)
    expect(y).toBeGreaterThanOrEqual(6)
  }
})
