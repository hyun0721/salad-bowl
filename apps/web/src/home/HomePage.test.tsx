import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { Route, Routes, useLocation } from 'react-router'
import { server } from '../test/server'
import { renderPage as renderSignedIn } from '../test/renderPage'
import { serveAnalysisByYear } from '../test/taxFixtures'
import { TaxYearProvider } from '../tax/TaxYearProvider'
import { AmountMaskProvider } from '../common/AmountMask'
import { useGroups } from '../groups/GroupProvider'
import type { TransactionView } from '../transactions/transactionsApi'
import HomePage from './HomePage'

const today = new Date(2026, 9, 19) // 2026-10-19

beforeEach(() => { serveAnalysisByYear({}) })

const renderPage: typeof renderSignedIn = (ui, options) => renderSignedIn(<TaxYearProvider today={today}>{ui}</TaxYearProvider>, options)

let nextId = 1
function tx(categoryMajor: string, amount: number, extra: Partial<TransactionView> = {}): TransactionView {
  return {
    id: nextId++, ownerId: 1, ownerNickname: '나', occurredAt: '2026-09-14T12:30:00', type: 'EXPENSE', categoryMajor, categoryMinor: '',
    description: `${categoryMajor} 거래`, amount, currency: 'KRW', paymentMethod: '카드', memo: null, hidden: false, source: 'IMPORT', edited: false, editable: true, ...extra,
  }
}

function Search() {
  return <output aria-label="주소 검색어">{useLocation().search}</output>
}

function handlers({ coverage = {}, months = {} }: { coverage?: Record<string, unknown[]>; months?: Record<string, TransactionView[]> } = {}) {
  server.use(
    http.get('*/api/me/coverage', ({ request }) =>
      HttpResponse.json(coverage[new URL(request.url).searchParams.get('year') ?? ''] ?? [])),
    http.get('*/api/me/transactions', ({ request }) =>
      HttpResponse.json(months[new URL(request.url).searchParams.get('month') ?? ''] ?? [])),
  )
}

