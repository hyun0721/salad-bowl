import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useEffect } from 'react'
import { Link, Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { mockViewport } from '../test/mockViewport'
import { renderPage } from '../test/renderPage'
import { server } from '../test/server'
import TransactionsPage from '../transactions/TransactionsPage'
import DashboardPage from './DashboardPage'

vi.mock('../common/echarts', () => ({ echarts: { init: () => ({ setOption: vi.fn(), on: vi.fn(), off: vi.fn(), resize: vi.fn(), dispose: vi.fn(), isDisposed: vi.fn(() => false), dispatchAction: vi.fn() }) } }))

const today = new Date(2026, 10, 19)
const group = { groupId: 10, name: '우리집', myRole: 'ADMIN', memberCount: 2 }
const tx = {
  id: 1, ownerId: 2, ownerNickname: '짝꿍', occurredAt: '2026-10-05T12:30:00', type: 'EXPENSE', categoryMajor: '주거/공과금',
  categoryMinor: '관리비', description: '관리비', amount: -4000, currency: 'KRW', paymentMethod: '현금', memo: null,
  hidden: false, source: 'IMPORT', edited: false, editable: true,
}
const FILTER_KEY = 'saladbowl.transactionFilter'
const storedFilter = JSON.stringify({ types: ['INCOME'], excludes: {} })
let groupRequests: string[]
let mineRequests: string[]

function renderApp(path: string) {
  const router: { navigate?: NavigateFunction; url?: string } = {}
  function Pages() {
    const navigate = useNavigate()
    const { pathname, search } = useLocation()
    useEffect(() => { router.navigate = navigate; router.url = pathname + decodeURIComponent(search) })
    return <>
      <Link to="/transactions">거래 메뉴</Link>
      <Routes>
        <Route path="/dashboard/:level?/:view?" element={<DashboardPage today={today} />} />
        <Route path="/transactions" element={<TransactionsPage today={today} />} />
      </Routes>
    </>
  }
  return { ...renderPage(<Pages />, { groups: [group], path }), router, back: () => act(() => { void router.navigate?.(-1) }) }
}

beforeEach(() => {
  window.localStorage.clear()
  window.localStorage.setItem(FILTER_KEY, storedFilter)
  groupRequests = []
  mineRequests = []
  const record = (list: string[]) => ({ request }: { request: Request }) => {
    list.push([...new URL(request.url).searchParams].map(([k, v]) => `${k}=${v}`).join('&'))
    return HttpResponse.json([tx, { ...tx, id: 2, description: '환불', amount: 1000 }])
  }
  server.use(
    http.get('*/api/groups/10/summary', () => HttpResponse.json({ month: '2026-10', income: 0, expense: 0, byCategory: [], byMember: [] })),
    http.get('*/api/groups/10/summary/trend', ({ request }) => {
      const params = new URL(request.url).searchParams
      return HttpResponse.json({ months: [params.get('from'), params.get('to')], categories: [{ category: '주거/공과금', expenses: [1000, 3000], total: 4000 }] })
    }),
    http.get('*/api/groups/10/summary/subcategories', () => HttpResponse.json([{ month: '2026-10', major: '주거/공과금', minor: '관리비', expense: 3000 }])),
    http.get('*/api/groups/10/transactions', record(groupRequests)),
    http.get('*/api/me/transactions', record(mineRequests)),
    http.get('*/api/groups/10', () => HttpResponse.json({ groupId: 10, name: '우리집', myRole: 'ADMIN', members: [] })),
    http.get('*/api/me/categories', () => HttpResponse.json([])),
    http.get('*/api/groups/10/categories', () => HttpResponse.json([])),
  )
})

it('opens the viewed period from a category name and restores the trend on back', async () => {
  const { user, router, back } = renderApp('/dashboard/major?month=2026-10')
  const card = await screen.findByRole('region', { name: '대분류 추이' })
  await user.click(within(card).getByRole('radio', { name: '6개월' }))
  await user.click(within(card).getByRole('radio', { name: '표로 보기' }))
  await user.click(await screen.findByRole('button', { name: '주거/공과금 거래 보기' }))

  const chip = await screen.findByRole('button', { name: '주거/공과금 조건 지우기' })
  expect(router.url).toBe('/transactions?from=2026-05&to=2026-10&category=주거/공과금')
  expect(await screen.findByText('2건 합계')).toHaveTextContent('2건 합계 -₩ 3,000')
  expect(screen.getByRole('radio', { name: '그룹 거래' })).toBeChecked()
  expect(screen.getByRole('button', { name: '필터, 적용됨' })).toBeInTheDocument()
  expect(groupRequests).toEqual(['from=2026-05&to=2026-10&category=주거/공과금'])
  expect(mineRequests).toEqual([])

  await user.click(chip)
  await waitFor(() => expect(groupRequests.at(-1)).toBe('from=2026-05&to=2026-10'))
  expect(router.url).toBe('/transactions?from=2026-05&to=2026-10')
  expect(screen.getByRole('button', { name: '필터' })).toBeInTheDocument()
  expect(window.localStorage.getItem(FILTER_KEY)).toBe(storedFilter)

  back()
  expect(await screen.findByRole('table', { name: '대분류별 전월 대비 증감액' })).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: '대분류 추이' })).getByRole('radio', { name: '6개월' })).toBeChecked()
  expect(router.url).toBe('/dashboard/major/trend?month=2026-10')
})

