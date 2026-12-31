import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useEffect } from 'react'
import { Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockViewport } from '../test/mockViewport'
import { renderPage } from '../test/renderPage'
import { server } from '../test/server'
import DashboardPage from './DashboardPage'

vi.mock('../common/echarts', () => ({ echarts: { init: () => ({ setOption: vi.fn(), on: vi.fn(), off: vi.fn(), resize: vi.fn(), dispose: vi.fn(), isDisposed: vi.fn(() => false), dispatchAction: vi.fn() }) } }))

const today = new Date(2026, 10, 19) // 기본 월은 지난달 2026-10
const group = { groupId: 10, name: '우리집', myRole: 'ADMIN', memberCount: 2 }
const summary = {
  month: '2026-10',
  income: 3000000,
  expense: 250000,
  byCategory: [{ category: '식비', expense: 200000 }, { category: '교통', expense: 50000 }],
  // 금액이 작은 멤버를 먼저 두어 대화상자의 금액순 정렬을 확인한다.
  byMember: [
    { userId: 2, nickname: '짝꿍', income: 0, expense: 100000 },
    { userId: 1, nickname: '나', income: 3000000, expense: 150000 },
  ],
}

function Where() {
  const { pathname, search } = useLocation()
  return <output aria-label="현재 주소">{pathname + search}</output>
}

function LocState() { return <output aria-label="이동 state">{String(useLocation().state?.focusSubcategories ?? null)}</output> }

let navigateBack: () => void
function Back() {
  const navigate = useNavigate()
  useEffect(() => { navigateBack = () => { void navigate(-1) } }, [navigate])
  return <button type="button" onClick={() => navigate(-1)}>뒤로 테스트</button>
}

function NavType() { return <output aria-label="이동 방식">{useNavigationType()}</output> }

function renderDashboard(path = '/dashboard/major') {
  return renderPage(
    <>
    <Routes>
      <Route path="/dashboard/:level?/:view?" element={<><DashboardPage today={today} /><Where /><NavType /><LocState /></>} />
    </Routes>
    <Back />
    </>,
    { groups: [group], path },
  )
}

beforeEach(() => {
  server.use(http.get('*/api/groups/10/summary/subcategories', () => HttpResponse.json([])))
  try { window.localStorage.clear() } catch { /* storage may be unavailable */ }
  server.use(http.get('*/api/groups/10/summary/trend', () => HttpResponse.json({ months: [], categories: [] })))
})

