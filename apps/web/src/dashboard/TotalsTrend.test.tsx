import { useState } from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AmountMaskProvider } from '../common/AmountMask'
import { mockViewport } from '../test/mockViewport'
import { renderPage } from '../test/renderPage'
import { server } from '../test/server'
import TotalsTrend from './TotalsTrend'

const chart = vi.hoisted(() => ({ setOption: vi.fn(), on: vi.fn(), off: vi.fn(), resize: vi.fn(), dispose: vi.fn(), isDisposed: vi.fn(() => false) }))
vi.mock('../common/echarts', () => ({ echarts: { init: () => chart } }))
beforeEach(() => { chart.setOption.mockClear(); chart.dispose.mockClear() })
afterEach(() => localStorage.clear())

const totals = { months: ['2026-01', '2026-02', '2026-03'], incomes: [3000, 0, 5000], expenses: [2000, 0, -1000] }

function setup({ response = totals, masked = {} }: { response?: typeof totals; masked?: Record<string, boolean> } = {}) {
  localStorage.setItem('saladbowl.amountMask', JSON.stringify(masked))
  const requests: string[] = []
  server.use(http.get('*/api/groups/10/summary/totals', ({ request }) => {
    const params = new URL(request.url).searchParams
    requests.push(`${params.get('from')}~${params.get('to')}`)
    return HttpResponse.json(response)
  }))
  return { requests, ...renderPage(<AmountMaskProvider><TotalsTrend groupId={10} month="2026-03" /></AmountMaskProvider>) }
}
const chip = (name: string) => screen.findByRole('button', { name })
const lastOption = () => chart.setOption.mock.calls.at(-1)![0]
const tooltip = (dataIndex: number) => lastOption().tooltip.formatter(
  lastOption().series.map((item: { name: string; data: number[] }, seriesIndex: number) => ({ dataIndex, seriesIndex, seriesName: item.name, value: item.data[dataIndex] })))

it('requests three months and draws both lines, joining empty months at zero', async () => {
  const { requests } = setup()
  expect(await chip('수입')).toHaveAttribute('aria-pressed', 'true')
  expect(await chip('지출')).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('region', { name: '수입·지출 추이' })).toBeInTheDocument()
  expect(screen.getByRole('group', { name: '수입·지출 선택' })).toBeInTheDocument()
  expect(requests).toEqual(['2026-01~2026-03'])
  expect(lastOption().series.map((item: { data: number[] }) => item.data)).toEqual([[3000, 0, 5000], [2000, 0, -1000]])
  expect(tooltip(0)).toBe('2026년 1월<br/>수입 ₩ 3,000<br/>지출 ₩ 2,000')
  expect(tooltip(2)).toBe('2026년 3월<br/>수입 ₩ 5,000<br/>지출 -₩ 1,000')
})

it('turns lines off and on, and guides when both are off', async () => {
  const { user } = setup()
  await user.click(await chip('수입'))
  expect(lastOption().series.map((item: { name: string }) => item.name)).toEqual(['지출'])
  await user.click(await chip('지출'))
  expect(screen.getByText('수입·지출을 하나 이상 선택하세요.')).toBeInTheDocument()
  await user.click(screen.getByRole('radio', { name: '표로 보기' }))
  expect(screen.getAllByRole('columnheader').map((x) => x.textContent)).toEqual(['월', '수입', '지출'])
  await user.click(screen.getByRole('radio', { name: '차트로 보기' }))
  await user.click(await chip('수입'))
  expect(lastOption().series.map((item: { name: string }) => item.name)).toEqual(['수입'])
})