it('opens one month of a subcategory from its cell', async () => {
  const { user, router, back } = renderApp('/dashboard/minor?major=주거/공과금')
  const trend = await screen.findByRole('region', { name: '소분류 추이' })
  await user.click(await within(trend).findByRole('radio', { name: '표로 보기' }))
  await user.click(await within(trend).findByRole('button', { name: /^관리비 2026년 10월 .*거래 보기$/ }))
  expect(await screen.findByRole('button', { name: '주거/공과금 · 관리비 조건 지우기' })).toBeInTheDocument()
  expect(router.url).toBe('/transactions?from=2026-10&to=2026-10&category=주거/공과금&minor=관리비')
  await waitFor(() => expect(groupRequests).toEqual(['month=2026-10&category=주거/공과금&minor=관리비']))
  back()
  expect(await screen.findByRole('table', { name: '소분류별 전월 대비 증감액' })).toBeInTheDocument()
  expect(router.url).toContain('major=주거/공과금')
})

it('restores a refreshed link without falling back to my transactions', async () => {
  const { user, router } = renderApp('/transactions?from=2026-08&to=2026-10&category=주거/공과금')
  expect(await screen.findByText('2건 합계')).toBeInTheDocument()
  expect(mineRequests).toEqual([])
  await user.click(screen.getByRole('button', { name: '이전 3개월' }))
  await waitFor(() => expect(router.url).toBe('/transactions?from=2026-05&to=2026-07&category=주거/공과금'))
  await user.click(screen.getByRole('radio', { name: '내 거래' }))
  await waitFor(() => expect(router.url).toBe('/transactions?from=2026-05&to=2026-07&category=주거/공과금&scope=mine'))
})

it('returns to last month, my transactions and the stored filter through the menu', async () => {
  const { user, router } = renderApp('/transactions?from=2026-08&to=2026-10&category=주거/공과금')
  await screen.findByText('2건 합계')
  await user.click(screen.getByRole('link', { name: '거래 메뉴' }))
  expect(await screen.findByRole('button', { name: '조회 기간, 2026년 10월' })).toBeInTheDocument()
  await waitFor(() => expect(mineRequests).toEqual(['month=2026-10&type=INCOME']))
  expect(screen.queryByRole('button', { name: /조건 지우기/ })).not.toBeInTheDocument()
  expect(router.url).toBe('/transactions')
})

it('keeps the address while a detail sheet adds its own history entry', async () => {
  mockViewport(true)
  const { user, router, back } = renderApp('/transactions?from=2026-10&to=2026-10&category=주거/공과금')
  server.use(http.get('*/api/transactions/1/audits', () => HttpResponse.json([])))
  await user.click(await screen.findByRole('row', { name: /^관리비,/ }))
  expect(await screen.findByRole('dialog', { name: '관리비' })).toBeInTheDocument()
  back()
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(router.url).toBe('/transactions?from=2026-10&to=2026-10&category=주거/공과금')
  expect(screen.getByRole('button', { name: '주거/공과금 조건 지우기' })).toBeInTheDocument()
})

it.each(['from=2026-10', 'from=2025-01&to=2026-10', 'from=2026-13&to=2026-13'])('treats a broken address (%s) as the menu', async (query) => {
  renderApp(`/transactions?${query}&category=식비`)
  await waitFor(() => expect(mineRequests).toEqual(['month=2026-10&type=INCOME']))
  expect(groupRequests).toEqual([])
})