describe('DashboardPage', () => {
  it('back closes category transactions without leaving the dashboard', async () => {
    server.use(
      http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)),
      http.get('*/api/groups/10/summary/transactions', () => HttpResponse.json([])),
    )
    const { user } = renderDashboard('/dashboard/major?month=2026-10')
    await user.click(await screen.findByRole('button', { name: '식비 80% ₩ 200,000' }))
    await act(async () => navigateBack())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent('/dashboard/major?month=2026-10')
  })

  it('omits the body title and puts month picker and totals above the classification tabs', async () => {
    mockViewport(true)
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    renderDashboard('/dashboard/major?month=2026-08')
    const income = await screen.findByRole('button', { name: '수입 ₩ 3,000,000' })
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    const month = screen.getByLabelText('월')
    const menu = screen.getByRole('navigation', { name: '대시보드 메뉴' })
    const follows = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(month, income)).toBe(true)
    expect(follows(income, menu)).toBe(true)
    expect(screen.queryByText(/공개를 켠 멤버의 원화 거래/)).not.toBeInTheDocument()
  })

  it.each([false, true])('applies the address month and month picker to subcategories (narrow: %s)', async (narrow) => {
    mockViewport(narrow)
    const months: string[] = []
    const summaryMonths: string[] = []
    server.use(
      http.get('*/api/groups/10/summary', ({ request }) => {
        summaryMonths.push(new URL(request.url).searchParams.get('month')!)
        return HttpResponse.json(summary)
      }),
      http.get('*/api/groups/10/summary/subcategories', ({ request }) => {
        months.push(new URL(request.url).searchParams.get('month')!)
        return HttpResponse.json([])
      }),
    )
    const { user } = renderDashboard('/dashboard/minor?month=2026-03')
    await screen.findByText('최근 6개월에 공개된 지출이 없어요.')
    expect(months).toEqual(['2026-03'])
    expect(summaryMonths).toEqual(['2026-03'])
    expect(screen.getByRole('heading', { level: 2, name: '소분류 분포' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '수입·지출 추이' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '이전 달' }))
    await waitFor(() => expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent('/dashboard/minor?month=2026-02'))
    await waitFor(() => expect(months).toContain('2026-02'))
  })

  it('keeps the totals above the tabs when switching to the minor tab', async () => {
    mockViewport(true)
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    const { user } = renderDashboard('/dashboard/major?month=2026-10')
    const income = await screen.findByRole('button', { name: '수입 ₩ 3,000,000' })
    await user.click(within(screen.getByRole('navigation', { name: '대시보드 메뉴' })).getByRole('link', { name: '소분류' }))
    await screen.findByRole('region', { name: '소분류 분포' })
    expect(screen.getByRole('button', { name: '수입 ₩ 3,000,000' })).toBe(income)
  })

  it('opens the minor screen for a category from its transactions dialog', async () => {
    server.use(
      http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)),
      http.get('*/api/groups/10/summary/transactions', () => HttpResponse.json([])),
      http.get('*/api/groups/10/summary/subcategories', () => HttpResponse.json([
        { month: '2026-10', major: '교통', minor: '택시', expense: 5000 },
        { month: '2026-10', major: '식비', minor: '외식', expense: 30000 },
      ])),
    )
    const { user } = renderDashboard('/dashboard/major?month=2026-10')
    await user.click(await screen.findByRole('button', { name: '식비 80% ₩ 200,000' }))
    const dialog = await screen.findByRole('dialog', { name: '식비' })
    await user.click(within(dialog).getByRole('button', { name: '식비 소분류 보기' }))

    await waitFor(() => expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent(/^\/dashboard\/minor\?/))
    const url = new URL(screen.getByRole('status', { name: '현재 주소' }).textContent!, 'http://test')
    expect(url.searchParams.get('month')).toBe('2026-10')
    expect(url.searchParams.get('major')).toBe('식비')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const section = await screen.findByRole('region', { name: '소분류 분포' })
    const title = within(section).getByRole('heading', { level: 2, name: '소분류 분포' })
    expect(title).toHaveFocus()
    // 포커스 뒤 state는 소비되어(replace) 새로고침·뒤로/앞으로에서 포커스가 다시 옮겨지지 않는다.
    await waitFor(() => expect(screen.getByRole('status', { name: '이동 state' })).toHaveTextContent('null'))
    expect(screen.getByRole('status', { name: '이동 방식' })).toHaveTextContent('REPLACE')
    expect(title).toHaveFocus()
    expect(new URL(screen.getByRole('status', { name: '현재 주소' }).textContent!, 'http://test').search).toBe(url.search)
    expect(await within(section).findByText('외식')).toBeInTheDocument()
    // Select 변경은 replace이므로 뒤로 한 번이면 차트 이동 전 화면으로 돌아간다.
    await user.click(screen.getByRole('button', { name: /대분류.*필수/ }))
    await user.click(screen.getByRole('option', { name: '교통' }))
    expect(screen.getByRole('status', { name: '이동 방식' })).toHaveTextContent('REPLACE')
    expect(new URL(screen.getByRole('status', { name: '현재 주소' }).textContent!, 'http://test').searchParams.get('major')).toBe('교통')
    await user.click(screen.getByRole('button', { name: '뒤로 테스트' }))
    await waitFor(() => expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent('/dashboard/major?month=2026-10'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows member totals with an icon close button', async () => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    const { user } = renderDashboard('/dashboard/major?month=2026-10')
    await user.click(await screen.findByRole('button', { name: '수입 ₩ 3,000,000' }))
    const dialog = await screen.findByRole('dialog', { name: '멤버별 수입' })
    const close = within(dialog).getByRole('button', { name: '닫기' })
    expect(close).toHaveTextContent(/^$/)
    expect(close.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    await user.click(close)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows the selected group summary for this month', async () => {
    const months: string[] = []
    server.use(http.get('*/api/groups/10/summary', ({ request }) => {
      months.push(new URL(request.url).searchParams.get('month')!)
      return HttpResponse.json(summary)
    }))
    renderDashboard()

    const income = await screen.findByRole('button', { name: '수입 ₩ 3,000,000' })
    expect(income).toHaveTextContent('₩ 3,000,000')
    expect(income).not.toHaveTextContent('(원)')
    expect(screen.getByRole('button', { name: '지출 ₩ 250,000' })).toBeInTheDocument()
    const categories = screen.getByRole('region', { name: '대분류 분포' })
    expect(within(categories).getByRole('button', { name: '식비 80% ₩ 200,000' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '멤버별' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: '대분류 추이' })).toBeInTheDocument()
    expect(months).toEqual(['2026-10'])
  })

  it('opens per-member totals from the income and expense cards', async () => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    const { user } = renderDashboard()

    await user.click(await screen.findByRole('button', { name: '지출 ₩ 250,000' }))
    const expense = await screen.findByRole('dialog', { name: '멤버별 지출' })
    expect(within(expense).getAllByRole('row').map((r) => r.textContent)).toEqual(
      ['멤버지출', '나₩ 150,000', '짝꿍₩ 100,000', '합계₩ 250,000'])
    await user.click(within(expense).getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '수입 ₩ 3,000,000' }))
    const income = await screen.findByRole('dialog', { name: '멤버별 수입' })
    expect(within(income).getAllByRole('row').map((r) => r.textContent)).toEqual(
      ['멤버수입', '나₩ 3,000,000', '짝꿍₩ 0', '합계₩ 3,000,000'])
  })

  it('loads the previous month', async () => {
    const months: string[] = []
    server.use(http.get('*/api/groups/10/summary', ({ request }) => {
      const month = new URL(request.url).searchParams.get('month')!
      months.push(month)
      return HttpResponse.json({ ...summary, month })
    }))
    const { user } = renderDashboard()

    await screen.findByRole('button', { name: /^수입/ })
    await user.click(screen.getByRole('button', { name: '이전 달' }))

    await waitFor(() => expect(months).toContain('2026-09'))
  })

  it('keeps the totals while the previous month loads', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    const months: string[] = []
    server.use(http.get('*/api/groups/10/summary', async ({ request }) => {
      const month = new URL(request.url).searchParams.get('month')!
      months.push(month)
      if (month === '2026-09') await pending
      return HttpResponse.json({ ...summary, month })
    }))
    const { user } = renderDashboard()
    try {
      await screen.findByRole('button', { name: '수입 ₩ 3,000,000' })
      await user.click(screen.getByRole('button', { name: '이전 달' }))
      await waitFor(() => expect(months).toContain('2026-09'))
      expect(screen.getByRole('button', { name: '수입 ₩ 3,000,000' })).toBeInTheDocument()
    } finally {
      release()
    }
  })

  it('keeps trend chip choices when the dashboard month changes', async () => {
    const trendMonths: string[] = []
    server.use(
      http.get('*/api/groups/10/summary', ({ request }) => {
        const month = new URL(request.url).searchParams.get('month')!
        return HttpResponse.json({ ...summary, month })
      }),
      http.get('*/api/groups/10/summary/trend', ({ request }) => {
        trendMonths.push(new URL(request.url).searchParams.get('to')!)
        return HttpResponse.json({
          months: ['2026-09', '2026-10'],
          categories: [{ category: '식비', expenses: [1000, 2000], total: 3000 }],
        })
      }),
    )
    const { user } = renderDashboard()
    const trend = await screen.findByRole('region', { name: '대분류 추이' })
    await within(trend).findByRole('button', { name: '식비' })
    await user.click(within(trend).getByRole('button', { name: '식비' }))
    expect(within(trend).getByRole('button', { name: '식비' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(screen.getByRole('button', { name: '이전 달' }))
    await waitFor(() => expect(trendMonths).toContain('2026-09'))
    await waitFor(() => expect(within(screen.getByRole('region', { name: '대분류 추이' }))
      .getByRole('button', { name: '식비' })).toHaveAttribute('aria-pressed', 'false'))
  })

  it('puts the income and expense trend last on the major screen only, with its own range and errors', async () => {
    const totals: string[] = []
    const trends: string[] = []
    let fail = true
    const range = (request: Request) => { const p = new URL(request.url).searchParams; return `${p.get('from')}~${p.get('to')}` }
    server.use(
      http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)),
      http.get('*/api/groups/10/summary/trend', ({ request }) => {
        trends.push(range(request))
        return HttpResponse.json({ months: ['2026-10'], categories: [{ category: '식비', expenses: [2000], total: 2000 }] })
      }),
      http.get('*/api/groups/10/summary/totals', ({ request }) => {
        totals.push(range(request))
        return fail ? new HttpResponse(null, { status: 404 }) : HttpResponse.json({ months: ['2026-10'], incomes: [1000], expenses: [2000] })
      }),
    )
    const { user } = renderDashboard()
    const card = await screen.findByRole('region', { name: '수입·지출 추이' })
    const category = screen.getByRole('region', { name: '대분류 추이' })
    expect(category.nextElementSibling).toBe(card)
    expect(card.nextElementSibling).toBeNull()
    expect(category).toHaveAttribute('id', 'dashboard-trend')

    expect(await within(card).findByRole('alert')).toHaveTextContent('추이를 불러오지 못했어요.')
    expect(await within(category).findByRole('button', { name: '식비' })).toBeInTheDocument()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    fail = false
    await user.click(within(card).getByRole('button', { name: '다시 시도' }))
    expect(await within(card).findByRole('button', { name: '수입' })).toBeInTheDocument()

    await user.click(within(card).getByRole('radio', { name: '6개월' }))
    await waitFor(() => expect(totals).toContain('2026-05~2026-10'))
    expect(trends).toEqual(['2026-08~2026-10'])
    expect(within(category).getByRole('radio', { name: '3개월' })).toBeChecked()

    await user.click(within(card).getByRole('button', { name: '수입' }))
    await user.click(screen.getByRole('button', { name: '이전 달' }))
    await waitFor(() => expect(totals).toContain('2026-04~2026-09'))
    expect(await within(card).findByRole('button', { name: '수입' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('says so when nothing was shared this month', async () => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(
      { month: '2026-10', income: 0, expense: 0, byCategory: [], byMember: [] })))
    const { user } = renderDashboard()

    expect(await screen.findByText('이 달에 합칠 거래가 없어요.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '수입 ₩ 0' }))
    expect(within(await screen.findByRole('dialog', { name: '멤버별 수입' })).getByText('공개한 멤버가 없어요.')).toBeInTheDocument()
  })

  it('retries a failed summary', async () => {
    let fail = true
    server.use(http.get('*/api/groups/10/summary', () => (fail
      ? HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'x' }, { status: 500 })
      : HttpResponse.json(summary))))
    const { user } = renderDashboard()

    expect(await screen.findByText('요약을 불러오지 못했어요.')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('button', { name: /^수입/ })).toBeInTheDocument()
  })

  it('guides people without a group', async () => {
    renderPage(<Routes><Route path="/dashboard/:level?/:view?" element={<DashboardPage today={today} />} /></Routes>,
      { groups: [], path: '/dashboard/major' })

    expect(await screen.findByRole('heading', { name: '아직 속한 그룹이 없어요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '그룹 만들기' })).toHaveAttribute('href', '/groups')
  })

  it('redirects /dashboard to the major screen and keeps the month', async () => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json({ ...summary, month: '2026-08' })))
    renderDashboard('/dashboard?month=2026-08')
    await waitFor(() => expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent('/dashboard/major?month=2026-08'))
    expect(await screen.findByRole('region', { name: '대분류 분포' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '대분류 추이' })).toBeInTheDocument()
    expect(document.title).toBe('대시보드 · 대분류 · Salad Bowl')
  })

  it('reads the month from the address and writes it back when the month changes', async () => {
    const months: string[] = []
    server.use(http.get('*/api/groups/10/summary', ({ request }) => {
      const month = new URL(request.url).searchParams.get('month')!
      months.push(month)
      return HttpResponse.json({ ...summary, month })
    }))
    const { user } = renderDashboard('/dashboard/major?month=2026-08')
    await screen.findByRole('button', { name: /^수입/ })
    expect(months).toEqual(['2026-08'])
    await user.click(screen.getByRole('button', { name: '이전 달' }))
    await waitFor(() => expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent('/dashboard/major?month=2026-07'))
  })

  it('falls back to last month for a malformed month', async () => {
    const months: string[] = []
    server.use(http.get('*/api/groups/10/summary', ({ request }) => {
      months.push(new URL(request.url).searchParams.get('month')!)
      return HttpResponse.json(summary)
    }))
    renderDashboard('/dashboard/major?month=2026-13')
    await screen.findByRole('button', { name: /^수입/ })
    expect(months).toEqual(['2026-10'])
  })

  it('shows both subcategory cards on the minor screen', async () => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    renderDashboard('/dashboard/minor')
    expect(await screen.findByRole('region', { name: '소분류 분포' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '대분류 분포' })).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /^수입/ })).toBeInTheDocument()
  })

  it('scrolls to the view card again after the summary arrives', async () => {
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    server.use(http.get('*/api/groups/10/summary', async () => {
      await pending
      return HttpResponse.json({ ...summary, month: '2026-08' })
    }))
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
    const scroll = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scroll })
    try {
      renderDashboard('/dashboard/major/trend?month=2026-08')
      await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1))
      release()
      await screen.findByRole('region', { name: '대분류 분포' })
      await waitFor(() => expect(scroll).toHaveBeenCalledTimes(2))
      expect(scroll.mock.contexts[1]).toBe(document.getElementById('dashboard-trend'))
    } finally {
      release()
      if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original)
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    }
  })

  it('does not scroll to the view card again when the month changes', async () => {
    mockViewport(false)
    server.use(http.get('*/api/groups/10/summary', ({ request }) => {
      const month = new URL(request.url).searchParams.get('month')!
      return HttpResponse.json({ ...summary, month, income: month === '2026-09' ? 2000000 : 3000000 })
    }))
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
    const scroll = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scroll })
    try {
      const { user } = renderDashboard('/dashboard/major/trend?month=2026-10')
      await screen.findByRole('button', { name: '수입 ₩ 3,000,000' })
      await waitFor(() => expect(scroll).toHaveBeenCalledTimes(2))
      const calls = scroll.mock.calls.length

      await user.click(screen.getByRole('button', { name: '이전 달' }))
      await screen.findByRole('button', { name: '수입 ₩ 2,000,000' })
      expect(scroll).toHaveBeenCalledTimes(calls)
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original)
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    }
  })
})