describe('HomePage', () => {
  it('shows summary cards and twelve calendar cells while both requests load', async () => {
    server.use(
      http.get('*/api/me/coverage', async () => { await delay(400); return HttpResponse.json([]) }),
      http.get('*/api/me/transactions', async () => { await delay(400); return HttpResponse.json([tx('식비', -100)]) }),
    )
    renderPage(<HomePage today={today} />)
    const summary = await screen.findByRole('region', { name: '지난달 내 요약 (2026년 9월)' })
    const coverage = screen.getByRole('region', { name: '월별 등록 현황' })
    expect(within(summary).getByRole('status').querySelectorAll('[class*="total"]')).toHaveLength(3)
    expect(within(coverage).getByRole('status').querySelectorAll('li')).toHaveLength(12)
    await within(summary).findByText('수입')
    await within(coverage).findByRole('button', { name: '2026년 9월 미등록, 올리기' })
  })

  it('puts the last month summary above the monthly coverage and drops the old cards', async () => {
    handlers({ coverage: { '2026': [{ month: '2026-09', importedCount: 168, manualCount: 2 }] } })

    renderPage(<HomePage today={today} />)

    const coverage = await screen.findByRole('region', { name: '월별 등록 현황' })
    expect(await within(coverage).findByRole('button', { name: '2026년 9월 등록됨 168건, 데이터 관리' })).toBeInTheDocument()
    expect(within(coverage).getByRole('button', { name: '2026년 8월 미등록, 올리기' })).toBeInTheDocument()
    expect(within(coverage).getByRole('button', { name: '업로드 이력' })).toBeInTheDocument()
    // 좁은 화면은 문서 순서대로 쌓인다: 지난달 요약, 소득공제, 월별 등록 현황.
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent))
      .toEqual(['지난달 내 요약 (2026년 9월)', '소득공제 추천', '월별 등록 현황'])
    expect(screen.queryByRole('region', { name: '지난달 업로드' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '업로드하기' })).not.toBeInTheDocument()
    expect(screen.queryByText('파일 올리기')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: '홈' })).toBeInTheDocument()
    expect(document.title).toBe('홈 · Salad Bowl')
  })

  it('looks up last year in January', async () => {
    handlers({ coverage: { '2025': [{ month: '2025-12', importedCount: 7, manualCount: 0 }] } })

    renderPage(<HomePage today={new Date(2026, 0, 10)} />)

    expect(await screen.findByRole('region', { name: '지난달 내 요약 (2025년 12월)' })).toBeInTheDocument()
    expect(screen.getByText('2025년')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '2025년 12월 등록됨 7건, 데이터 관리' })).toBeInTheDocument()
  })

  it('opens the upload dialog for a missing month from the address and clears it', async () => {
    handlers()

    renderPage(<><HomePage today={today} /><Search /></>, { path: '/?month=2026-09' })

    expect(await screen.findByRole('dialog', { name: '2026년 9월 데이터 업로드' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('status', { name: '주소 검색어', hidden: true })).toBeEmptyDOMElement())
  })

  it('keeps the requested month after a coverage failure and opens it on retry', async () => {
    server.use(
      http.get('*/api/me/transactions', () => HttpResponse.json([])),
      http.get('*/api/me/coverage', () => new HttpResponse(null, { status: 500 })),
    )

    const { user } = renderPage(<><HomePage today={today} /><Search /></>, { path: '/?month=2026-09' })
    const coverage = await screen.findByRole('region', { name: '월별 등록 현황' })

    await within(coverage).findByRole('alert')
    expect(screen.getByRole('status', { name: '주소 검색어' })).toHaveTextContent('?month=2026-09')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    server.use(http.get('*/api/me/coverage', () => HttpResponse.json([])))
    await user.click(within(coverage).getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('dialog', { name: '2026년 9월 데이터 업로드' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('status', { name: '주소 검색어', hidden: true })).toBeEmptyDOMElement())
  })

  it('drops the unopened month when the user moves to another year', async () => {
    server.use(
      http.get('*/api/me/transactions', () => HttpResponse.json([])),
      http.get('*/api/me/coverage', () => new HttpResponse(null, { status: 500 })),
    )
    const { user } = renderPage(<><HomePage today={today} /><Search /></>)
    const coverage = await screen.findByRole('region', { name: '월별 등록 현황' })
    const address = screen.getByRole('status', { name: '주소 검색어' })
    await within(coverage).findByRole('alert')
    await user.click(await screen.findByRole('button', { name: '9월 거래 올리기' }))
    expect(address).toHaveTextContent('?month=2026-09')
    await user.click(within(coverage).getByRole('button', { name: '이전 연도' }))
    expect(address).toBeEmptyDOMElement()

    server.use(http.get('*/api/me/coverage', () => HttpResponse.json([])))
    await user.click(screen.getByRole('button', { name: '9월 거래 올리기' }))
    expect(await screen.findByRole('dialog', { name: '2026년 9월 데이터 업로드' })).toBeInTheDocument()
  })

  it('clears the marks of another year when the upload button moves the calendar', async () => {
    const year = (y: number) => [{ month: `${y}-01`, importedCount: 1, manualCount: 0 }]
    handlers({ coverage: { '2025': year(2025), '2026': year(2026) } })
    server.use(http.post('*/api/imports', () => HttpResponse.json({ batchId: 1, totalRows: 1, createdRows: 1, updatedRows: 0, unchangedRows: 0 })))
    const { user } = renderPage(<HomePage today={today} />)
    await user.click(await screen.findByRole('button', { name: '이전 연도' }))
    await user.click(await screen.findByRole('button', { name: '2025년 2월 미등록, 올리기' }))
    const dialog = await screen.findByRole('dialog', { name: '2025년 2월 데이터 업로드' })
    await user.upload(dialog.querySelector<HTMLInputElement>('input[type="file"]')!, new File(['x'], 'a.xlsx'))
    await user.click(within(dialog).getByRole('button', { name: '업로드' }))
    await within(dialog).findByText('업로드가 끝났어요.')
    await user.click(within(dialog).getByRole('button', { name: '닫기' }))
    await user.click(await screen.findByRole('button', { name: '9월 거래 올리기' }))
    await screen.findByRole('dialog', { name: '2026년 9월 데이터 업로드' })
    expect(document.querySelectorAll('li [class*="filled"], li[class*="filled"]')).toHaveLength(0)
  })

  it('opens the month data dialog for a registered month from the address', async () => {
    handlers({ coverage: { '2026': [{ month: '2026-09', importedCount: 168, manualCount: 0 }] } })

    renderPage(<HomePage today={today} />, { path: '/?month=2026-09' })

    const dialog = await screen.findByRole('dialog', { name: '2026년 9월 데이터' })
    expect(within(dialog).getByRole('button', { name: '다시 업로드' })).toBeInTheDocument()
  })

  it('starts the calendar on the requested year', async () => {
    handlers()

    renderPage(<HomePage today={today} />, { path: '/?month=2025-11' })

    expect(await screen.findByRole('dialog', { name: '2025년 11월 데이터 업로드' })).toBeInTheDocument()
    expect(screen.getByText('2025년')).toBeInTheDocument()
  })

  it.each(['2026-12', '2026-13'])('ignores the future or invalid month %s and clears it', async (month) => {
    handlers()

    renderPage(<><HomePage today={today} /><Search /></>, { path: `/?month=${month}` })

    await screen.findByText('12월')
    await waitFor(() => expect(screen.getByRole('status', { name: '주소 검색어' })).toBeEmptyDOMElement())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('summarizes last month', async () => {
    server.use(
      http.get('*/api/me/coverage', () => HttpResponse.json([])),
      http.get('*/api/me/transactions', ({ request }) => {
        if (new URL(request.url).searchParams.get('month') !== '2026-09') return HttpResponse.json([])
        return HttpResponse.json([
          { id: 1, ownerId: 1, ownerNickname: '나', occurredAt: '2026-10-01T09:00:00', type: 'INCOME', categoryMajor: '급여', categoryMinor: '', description: '월급', amount: 3000000, currency: 'KRW', paymentMethod: '은행', memo: null, hidden: false, source: 'IMPORT', edited: false, editable: true },
          { id: 2, ownerId: 1, ownerNickname: '나', occurredAt: '2026-10-02T12:00:00', type: 'EXPENSE', categoryMajor: '식비', categoryMinor: '', description: '점심', amount: -12000, currency: 'KRW', paymentMethod: '카드', memo: null, hidden: false, source: 'IMPORT', edited: false, editable: true },
        ])
      }),
    )

    renderPage(<HomePage today={today} />)

    const summary = await screen.findByRole('region', { name: '지난달 내 요약 (2026년 9월)' })
    expect(await within(summary).findByText('₩ 3,000,000')).toBeInTheDocument()
    expect(within(summary).getByText('₩ 12,000')).toBeInTheDocument()
    expect(within(summary).queryByRole('button')).not.toBeInTheDocument()
  })

  it('keeps the summary read-only without navigating to transactions', async () => {
    handlers({ months: { '2026-09': [tx('식비', -100)] } })
    const { user } = renderPage(
      <Routes>
        <Route path="/" element={<HomePage today={today} />} />
        <Route path="/transactions" element={<p>거래 목록 화면</p>} />
      </Routes>,
    )
    const summary = await screen.findByRole('region', { name: '지난달 내 요약 (2026년 9월)' })
    await user.click(await within(summary).findByText('₩ 100'))
    await user.click(within(summary).getByText('수입'))
    expect(within(summary).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByText('거래 목록 화면')).not.toBeInTheDocument()
  })

  it('retries the summary on its own', async () => {
    let fail = true
    server.use(
      http.get('*/api/me/coverage', () => HttpResponse.json([])),
      http.get('*/api/me/transactions', () => fail
        ? HttpResponse.json({ code: 'X', message: 'x' }, { status: 500 })
        : HttpResponse.json([tx('식비', -100)])),
    )
    const { user } = renderPage(<HomePage today={today} />)

    const summary = await screen.findByRole('region', { name: '지난달 내 요약 (2026년 9월)' })
    expect(await within(summary).findByRole('alert')).toHaveTextContent('지난달 거래를 불러오지 못했어요.')
    expect(screen.queryByRole('region', { name: '지난달 지출 랭킹' })).not.toBeInTheDocument()

    fail = false
    await user.click(within(summary).getByRole('button', { name: '요약 다시 시도' }))
    expect(await within(summary).findByText('수입')).toBeInTheDocument()
    expect(within(summary).queryByRole('alert')).not.toBeInTheDocument()
  })

  const ranking = () => waitFor(() => {
    const card = screen.getByRole('region', { name: '지난달 지출 랭킹' })
    expect(within(card).queryByRole('status')).not.toBeInTheDocument()
    return card
  })
  const names = (card: HTMLElement) => within(within(card).getByRole('list')).getAllByRole('button').map((row) => row.getAttribute('aria-label'))

  it('ranks the top five categories by net KRW expense and compares them with the month before', async () => {
    handlers({ months: {
      '2026-09': [
        tx('쇼핑', -500_000), tx('쇼핑', 100_000), tx('식비', -300_000, { hidden: true }), tx('', -200_000), tx('미분류', -50_000), tx('교통', -90_000),
        tx('의료', -80_000), tx('문화', -80_000), tx('환불', -1_000), tx('환불', 5_000),
        tx('여행', -900_000, { currency: 'USD' }), tx('이체', -900_000, { type: 'TRANSFER' }), tx('급여', 3_000_000, { type: 'INCOME' }),
      ],
      '2026-08': [tx('쇼핑', -84_500), tx('식비', -394_600), tx('교통', -90_000), tx('의료', 10_000)],
    } })
    renderPage(<HomePage today={today} />)
    const card = await ranking()
    await within(card).findByText('금액 아래는 전월과의 차이예요.')
    expect(names(card)).toEqual([
      '쇼핑 ₩ 400,000, 전월 대비 ₩ 315,500 증가',
      '식비 ₩ 300,000, 전월 대비 ₩ 94,600 감소',
      '미분류 ₩ 250,000, 전월 대비 신규 지출',
      '교통 ₩ 90,000, 전월과 같음',
      '문화 ₩ 80,000, 전월 대비 신규 지출',
    ])
    const rows = within(card).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('+₩ 315,500 ↑')
    expect(rows[1]).toHaveTextContent('-₩ 94,600 ↓')
    expect(rows[2]).toHaveTextContent('신규')
    expect(rows[3]).toHaveTextContent('전월과 같음')
    // 문서 순서가 좁은 화면 순서다.
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent))
      .toEqual(['지난달 내 요약 (2026년 9월)', '지난달 지출 랭킹', '소득공제 추천', '월별 등록 현황'])
  })

  it('ranks single transactions without refunds and opens the picked one', async () => {
    handlers({ months: { '2026-09': [
      tx('쇼핑', -500, { description: '나중' }), tx('온라인쇼핑', -900, { description: '노트북' }), tx('쇼핑', -500, { description: '가방' }), tx('쇼핑', 800, { description: '환불' }),
    ], '2026-08': [tx('쇼핑', -1)] } })
    server.use(
      http.get('*/api/me/categories', () => HttpResponse.json([])),
      http.get('*/api/transactions/:id/audits', () => HttpResponse.json([])),
    )
    const { user } = renderPage(<HomePage today={today} />)
    const card = await ranking()
    await user.click(within(card).getByRole('radio', { name: '거래' }))
    expect(names(card)).toEqual(['노트북 ₩ 900, 9월 14일 · 온라인쇼핑', '가방 ₩ 500, 9월 14일 · 쇼핑', '나중 ₩ 500, 9월 14일 · 쇼핑'])
    expect(within(card).queryByText('금액 아래는 전월과의 차이예요.')).not.toBeInTheDocument()
    const row = within(card).getByRole('button', { name: /^노트북/ })
    await user.click(row)
    const dialog = await screen.findByRole('dialog', { name: '노트북' })
    expect(within(dialog).getByText('-₩ 900')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(row).toHaveFocus())
  })

  it('opens my transactions of a category with the ranked total and refreshes after an edit', async () => {
    const months = { '2026-09': [tx('쇼핑', -500, { description: '가방' }), tx('쇼핑', 100, { description: '반품' }), tx('쇼핑', -70, { currency: 'USD' }), tx('식비', -300)] }
    handlers({ months })
    const requested: (string | null)[] = []
    server.use(
      http.get('*/api/me/transactions', ({ request }) => {
        const params = new URL(request.url).searchParams
        if (params.get('month') !== '2026-09') return HttpResponse.json([])
        requested.push(params.get('sort'))
        return HttpResponse.json(months['2026-09'])
      }),
      http.get('*/api/me/categories', () => HttpResponse.json([])),
      http.get('*/api/transactions/:id/audits', () => HttpResponse.json([])),
      http.patch('*/api/transactions/:id', () => {
        months['2026-09'] = months['2026-09'].filter((t) => t.categoryMajor !== '쇼핑')
        return HttpResponse.json(tx('쇼핑', -500, { type: 'TRANSFER' }))
      }),
    )
    const { user } = renderPage(<HomePage today={today} />)
    const card = await ranking()
    await user.click(within(card).getByRole('button', { name: '쇼핑 ₩ 400' }))
    const dialog = await screen.findByRole('dialog', { name: '쇼핑' })
    expect(within(dialog).getByText('2건 · 합계 ₩ 400')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '정렬, 최신순' }))
    await user.click(screen.getByRole('radio', { name: '금액 큰 순' }))
    await user.click(screen.getByRole('button', { name: '적용' }))
    await waitFor(() => expect(requested).toContain('AMOUNT_DESC'))
    expect(await within(dialog).findByText('2건 · 합계 ₩ 400')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('row', { name: /가방/ }))
    await user.type(within(dialog).getByLabelText('메모'), '선물')
    await user.click(within(dialog).getByRole('button', { name: '저장' }))
    expect(await within(dialog).findByText('0건 · 합계 ₩ 0')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(names(card)).toEqual(['식비 ₩ 300']))
    // 연 행이 사라졌으면 항상 남아 있는 요약 제목이 포커스를 받는다.
    await waitFor(() => expect(screen.getByRole('heading', { name: '지난달 내 요약 (2026년 9월)' })).toHaveFocus())
  })

  it('moves focus to the summary after deleting the only transaction of last month', async () => {
    const months = { '2026-09': [tx('식비', -300, { description: '점심', source: 'MANUAL' })] }
    handlers({ months })
    server.use(
      http.get('*/api/me/categories', () => HttpResponse.json([])),
      http.get('*/api/transactions/:id/audits', () => HttpResponse.json([])),
      http.delete('*/api/transactions/:id', () => { months['2026-09'] = []; return new HttpResponse(null, { status: 204 }) }),
    )
    const { user } = renderPage(<HomePage today={today} />)
    const card = await ranking()
    await user.click(within(card).getByRole('radio', { name: '거래' }))
    await user.click(within(card).getByRole('button', { name: /^점심/ }))
    await user.click(within(await screen.findByRole('dialog', { name: '점심' })).getByRole('button', { name: /삭제/ }))
    await user.click(await screen.findByRole('button', { name: '삭제 확인' }))
    await screen.findByRole('button', { name: '9월 거래 올리기' })
    await waitFor(() => expect(screen.getByRole('heading', { name: '지난달 내 요약 (2026년 9월)' })).toHaveFocus())
  })

  it('shows the received category list without asking the server again', async () => {
    handlers({ months: { '2026-09': [tx('식비', -300)] } })
    const { user } = renderPage(<HomePage today={today} />)
    const card = await ranking()
    let calls = 0
    server.use(http.get('*/api/me/transactions', () => { calls += 1; return new HttpResponse(null, { status: 500 }) }))
    await user.click(within(card).getByRole('button', { name: /^식비/ }))
    const dialog = await screen.findByRole('dialog', { name: '식비' })
    expect(within(dialog).getByText('1건 · 합계 ₩ 300')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls).toBe(0)
  })

  it('says refunds cancelled the expense when no category has any left', async () => {
    handlers({ months: { '2026-09': [tx('쇼핑', -500), tx('쇼핑', 800)] } })
    const { user } = renderPage(<HomePage today={today} />)
    const card = await ranking()
    expect(within(card).getByText('환불을 빼면 남는 지출이 없어요.')).toBeInTheDocument()
    await user.click(within(card).getByRole('radio', { name: '거래' }))
    expect(names(card)).toEqual(['쇼핑 거래 ₩ 500, 9월 14일 · 쇼핑'])
  })

  it.each([
    ['더 썼을 때', [tx('식비', -300)], [tx('식비', -100)], '전월보다 ₩ 200 더 썼어요.'],
    ['덜 썼을 때', [tx('식비', -100)], [tx('식비', -300)], '전월보다 ₩ 200 덜 썼어요.'],
    ['같을 때', [tx('식비', -100)], [tx('교통', -100)], '지출이 전월과 같아요.'],
    ['환불이 더 큰 달', [tx('식비', 100)], [tx('식비', -300)], '전월보다 ₩ 400 덜 썼어요.'],
    ['전월에 환불이 더 컸을 때', [tx('식비', -100)], [tx('식비', 300)], '전월보다 ₩ 400 더 썼어요.'],
  ])('compares the expense with the month before: %s', async (_name, last, before, text) => {
    handlers({ months: { '2026-09': last, '2026-08': before } })
    renderPage(<HomePage today={today} />)
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it.each([200, 500])('hides only the comparison without the month before (status %s)', async (status) => {
    server.use(
      http.get('*/api/me/coverage', () => HttpResponse.json([])),
      http.get('*/api/me/transactions', ({ request }) => new URL(request.url).searchParams.get('month') === '2026-09'
        ? HttpResponse.json([tx('식비', -100)]) : HttpResponse.json([], { status })),
    )
    renderPage(<HomePage today={today} />)
    const card = await ranking()
    await waitFor(() => expect(document.querySelector('[class*="block"]')).toBeNull())
    expect(names(card)).toEqual(['식비 ₩ 100'])
    expect(screen.queryByText(/전월/)).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says there was no expense when last month has only other transactions', async () => {
    handlers({ months: { '2026-09': [tx('급여', 100, { type: 'INCOME' })] } })
    renderPage(<HomePage today={today} />)
    const card = await ranking()
    expect(within(card).getByText('지난달 지출이 없어요.')).toBeInTheDocument()
    expect(within(card).getAllByRole('radio')).toHaveLength(3)
    expect(within(card).queryByRole('list')).not.toBeInTheDocument()
  })

  it('compares December with November in January', async () => {
    handlers({ months: { '2025-12': [tx('식비', -300)], '2025-11': [tx('식비', -100)] } })
    renderPage(<HomePage today={new Date(2026, 0, 10)} />)
    expect(await screen.findByText('전월보다 ₩ 200 더 썼어요.')).toBeInTheDocument()
    expect(names(await ranking())).toEqual(['식비 ₩ 300, 전월 대비 ₩ 200 증가'])
  })

  it('masks every amount on the page and in accessible names', async () => {
    localStorage.setItem('saladbowl.amountMask', JSON.stringify({ EXPENSE: true, INCOME: true }))
    handlers({ months: { '2026-09': [tx('식비', -300)], '2026-08': [tx('식비', -100)] } })
    const { user } = renderPage(<AmountMaskProvider><HomePage today={today} /></AmountMaskProvider>)
    const card = await ranking()
    await within(card).findByText('금액 아래는 전월과의 차이예요.')
    expect(names(card)).toEqual(['식비 금액 숨김, 전월 대비 금액 숨김 증가'])
    expect(screen.getByText(/전월보다/)).toHaveTextContent('전월보다 ₩ ••••• 더 썼어요.')
    await user.click(within(card).getByRole('radio', { name: '거래' }))
    expect(names(card)).toEqual(['식비 거래 금액 숨김, 9월 14일 · 식비'])
    expect(document.body).not.toHaveTextContent(/₩ \d/)
  })

  it('offers the upload of last month instead of a zero summary, even from another year', async () => {
    const months: Record<string, TransactionView[]> = {}
    handlers({ months })
    server.use(http.post('*/api/imports', () => {
      months['2026-09'] = [tx('식비', -300)]
      return HttpResponse.json({ batchId: 1, totalRows: 1, createdRows: 1, updatedRows: 0, unchangedRows: 0 })
    }))
    const { user } = renderPage(<HomePage today={today} />)
    const summary = await screen.findByRole('region', { name: '지난달 내 요약 (2026년 9월)' })
    expect(await within(summary).findByText('9월 거래를 올리면 요약과 랭킹을 볼 수 있어요.')).toBeInTheDocument()
    expect(within(summary).queryByText('수입')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '지난달 지출 랭킹' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '이전 연도' }))
    await user.click(within(summary).getByRole('button', { name: '9월 거래 올리기' }))
    const dialog = await screen.findByRole('dialog', { name: '2026년 9월 데이터 업로드' })
    await user.upload(dialog.querySelector<HTMLInputElement>('input[type="file"]')!, new File(['x'], 'a.xlsx'))
    await user.click(within(dialog).getByRole('button', { name: '업로드' }))
    await within(dialog).findByText('업로드가 끝났어요.')
    await user.click(within(dialog).getByRole('button', { name: '닫기' }))
    expect(await within(summary).findByText('₩ 300')).toBeInTheDocument()
    expect(names(await ranking())).toEqual(['식비 ₩ 300'])
    await waitFor(() => expect(screen.getByRole('heading', { name: '월별 등록 현황' })).toHaveFocus())
  })
})