it('keeps the chip choice across ranges and shows the previous data as busy', async () => {
  const { user, requests } = setup()
  await user.click(await chip('수입'))
  let release!: () => void
  const pending = new Promise<void>((resolve) => { release = resolve })
  server.use(http.get('*/api/groups/10/summary/totals', async ({ request }) => {
    requests.push(new URL(request.url).searchParams.get('from')!)
    await pending
    return HttpResponse.json(totals)
  }))
  await user.click(screen.getByRole('radio', { name: '12개월' }))
  await waitFor(() => expect(requests).toContain('2025-04'))
  expect((await chip('수입')).closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
  release()
  await waitFor(() => expect(screen.getByRole('button', { name: '수입' }).closest('[aria-busy]')).toBeNull())
  expect(await chip('수입')).toHaveAttribute('aria-pressed', 'false')
})

it('starts a custom range from the previous preset and does not request an invalid range', async () => {
  mockViewport(true)
  const { user, requests } = setup()
  await chip('수입')
  await user.click(screen.getByRole('radio', { name: '전월' }))
  await waitFor(() => expect(requests).toHaveLength(2))
  await user.click(screen.getByRole('radio', { name: '직접' }))
  expect(screen.getByLabelText('시작 월')).toHaveValue('2026-02')
  expect(screen.getByLabelText('끝 월')).toHaveValue('2026-03')
  fireEvent.change(screen.getByLabelText('시작 월'), { target: { value: '2026-04' } })
  expect(screen.getByRole('alert')).toHaveTextContent('기간은 최대 12개월이고, 시작 월이 끝 월보다 늦을 수 없어요.')
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(requests).toEqual(['2026-01~2026-03', '2026-02~2026-03'])
})

it('shows the empty message in both views when every month is zero', async () => {
  const { user } = setup({ response: { months: ['2026-02', '2026-03'], incomes: [0, 0], expenses: [0, 0] } })
  expect(await screen.findByText('이 기간에 수입·지출이 없어요.')).toBeInTheDocument()
  await user.click(screen.getByRole('radio', { name: '표로 보기' }))
  expect(screen.getByText('이 기간에 수입·지출이 없어요.')).toBeInTheDocument()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})

it('lists the newest month first in a read-only table', async () => {
  const { user } = setup()
  await chip('수입')
  await user.click(screen.getByRole('radio', { name: '표로 보기' }))
  const table = screen.getByRole('table', { name: '월별 수입과 지출' })
  expect(within(table).getAllByRole('rowheader').map((x) => x.textContent)).toEqual(['2026년 3월', '2026년 2월', '2026년 1월'])
  expect(within(table).getAllByRole('cell').map((x) => x.textContent)).toEqual(['₩ 5,000', '-₩ 1,000', '₩ 0', '₩ 0', '₩ 3,000', '₩ 2,000'])
  expect(within(table).queryByRole('button')).not.toBeInTheDocument()
})

it('masks each kind on its own and hides the axis only while a masked line is shown', async () => {
  const { user } = setup({ masked: { EXPENSE: true } })
  await chip('수입')
  expect(tooltip(2)).toBe('2026년 3월<br/>수입 ₩ 5,000<br/>지출 ₩ •••••')
  expect(lastOption().yAxis.axisLabel.show).toBe(false)
  await user.click(await chip('지출'))
  expect(lastOption().yAxis.axisLabel.show).toBe(true)
  await user.click(screen.getByRole('radio', { name: '표로 보기' }))
  const row = screen.getByRole('row', { name: /2026년 3월/ })
  expect(within(row).getByText('₩ 5,000')).toBeInTheDocument()
  expect(within(row).getByRole('img', { name: '금액 숨김' })).toHaveTextContent('₩ •••••')
  expect(row).not.toHaveTextContent('-')
})

it('hides the income amounts alone in the table when only income is masked', async () => {
  const { user } = setup({ masked: { INCOME: true } })
  await chip('수입')
  await user.click(screen.getByRole('radio', { name: '표로 보기' }))
  const [income, expense] = within(screen.getByRole('row', { name: /2026년 1월/ })).getAllByRole('cell')
  expect(within(income).getByRole('img', { name: '금액 숨김' })).toHaveTextContent('₩ •••••')
  expect(income).not.toHaveTextContent('3,000')
  expect(expense).toHaveTextContent('₩ 2,000')
  expect(within(expense).queryByRole('img')).not.toBeInTheDocument()
})

it('requests a valid custom range', async () => {
  const { user, requests } = setup()
  await chip('수입')
  await user.click(screen.getByRole('radio', { name: '직접 지정' }))
  fireEvent.change(screen.getByLabelText('시작 월'), { target: { value: '2025-11' } })
  await waitFor(() => expect(requests).toContain('2025-11~2026-03'))
  fireEvent.change(screen.getByLabelText('끝 월'), { target: { value: '2026-02' } })
  await waitFor(() => expect(requests.at(-1)).toBe('2025-11~2026-02'))
})

it.each(['차트로 보기', '표로 보기'])('never shows the previous group while the next group loads (%s)', async (view) => {
  let release!: () => void
  const pending = new Promise<void>((resolve) => { release = resolve })
  let nextRequested = false
  server.use(
    http.get('*/api/groups/10/summary/totals', () => HttpResponse.json(totals)),
    http.get('*/api/groups/20/summary/totals', async () => {
      nextRequested = true
      await pending
      return HttpResponse.json({ ...totals, incomes: [7000, 0, 0] })
    }),
  )
  function Switcher() {
    const [groupId, setGroupId] = useState(10)
    return <><button type="button" onClick={() => setGroupId(20)}>그룹 바꾸기</button><TotalsTrend groupId={groupId} month="2026-03" /></>
  }
  const { user } = renderPage(<Switcher />)
  await chip('수입')
  await user.click(screen.getByRole('radio', { name: view }))
  await user.click(screen.getByRole('button', { name: '그룹 바꾸기' }))
  await waitFor(() => expect(nextRequested).toBe(true))
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '수입' })).not.toBeInTheDocument()
  expect(screen.queryByText('₩ 3,000')).not.toBeInTheDocument()
  expect(chart.dispose).toHaveBeenCalled()
  release()
  if (view === '표로 보기') expect(await screen.findByText('₩ 7,000')).toBeInTheDocument()
  else {
    await chip('수입')
    expect(lastOption().series[0].data).toEqual([7000, 0, 0])
  }
})