describe('DashboardPage on a narrow screen', () => {
  beforeEach(() => { mockViewport(true) })

  it('switches levels in place, keeps the month and leaves focus on the link', async () => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    const { user } = renderDashboard('/dashboard/major?month=2026-10')
    const nav = await screen.findByRole('navigation', { name: '대시보드 메뉴' })
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['대분류', '소분류'])
    await user.click(within(nav).getByRole('link', { name: '소분류' }))
    await waitFor(() => expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent('/dashboard/minor?month=2026-10'))
    expect(screen.getByRole('status', { name: '이동 방식' })).toHaveTextContent('REPLACE')
    expect(within(screen.getByRole('navigation', { name: '대시보드 메뉴' })).getByRole('link', { name: '소분류' })).toHaveFocus()
    expect(await screen.findByRole('region', { name: '소분류 분포' })).toBeInTheDocument()
    expect(document.title).toBe('대시보드 · 소분류 · Salad Bowl')
  })

  it('redirects /dashboard to the major screen and shows both cards', async () => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    renderDashboard('/dashboard?month=2026-10')
    await waitFor(() => expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent('/dashboard/major?month=2026-10'))
    expect(await screen.findByRole('region', { name: '대분류 분포' })).toBeVisible()
    expect(screen.getByRole('region', { name: '대분류 추이' })).toBeVisible()
    expect(document.title).toBe('대시보드 · 대분류 · Salad Bowl')
  })

  it('redirects an unknown address to the major screen and keeps the search', async () => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    renderDashboard('/dashboard/oops/trend?month=2026-10&major=x')
    await waitFor(() => expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent('/dashboard/major?month=2026-10&major=x'))
    expect(screen.getByRole('status', { name: '이동 방식' })).toHaveTextContent('REPLACE')
  })

  it.each([['major', 'trend'], ['minor', 'trend'], ['major', 'share'], ['minor', 'share']])('keeps an old %s/%s address and scrolls to that card', async (level, view) => {
    server.use(http.get('*/api/groups/10/summary', () => HttpResponse.json(summary)))
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
    const scroll = vi.fn()
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scroll })
    try {
      renderDashboard(`/dashboard/${level}/${view}?month=2026-10`)
      expect(await screen.findByRole('region', { name: level === 'major' ? '대분류 분포' : '소분류 분포' })).toBeVisible()
      expect(screen.getByRole('region', { name: level === 'major' ? '대분류 추이' : '소분류 추이' })).toBeVisible()
      expect(screen.getByRole('status', { name: '현재 주소' })).toHaveTextContent(`/dashboard/${level}/${view}?month=2026-10`)
      await waitFor(() => expect(scroll).toHaveBeenCalled())
      expect(scroll.mock.contexts.at(-1)).toBe(document.getElementById(`dashboard-${view}`))
      expect(screen.getByRole('heading', { level: 2, name: level === 'major' ? '대분류 분포' : '소분류 분포' }).closest('#dashboard-share')).not.toBeNull()
      expect(screen.getByRole('heading', { level: 2, name: level === 'major' ? '대분류 추이' : '소분류 추이' }).closest('#dashboard-trend')).not.toBeNull()
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'scrollIntoView', original)
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    }
  })
})