const groups = [{ groupId: 1, name: '우리집', role: 'ADMIN' }, { groupId: 2, name: '친구', role: 'MEMBER' }]
const groupSummary = (byCategory = [{ category: '식비', expense: 300 }], income = 0) => ({ month: '2026-09', income, expense: byCategory.reduce((sum, row) => sum + row.expense, 0), byCategory, byMember: [] })
function GroupSwitch() {
  const { groups, selectGroup } = useGroups()
  return groups.map(({ groupId, name }) => <button key={groupId} type="button" onClick={() => selectGroup(groupId)}>{name} 선택</button>)
}
async function groupCard(user: ReturnType<typeof renderPage>['user']) {
  await user.click(await screen.findByRole('radio', { name: '그룹' }))
  return screen.getByRole('region', { name: '지난달 지출 랭킹' })
}

describe('home group ranking', () => {
  beforeEach(() => {
    handlers({ months: { '2026-09': [tx('내 분류', -10)] } })
  })

  it('requests only on the group tab, shares summary cache keys, and ranks five rows with comparisons', async () => {
    const requests: string[] = []
    server.use(http.get('*/api/groups/:id/summary', ({ request }) => {
      const month = new URL(request.url).searchParams.get('month')!
      requests.push(month)
      return HttpResponse.json(month === '2026-08' ? groupSummary([{ category: '쇼핑', expense: 100 }, { category: '식비', expense: 400 }, { category: '교통', expense: 90 }]) : groupSummary([
        { category: '쇼핑', expense: 500 }, { category: '식비', expense: 300 }, { category: '주거', expense: 200 },
        { category: '교통', expense: 90 }, { category: '의료', expense: 80 }, { category: '문화', expense: 80 }, { category: '환불', expense: -10 },
      ]))
    }))
    const { user, client } = renderPage(<HomePage today={today} />, { groups })
    await user.click(await screen.findByRole('radio', { name: '거래' }))
    const card = screen.getByRole('region', { name: '지난달 지출 랭킹' })
    expect(requests).toEqual([])
    await user.click(within(card).getByRole('radio', { name: '그룹' }))
    await within(card).findByText('우리집 그룹 합계예요. 금액 아래는 전월과의 차이예요.')
    expect(within(card).getAllByRole('listitem').map((row) => within(row).getByRole('button').getAttribute('aria-label'))).toEqual([
      '쇼핑 ₩ 500, 전월 대비 ₩ 400 증가', '식비 ₩ 300, 전월 대비 ₩ 100 감소', '주거 ₩ 200, 전월 대비 신규 지출', '교통 ₩ 90, 전월과 같음', '문화 ₩ 80, 전월 대비 신규 지출',
    ])
    expect(requests.sort()).toEqual(['2026-08', '2026-09'])
    expect(client.getQueryData(['summary', 1, '2026-09'])).toBeDefined()
  })

  it.each([200, 500])('hides comparison for an empty or failed previous month (%s)', async (status) => {
    server.use(http.get('*/api/groups/:id/summary', ({ request }) => new URL(request.url).searchParams.get('month') === '2026-08'
      ? HttpResponse.json(groupSummary([]), { status }) : HttpResponse.json(groupSummary())))
    const { user } = renderPage(<HomePage today={today} />, { groups })
    const card = await groupCard(user)
    await within(card).findByRole('button', { name: '식비 ₩ 300' })
    await waitFor(() => expect(card.querySelector('[class*="block"]')).toBeNull())
    expect(within(card).getByText('우리집 그룹 합계예요.')).toBeInTheDocument()
    expect(within(card).queryByText(/전월/)).not.toBeInTheDocument()
    expect(within(card).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows comparison placeholders while the previous month loads', async () => {
    server.use(http.get('*/api/groups/:id/summary', async ({ request }) => {
      if (new URL(request.url).searchParams.get('month') === '2026-08') await delay(300)
      return HttpResponse.json(groupSummary())
    }))
    const { user } = renderPage(<HomePage today={today} />, { groups })
    const card = await groupCard(user)
    await within(card).findByRole('button', { name: '식비 ₩ 300' })
    expect(card.querySelector('[class*="change"][class*="block"]')).not.toBeNull()
    await within(card).findByRole('button', { name: '식비 ₩ 300, 전월과 같음' })
  })

  it('offers group creation without a group', async () => {
    const { user } = renderPage(<HomePage today={today} />)
    const card = await groupCard(user)
    expect(within(card).getByText('그룹에 속하면 그룹 지출 랭킹을 볼 수 있어요.')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: '그룹 만들기' })).toHaveAttribute('href', '/groups')
  })

  it('shows group-list loading and retries its error without claiming there is no group', async () => {
    const { user } = renderPage(<HomePage today={today} />, { groups })
    server.use(http.get('*/api/groups', async () => { await delay(300); return new HttpResponse(null, { status: 500 }) }))
    const card = await groupCard(user)
    expect(within(card).getByRole('status')).toBeInTheDocument()
    expect(within(card).queryByText(/그룹에 속하면/)).not.toBeInTheDocument()
    expect(await within(card).findByRole('alert')).toHaveTextContent('그룹 지출을 불러오지 못했어요.')
    server.use(http.get('*/api/groups', () => HttpResponse.json([])))
    await user.click(within(card).getByRole('button', { name: '다시 시도' }))
    await within(card).findByRole('link', { name: '그룹 만들기' })
  })

  it('retries a summary failure and retains received rows on a refetch failure', async () => {
    server.use(http.get('*/api/groups/:id/summary', () => new HttpResponse(null, { status: 500 })))
    const { user, client } = renderPage(<HomePage today={today} />, { groups })
    const card = await groupCard(user)
    expect(await within(card).findByRole('alert')).toHaveTextContent('그룹 지출을 불러오지 못했어요.')
    server.use(http.get('*/api/groups/:id/summary', () => HttpResponse.json(groupSummary())))
    await user.click(within(card).getByRole('button', { name: '다시 시도' }))
    await within(card).findByRole('button', { name: /^식비 ₩ 300/ })
    server.use(http.get('*/api/groups/:id/summary', () => new HttpResponse(null, { status: 500 })))
    await client.invalidateQueries({ queryKey: ['summary', 1, '2026-09'] })
    expect(within(card).getByRole('button', { name: /^식비 ₩ 300/ })).toBeInTheDocument()
  })

  it.each([
    [[], '지난달 그룹 지출이 없어요.'],
    [[{ category: '쇼핑', expense: -100 }], '환불을 빼면 남는 지출이 없어요.'],
  ])('shows the empty state and group name for %j', async (categories, message) => {
    handlers({ months: { '2026-09': [tx('급여', 1000, { type: 'INCOME' })] } })
    server.use(http.get('*/api/groups/:id/summary', () => HttpResponse.json(groupSummary(categories))))
    const { user } = renderPage(<HomePage today={today} />, { groups })
    const card = await groupCard(user)
    expect(await within(card).findByText(message)).toBeInTheDocument()
    expect(within(card).getByText('우리집 그룹 합계예요.')).toBeInTheDocument()
  })

  it('keeps the tab but clears the old amount and open category on group changes', async () => {
    server.use(
      http.get('*/api/groups/:id/summary', async ({ params }) => {
        if (params.id === '2') await delay(200)
        return HttpResponse.json(groupSummary([{ category: params.id === '1' ? '식비' : '교통', expense: params.id === '1' ? 300 : 900 }]))
      }),
      http.get('*/api/groups/:id/summary/transactions', () => HttpResponse.json([])),
    )
    const { user } = renderPage(<><GroupSwitch /><HomePage today={today} /></>, { groups })
    const card = await groupCard(user)
    await user.click(await within(card).findByRole('button', { name: /^식비/ }))
    await screen.findByRole('dialog', { name: '식비' })
    // user.click은 창 바깥 누르기로 창을 닫을 수 있어 click 이벤트만 보낸다.
    fireEvent.click(screen.getByRole('button', { name: '친구 선택', hidden: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(card).getByRole('radio', { name: '그룹' })).toBeChecked()
    expect(within(card).queryByRole('button', { name: /^식비/ })).not.toBeInTheDocument()
    await within(card).findByRole('button', { name: /^교통 ₩ 900/ })
    expect(within(card).getByText(/친구 그룹 합계예요/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '우리집 선택' }))
    await within(card).findByRole('button', { name: /^식비 ₩ 300/ })
    expect(within(card).getByText(/우리집 그룹 합계예요/)).toBeInTheDocument()
    expect(within(card).getByRole('radio', { name: '그룹' })).toBeChecked()
    expect(within(card).queryByRole('button', { name: /^교통/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the ranking and the open category when refetching the group list fails', async () => {
    server.use(
      http.get('*/api/groups/:id/summary', () => HttpResponse.json(groupSummary())),
      http.get('*/api/groups/:id/summary/transactions', () => HttpResponse.json([])),
    )
    const { user, client } = renderPage(<HomePage today={today} />, { groups })
    const card = await groupCard(user)
    await user.click(await within(card).findByRole('button', { name: /^식비/ }))
    await screen.findByRole('dialog', { name: '식비' })
    server.use(http.get('*/api/groups', () => new HttpResponse(null, { status: 500 })))
    await client.invalidateQueries({ queryKey: ['groups'] })
    await waitFor(() => expect(client.getQueryState(['groups'])?.status).toBe('error'))
    expect(screen.getByRole('dialog', { name: '식비' })).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: /^식비 ₩ 300/, hidden: true })).toBeInTheDocument()
    expect(within(card).queryByRole('alert', { hidden: true })).not.toBeInTheDocument()
  })

  it('refreshes the group ranking after an upload', async () => {
    let expense = 300
    server.use(
      http.get('*/api/groups/:id/summary', () => HttpResponse.json(groupSummary([{ category: '식비', expense }]))),
      http.post('*/api/imports', () => {
        expense = 700
        return HttpResponse.json({ batchId: 1, totalRows: 1, createdRows: 1, updatedRows: 0, unchangedRows: 0 })
      }),
    )
    const { user } = renderPage(<HomePage today={today} />, { groups })
    const card = await groupCard(user)
    await within(card).findByRole('button', { name: /^식비 ₩ 300/ })
    await user.click(screen.getByRole('button', { name: '2026년 9월 미등록, 올리기' }))
    const upload = await screen.findByRole('dialog', { name: '2026년 9월 데이터 업로드' })
    await user.upload(upload.querySelector<HTMLInputElement>('input[type="file"]')!, new File(['x'], 'a.xlsx'))
    await user.click(within(upload).getByRole('button', { name: '업로드' }))
    await within(upload).findByText('업로드가 끝났어요.')
    await user.click(within(upload).getByRole('button', { name: '닫기' }))
    await within(card).findByRole('button', { name: /^식비 ₩ 700/ })
  })

  it('opens group category transactions, keeps the empty dialog after deletion and restores fallback focus', async () => {
    let items = [tx('식비', -300, { description: '그룹 점심', source: 'MANUAL' })]
    const requested: string[] = []
    server.use(
      http.get('*/api/groups/:id/summary', () => HttpResponse.json(groupSummary(items.length ? undefined : []))),
      http.get('*/api/groups/:id/summary/transactions', ({ request }) => { requested.push(request.url); return HttpResponse.json(items) }),
      http.get('*/api/me/categories', () => HttpResponse.json([])),
      http.get('*/api/transactions/:id/audits', () => HttpResponse.json([])),
      http.delete('*/api/transactions/:id', () => { items = []; return new HttpResponse(null, { status: 204 }) }),
    )
    const { user } = renderPage(<HomePage today={today} />, { groups })
    const card = await groupCard(user)
    await user.click(await within(card).findByRole('button', { name: /^식비/ }))
    const dialog = await screen.findByRole('dialog', { name: '식비' })
    await within(dialog).findByText('1건 · 합계 ₩ 300')
    expect(requested[0]).toContain('/groups/1/summary/transactions?month=2026-09&category=')
    expect(new URL(requested[0]).searchParams.get('category')).toBe('식비')
    await user.click(within(dialog).getByRole('row', { name: /그룹 점심/ }))
    await user.click(within(dialog).getByRole('button', { name: /삭제/ }))
    await user.click(await screen.findByRole('button', { name: '삭제 확인' }))
    await within(dialog).findByText('0건 · 합계 ₩ 0')
    expect(within(card).getByText('지난달 그룹 지출이 없어요.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: '지난달 내 요약 (2026년 9월)' })).toHaveFocus())
  })

  it('masks group row amounts and accessible comparisons', async () => {
    localStorage.setItem('saladbowl.amountMask', JSON.stringify({ EXPENSE: true }))
    server.use(http.get('*/api/groups/:id/summary', ({ request }) => HttpResponse.json(groupSummary([{ category: '식비', expense: new URL(request.url).searchParams.get('month') === '2026-09' ? 300 : 100 }]))))
    const { user } = renderPage(<AmountMaskProvider><HomePage today={today} /></AmountMaskProvider>, { groups })
    const card = await groupCard(user)
    await within(card).findByRole('button', { name: '식비 금액 숨김, 전월 대비 금액 숨김 증가' })
    expect(card).not.toHaveTextContent(/₩ \d/)
  })
})
