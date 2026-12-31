import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { Link, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { AmountMaskProvider } from '../common/AmountMask'
import type { TaxAnalysisView } from '../tax/taxApi'
import { TaxYearProvider, useTaxYear } from '../tax/TaxYearProvider'
import { renderPage } from '../test/renderPage'
import { server } from '../test/server'
import { analysisView, law2026, serveAnalysisByYear } from '../test/taxFixtures'
import HomePage from './HomePage'

const december = new Date('2026-12-05T09:00:00+09:00')
const newYear = new Date('2027-01-01T00:00:00+09:00')

beforeEach(() => {
  localStorage.clear()
  server.use(
    http.get('*/api/me/coverage', () => HttpResponse.json([])),
    http.get('*/api/me/transactions', () => HttpResponse.json([])),
  )
})

/** 소득공제 화면 자리. 기억하는 연도를 보이고 다른 연도를 고를 수 있다. */
function TaxStub({ name }: { name: string }) {
  const { year } = useTaxYear()
  return <><p>{name} {year}</p><Link to="/">홈으로</Link></>
}

function YearPicker() {
  const { choices, setYear } = useTaxYear()
  return <>{choices.map((year) => <button key={year} type="button" onClick={() => setYear(year)}>고른 연도 {year}</button>)}</>
}

function renderHome(today = december) {
  return renderPage(
    <AmountMaskProvider>
      <TaxYearProvider today={today}>
        <YearPicker />
        <Routes>
          <Route path="/" element={<HomePage today={today} />} />
          <Route path="/tax/analysis" element={<TaxStub name="분석" />} />
          <Route path="/tax/inputs" element={<TaxStub name="입력자료" />} />
        </Routes>
      </TaxYearProvider>
    </AmountMaskProvider>,
  )
}

const ready = (overrides: Partial<TaxAnalysisView> = {}) =>
  analysisView({ asOfDateMin: '2026-11-30', asOfDateMax: '2026-11-30', forecast: null, ...overrides })
const noInput = (overrides: Partial<TaxAnalysisView> = {}) =>
  ready({ status: 'NO_INPUT', guide: null, asOfDateMin: null, asOfDateMax: null, ...overrides })
const forecast = analysisView().forecast!
const card = (name = '소득공제 추천') => screen.findByRole('region', { name })

describe('TaxCard — 올해 결론', () => {
  it.each([
    ['DEBIT_CASH', null, '체크카드·현금영수증이 유리해요', '공제율 30% · 신용카드 15%'],
    ['CREDIT_ROOM_THEN_DEBIT_CASH', 3_500_000, '체크카드·현금영수증이 유리해요', '신용카드도 ₩ 3,500,000까지는 공제액이 같아요'],
    ['CREDIT', null, '신용카드가 유리해요', '공제율 15% · 체크카드·현금영수증 30%'],
    ['SAME_RATE', null, '어느 결제수단이든 같아요', '공제율 15%'],
    ['LIMIT_REACHED', null, '어느 결제수단이든 같아요', '이 지출로는 공제액이 더 늘지 않아요'],
  ] as const)('shows the %s guide with its basis date', async (code, creditRoom, method, note) => {
    const calls = serveAnalysisByYear({ 2026: ready({ guide: { code, creditRoom } }) })
    renderHome()

    const tax = within(await card())
    expect((await tax.findByText('앞으로 일반 지출은')).nextElementSibling).toHaveTextContent(method)
    expect(tax.getByText(note)).toBeInTheDocument()
    expect(tax.getByText('2026년')).toBeInTheDocument()
    expect(tax.getByText('11월 30일 입력자료 기준')).toBeInTheDocument()
    expect(calls).toEqual(['analysis 2026'])
  })

  it('prefers the conclusion for the remaining plans, like the recommendation screen', async () => {
    serveAnalysisByYear({ 2026: ready({ forecast, guide: { code: 'CREDIT', creditRoom: null } }) })
    renderHome()

    const tax = within(await card())
    expect((await tax.findByText('아직 안 정한 일반 지출은')).nextElementSibling).toHaveTextContent('체크카드·현금영수증이 유리해요')
    expect(tax.getByText('지금 비율대로 쓸 때보다 소득공제액이 ₩ 152,728 늘어나요.')).toBeInTheDocument()
    expect(tax.queryByText('신용카드가 유리해요')).not.toBeInTheDocument()
  })

  it('falls back to the current guide when every plan already has its method', async () => {
    serveAnalysisByYear({ 2026: ready({ forecast: { ...forecast, advice: [{ itemId: 1, code: 'DECIDED' }] } }) })
    renderHome()

    expect(await within(await card()).findByText('앞으로 일반 지출은')).toBeInTheDocument()
  })

  it('names the spending categories the way the law groups them', async () => {
    serveAnalysisByYear({ 2026: ready({ deduction: { ...ready().deduction!, transitByMethod: true, cultureByMethod: true } }) })
    renderHome()

    expect(await within(await card()).findByText('앞으로 일반·대중교통·문화체육 지출은')).toBeInTheDocument()
  })

  it('marks different basis dates as an estimate', async () => {
    serveAnalysisByYear({ 2026: ready({ estimated: true, asOfDateMin: '2026-10-31' }) })
    renderHome()

    expect((await within(await card()).findByText('추정')).parentElement).toHaveTextContent('추정 10월 31일 ~ 11월 30일 입력자료 기준')
  })

  it('says so when only the spending plan supports the conclusion', async () => {
    const calls = serveAnalysisByYear({ 2026: noInput({ forecast }) })
    renderHome()

    const tax = within(await card())
    expect(await tax.findByText('지출계획만 반영한 예상이에요.')).toBeInTheDocument()
    expect(tax.getByText('체크카드·현금영수증이 유리해요')).toBeInTheDocument()
    expect(tax.queryByText(/지금 비율대로|입력자료 기준/)).not.toBeInTheDocument()
    expect(calls).toEqual(['analysis 2026'])
  })

  it.each([
    ['the guide', { 2026: ready({ guide: { code: 'CREDIT_ROOM_THEN_DEBIT_CASH', creditRoom: 3_500_000 } }) }, december, '신용카드도 ₩ •••••까지는 공제액이 같아요'],
    ['the remaining plans', { 2026: ready({ forecast }) }, december, '소득공제액이 ₩ ••••• 늘어나요.'],
    ['the result of last year', { 2026: ready() }, newYear, '₩ •••••'],
  ] as const)('hides the amount of %s, also from assistive technology', async (_name, analyses, now, text) => {
    localStorage.setItem('saladbowl.amountMask', JSON.stringify({ EXPENSE: true }))
    serveAnalysisByYear(analyses)
    renderHome(now)

    const region = await screen.findByRole('region', { name: /^소득공제/ })
    expect(await within(region).findByRole('img', { name: '금액 숨김' })).toBeInTheDocument()
    expect(region).toHaveTextContent(text)
    expect(region).not.toHaveTextContent(/₩ \d/)
  })
})

describe('TaxCard — 결론이 없을 때', () => {
  it('counts the blanks to fill', async () => {
    const calls = serveAnalysisByYear({ 2026: ready({ status: 'INCOMPLETE', blankCount: 3, guide: null, deduction: null, lawRates: null }) })
    renderHome()

    const tax = within(await card())
    expect(await tax.findByText('빈 칸 3개를 채우면 유리한 결제수단을 알려드려요.')).toBeInTheDocument()
    expect(tax.getByRole('link', { name: '입력자료로 가기' })).toHaveAttribute('href', '/tax/inputs')
    expect(tax.queryByRole('link', { name: '분석 보기' })).not.toBeInTheDocument()
    expect(calls).toEqual(['analysis 2026'])
  })

  it('does not promise a conclusion for the blanks while the law is missing', async () => {
    serveAnalysisByYear({ 2026: ready({ status: 'INCOMPLETE', blankCount: 3, guide: null, deduction: null, lawRates: null, law: null }) })
    renderHome()

    expect(await within(await card()).findByText('빈 칸 3개를 채워 두면, 2026년 귀속 세법이 등록된 뒤 추천을 보여드려요.')).toBeInTheDocument()
  })

  it('waits for the law without a button', async () => {
    serveAnalysisByYear({ 2026: ready({ status: 'LAW_PENDING', guide: null, deduction: null, lawRates: null, law: null }) })
    renderHome()

    const tax = within(await card())
    expect(await tax.findByText('2026년 귀속 세법이 등록되면 추천을 보여드려요. 저장한 자료는 남아요.')).toBeInTheDocument()
    expect(tax.queryByRole('link')).not.toBeInTheDocument()
  })

  it.each([
    ['no record', undefined, ['analysis 2026', 'analysis 2025', 'law 2026']],
    ['a record without inputs', noInput(), ['analysis 2026', 'analysis 2025']],
    ['only plans with a method', noInput({ forecast: { ...forecast, advice: [{ itemId: 1, code: 'DECIDED' }] } }), ['analysis 2026', 'analysis 2025']],
  ])('asks for the inputs with %s', async (_name, analysis, expected) => {
    const calls = serveAnalysisByYear(analysis ? { 2026: analysis } : {}, { 2026: law2026 })
    renderHome()

    const tax = within(await card())
    expect(await tax.findByText('총급여와 쓴 금액을 넣으면 유리한 결제수단을 알려드려요.')).toBeInTheDocument()
    expect(tax.getByRole('link', { name: '입력자료 넣기' })).toHaveAttribute('href', '/tax/inputs')
    expect(calls.sort()).toEqual([...expected].sort())
  })
})

describe('TaxCard — 새해', () => {
  const lastYear = ready({ asOfDateMin: '2026-12-31', asOfDateMax: '2026-12-31' })

  it.each([
    ['the law exists', { 2027: { ...law2026, taxYear: 2027 } }, '총급여와 쓴 금액을 넣으면 유리한 결제수단을 알려드려요.'],
    ['the law is missing', {}, '2027년 자료를 미리 넣어 두면, 세법이 등록된 뒤 추천을 보여드려요.'],
  ])('shows the result of last year from midnight in Seoul when %s', async (_name, laws, text) => {
    serveAnalysisByYear({ 2026: lastYear }, laws)
    renderHome(newYear)

    const region = await card('소득공제 결과')
    expect(region).toHaveTextContent('2026년')
    expect(region).toHaveTextContent('₩ 1,475,000')
    expect(region).toHaveTextContent('12월 31일 입력자료 기준 · 환급액이 아니에요')
    expect(region).not.toHaveTextContent('유리해요')
    expect(within(region).getByText(text)).toBeInTheDocument()
  })

  it('still shows the old year one second before midnight in Seoul', async () => {
    serveAnalysisByYear({ 2026: lastYear })
    renderHome(new Date(newYear.getTime() - 1000))

    expect(await within(await card()).findByText('앞으로 일반 지출은')).toBeInTheDocument()
  })

  it('uses the law of the record when this year has one', async () => {
    const calls = serveAnalysisByYear({ 2026: lastYear, 2027: noInput({ taxYear: 2027, law: null, lawRates: null, deduction: null }) })
    renderHome(newYear)

    expect(await within(await card('소득공제 결과')).findByText(/^2027년 자료를 미리/)).toBeInTheDocument()
    expect(calls).not.toContain('law 2027')
  })

  it('does not show an unfinished last year', async () => {
    serveAnalysisByYear({ 2026: ready({ status: 'INCOMPLETE', deduction: null, guide: null }) })
    renderHome(newYear)

    const tax = within(await card())
    expect(await tax.findByText(/^2027년 자료를 미리/)).toBeInTheDocument()
    expect(tax.getByText('2027년')).toBeInTheDocument()
  })

  it('opens the shown year for the analysis and this year for the inputs', async () => {
    serveAnalysisByYear({ 2026: lastYear })
    const { user } = renderHome(newYear)
    await user.click(await screen.findByRole('button', { name: '고른 연도 2028' }))
    await user.click(within(await card('소득공제 결과')).getByRole('link', { name: '분석 보기' }))
    expect(await screen.findByText('분석 2026')).toBeInTheDocument()
  })

  it('opens the inputs of this year after another year was picked', async () => {
    serveAnalysisByYear({ 2026: lastYear })
    const { user } = renderHome(newYear)
    await user.click(await screen.findByRole('button', { name: '고른 연도 2026' }))
    await user.click(within(await card('소득공제 결과')).getByRole('link', { name: '입력자료 넣기' }))
    expect(await screen.findByText('입력자료 2027')).toBeInTheDocument()
  })
})

describe('TaxCard — 조회', () => {
  it('opens the analysis of this year after another year was picked', async () => {
    serveAnalysisByYear({ 2026: ready() })
    const { user } = renderHome()
    await user.click(await screen.findByRole('button', { name: '고른 연도 2025' }))
    await user.click(await within(await card()).findByRole('link', { name: '분석 보기' }))
    expect(await screen.findByText('분석 2026')).toBeInTheDocument()
  })

  it.each([
    ['this year', '*/api/tax/years/2026/analysis'],
    ['last year', '*/api/tax/years/2025/analysis'],
    ['the law', '*/api/tax/law-versions/current'],
  ])('keeps a failure of %s inside the card and retries it', async (_name, url) => {
    serveAnalysisByYear({}, { 2026: law2026 })
    server.use(http.get(url, () => new HttpResponse(null, { status: 500 })))
    const { user } = renderHome()

    const tax = within(await card())
    expect(await tax.findByRole('alert')).toHaveTextContent('소득공제 추천을 불러오지 못했어요.')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(await screen.findByRole('button', { name: '2026년 11월 미등록, 올리기' })).toBeInTheDocument()

    serveAnalysisByYear({}, { 2026: law2026 })
    await user.click(tax.getByRole('button', { name: '소득공제 다시 시도' }))
    expect(await screen.findByText(/^총급여와 쓴 금액을/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the conclusion when a later refresh fails', async () => {
    serveAnalysisByYear({ 2026: ready() })
    const { client } = renderHome()
    await within(await card()).findByText('체크카드·현금영수증이 유리해요')
    server.use(http.get('*/api/tax/years/2026/analysis', () => new HttpResponse(null, { status: 500 })))
    await act(() => client.refetchQueries({ queryKey: ['tax', 'analysis', 2026] }))

    expect(client.getQueryState(['tax', 'analysis', 2026])?.status).toBe('error')
    expect(screen.getByText('체크카드·현금영수증이 유리해요')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reads the analysis again when home opens again', async () => {
    serveAnalysisByYear({ 2026: ready() })
    const { user } = renderHome()
    await user.click(await within(await card()).findByRole('link', { name: '분석 보기' }))
    serveAnalysisByYear({ 2026: ready({ guide: { code: 'CREDIT', creditRoom: null } }) })
    await user.click(await screen.findByRole('link', { name: '홈으로' }))
    // 고치기 전 결론은 잠깐도 보이지 않는다.
    expect(within(await card()).queryByText('체크카드·현금영수증이 유리해요')).not.toBeInTheDocument()
    expect(await screen.findByText('신용카드가 유리해요')).toBeInTheDocument()
  })
})