it('never writes the stored filter from a linked list', async () => {
  const { user } = renderApp('/transactions?from=2026-10&to=2026-10&category=주거/공과금')
  await screen.findByText('2건 합계')
  await user.click(screen.getByRole('button', { name: '필터, 적용됨' }))
  await user.click(screen.getByRole('button', { name: '수입' }))
  await user.click(screen.getByRole('button', { name: '적용' }))
  await waitFor(() => expect(groupRequests.at(-1)).toContain('type=EXPENSE&type=INCOME'))
  expect(window.localStorage.getItem(FILTER_KEY)).toBe(storedFilter)
  await user.click(screen.getByRole('button', { name: '필터, 적용됨' }))
  await user.click(screen.getByRole('button', { name: '초기화' }))
  await waitFor(() => expect(groupRequests.at(-1)).toBe('month=2026-10'))
  expect(window.localStorage.getItem(FILTER_KEY)).toBe(storedFilter)
})

it('keeps the group scope while groups fail and still lets the user switch to my transactions', async () => {
  const { user } = renderApp('/transactions?from=2026-10&to=2026-10&category=주거/공과금')
  server.use(http.get('*/api/groups', () => HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'x' }, { status: 500 })))
  expect(await screen.findByText('그룹을 불러오지 못했어요.')).toBeInTheDocument()
  expect(mineRequests).toEqual([])
  await user.click(screen.getByRole('radio', { name: '내 거래' }))
  await waitFor(() => expect(mineRequests).toEqual(['month=2026-10&category=주거/공과금']))
})

it('ignores a trend saved for another group', async () => {
  const saved = { groupId: 99, preset: '12', customRange: { from: '2026-08', to: '2026-10' }, view: 'list' }
  const { router } = renderApp('/transactions')
  await screen.findByRole('radio', { name: '내 거래' })
  act(() => { void router.navigate?.('/dashboard/major', { state: { trend: saved } }) })
  expect(within(await screen.findByRole('region', { name: '대분류 추이' })).getByRole('radio', { name: '3개월' })).toBeChecked()
})

const groupCategories = [
  { type: 'EXPENSE', major: '주거/공과금', count: 3, minors: [{ minor: '관리비', count: 2 }, { minor: '', count: 1 }] },
  { type: 'EXPENSE', major: '식비', count: 1, minors: [{ minor: '외식', count: 1 }] },
  { type: 'INCOME', major: '급여', count: 1, minors: [{ minor: '', count: 1 }] },
]

it('opens the filter with only the linked category and keeps the chip until the selection changes', async () => {
  const { user, router } = renderApp('/transactions?from=2026-10&to=2026-10&category=주거/공과금')
  server.use(http.get('*/api/groups/10/categories', () => HttpResponse.json(groupCategories)))
  await screen.findByText('2건 합계')
  await user.click(screen.getByRole('button', { name: '필터, 적용됨' }))
  await user.click(await screen.findByRole('button', { name: '지출 카테고리 주거/공과금' }))
  expect(screen.getByRole('checkbox', { name: '주거/공과금' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: '식비' })).not.toBeChecked()
  await user.click(screen.getByRole('button', { name: '확인' }))
  await user.click(screen.getByRole('button', { name: '적용' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: '주거/공과금 조건 지우기' })).toBeInTheDocument()
  expect(groupRequests).toEqual(['month=2026-10&category=주거/공과금'])

  await user.click(screen.getByRole('button', { name: '필터, 적용됨' }))
  await user.click(screen.getByRole('button', { name: '지출 카테고리 주거/공과금' }))
  await user.click(screen.getByRole('checkbox', { name: '주거/공과금' }))
  await user.click(screen.getByRole('checkbox', { name: '식비' }))
  await user.click(screen.getByRole('button', { name: '확인' }))
  await user.click(screen.getByRole('button', { name: '적용' }))
  await waitFor(() => expect(groupRequests.at(-1)).toBe('month=2026-10&type=EXPENSE&exclude=EXPENSE\t주거/공과금'))
  expect(screen.queryByRole('button', { name: /조건 지우기/ })).not.toBeInTheDocument()
  await waitFor(() => expect(router.url).toBe('/transactions?from=2026-10&to=2026-10'))
  // 중간에 옛 조건과 새 필터를 섞거나 모두 뺀 요청이 없어야 한다.
  expect(groupRequests).toHaveLength(2)
})

it('shows everything selected again after the chip is cleared', async () => {
  const { user } = renderApp('/transactions?from=2026-10&to=2026-10&category=주거/공과금')
  server.use(http.get('*/api/groups/10/categories', () => HttpResponse.json(groupCategories)))
  await user.click(await screen.findByRole('button', { name: '주거/공과금 조건 지우기' }))
  await user.click(screen.getByRole('button', { name: '필터' }))
  expect(await screen.findByRole('button', { name: '지출 카테고리 전체' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '수입' })).toHaveAttribute('aria-pressed', 'true')
})
