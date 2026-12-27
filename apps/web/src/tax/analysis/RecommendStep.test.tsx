import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { server } from '../../test/server'
import { analysisView, readyYearView, renderTaxAnalysis, serveAnalysis } from '../../test/taxFixtures'

beforeEach(() => {
  try { localStorage.clear() } catch { /* storage may be unavailable */ }
})

const base = analysisView().recommendation!

async function openRecommend() {
  const page = renderTaxAnalysis()
  await page.user.click(await screen.findByRole('tab', { name: '③ 추천' }))
  return { ...page, step: within(screen.getByRole('tabpanel', { name: '③ 추천' })) }
}

const ratio = (step: { getByText: (text: RegExp) => HTMLElement }) => step.getByText(/^지금까지의 결제수단 비율/).nextElementSibling as HTMLElement
const rowOf = (table: HTMLElement, header: string) => within(table).getByRole('rowheader', { name: header }).closest('tr')

describe('RecommendStep — ③ 추천', () => {
  it('compares the current plan with the recommendation, with the difference, reason and assumptions', async () => {
    serveAnalysis(analysisView())
    const { step } = await openRecommend()

    expect(ratio(step)).toHaveTextContent('신용 82.0% · 체크 14.6% · 현금 3.4%')
    const table = step.getByRole('table')
    expect(rowOf(table, '일반 ₩ 1,200,000'))
      .toHaveTextContent(/신용카드 ₩ 1,018,183\s*체크카드 ₩ 145,454\s*현금영수증 ₩ 36,363\s*신용카드 ₩ 0\s*체크카드·현금영수증 ₩ 1,200,000/)
    expect(rowOf(table, '전통시장 ₩ 100,000')).toHaveTextContent(/신용카드 ₩ 50,001\s*체크카드 ₩ 33,333\s*현금영수증 ₩ 16,666\s*현재 계획 그대로/)
    expect(rowOf(table, '문화체육 ₩ 100,000')).toHaveTextContent(/신용카드 ₩ 50,000\s*체크카드 ₩ 50,000\s*현재 계획 그대로/)
    expect(within(table).queryByRole('rowheader', { name: /^대중교통/ })).not.toBeInTheDocument()
    expect(rowOf(table, '합계')).toHaveTextContent(/합계\s*₩ 1,400,000\s*₩ 1,400,000/)
    expect(rowOf(table, '연말 예상 소득공제액')).toHaveTextContent(/₩ 1,997,272\s*₩ 2,150,000/)
    expect(rowOf(table, '현재 계획 대비 차이')).toHaveTextContent('+₩ 152,728')
    expect(within(step.getByRole('region', { name: '이유' })).getAllByRole('listitem').map((li) => li.textContent))
      .toEqual(['일반: 신용카드로 쓸 ₩ 1,018,183을 체크카드·현금영수증으로 옮겨요.?'])
    const assumptions = within(step.getByRole('region', { name: '가정' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(assumptions[0]).toBe('예상 총급여 ₩ 50,000,000 · 2026년 귀속 세법 v1 · 자료 기준일 2026-06-30')
    expect(assumptions).toContain('결과는 소득공제액이며 환급액이 아니에요.')
  })

  it('says there is no difference and why, without the comparison table', async () => {
    serveAnalysis(analysisView({ recommendation: {
      ...base, recommended: { ...base.recommended, yearEndDeduction: 1_997_272 }, difference: 0,
      reasons: [{ code: 'METHOD_NEUTRAL', category: null, amount: null }],
    } }))
    const { step } = await openRecommend()

    expect(step.getByText(/결제수단을 바꿔도/)).toHaveTextContent('차이 없음 결제수단을 바꿔도 공제액이 같아 현재 계획을 유지해요.')
    expect(step.getByText('연말 예상 소득공제액').nextElementSibling).toHaveTextContent('₩ 1,997,272')
    expect(step.queryByRole('region', { name: '현재 기준 추천' })).not.toBeInTheDocument()
    expect(step.queryByRole('table')).not.toBeInTheDocument()
    expect(within(step.getByRole('region', { name: '이유' })).getByRole('listitem'))
      .toHaveTextContent('바꿀 수 있는 금액이 결제수단과 무관한 소비구분에만 있어요.')
  })

  it('explains the current plan when there is no spending yet', async () => {
    serveAnalysis(analysisView({ recommendation: { ...base, methodShare: null } }))
    const { step } = await openRecommend()

    expect(ratio(step)).toHaveTextContent('사용액이 없어 모두 신용카드로 둬요')
  })

  it('explains why 체크카드 and 현금영수증 are one group in a help popover', async () => {
    serveAnalysis(analysisView())
    const { user, step } = await openRecommend()

    await user.click(step.getByRole('button', { name: '추천 결과 도움말' }))
    expect(await screen.findByRole('dialog', { name: '추천 결과 도움말' })).toHaveTextContent('공제율이 같아')
  })

  it('shows the blank count and a way to the inputs while the data is incomplete', async () => {
    serveAnalysis(analysisView({ status: 'INCOMPLETE', blankCount: 3, lawRates: null, deduction: null, recommendation: null }), readyYearView({ blankCount: 3 }))
    const { step } = await openRecommend()

    expect(step.getByRole('heading', { name: '자료를 완료하면 계산해요' })).toBeInTheDocument()
    expect(step.getByText(/^빈 칸 3개/)).toBeInTheDocument()
    expect(step.getByRole('link', { name: '입력자료로 가기' })).toHaveAttribute('href', '/tax/inputs')
  })

  it('shows only 세법 준비 중 when the law is not ready', async () => {
    serveAnalysis(analysisView({ status: 'LAW_PENDING', law: null, lawRates: null, deduction: null, recommendation: null }), readyYearView({ lawVersion: null }))
    const { step } = await openRecommend()

    expect(step.getByRole('heading', { name: '세법 준비 중' })).toBeInTheDocument()
    expect(step.queryByText(/빈 칸/)).not.toBeInTheDocument()
    expect(step.queryByRole('link')).not.toBeInTheDocument()
  })

  it('recommends from the totals so far when no plan is saved', async () => {
    serveAnalysis(analysisView({ planSaved: false, recommendation: null }), readyYearView({ plan: null }))
    const { user, step } = await openRecommend()

    const guide = within(step.getByRole('region', { name: '현재 기준 추천' }))
    expect(guide.getByText('앞으로 일반 지출은').nextElementSibling).toHaveTextContent('체크카드·현금영수증이 유리해요')
    expect(guide.getByText('공제율 30% · 신용카드 15%')).toBeInTheDocument()
    expect(guide.getByText('전통시장·대중교통·문화체육은 어느 결제수단이든 같아요.')).toBeInTheDocument()
    await user.click(guide.getByRole('button', { name: '일반 추천 도움말' }))
    expect(await screen.findByRole('dialog', { name: '일반 추천 도움말' })).toHaveTextContent('최저사용금액 ₩ 12,500,000을 채워')
    await user.keyboard('{Escape}')
    await user.click(step.getByRole('button', { name: '② 지출계획으로 가기' }))
    expect(screen.getByRole('tab', { name: '② 지출계획' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows how much credit makes no difference, and groups 문화체육 with 일반 in the high bracket', async () => {
    const d = analysisView().deduction!
    serveAnalysis(analysisView({
      planSaved: false, recommendation: null, guide: { code: 'CREDIT_ROOM_THEN_DEBIT_CASH', creditRoom: 3_500_000 },
      deduction: { ...d, highBracket: true, thresholdReached: false, remainingToThreshold: 3_200_001 },
    }), readyYearView({ plan: null }))
    const { step } = await openRecommend()

    const guide = within(step.getByRole('region', { name: '현재 기준 추천' }))
    expect(guide.getByText('최저사용금액까지 ₩ 3,200,001 남았어요.')).toBeInTheDocument()
    expect(guide.getByText('신용카드도 ₩ 3,500,000까지는 공제액이 같아요')).toBeInTheDocument()
    expect(guide.getByText('앞으로 일반·문화체육 지출은')).toBeInTheDocument()
    expect(guide.getByText('전통시장·대중교통은 어느 결제수단이든 같아요.')).toBeInTheDocument()
    expect(screen.getByRole('tabpanel').textContent).not.toMatch(/더 쓰세요|늘리/)
  })

  it.each([
    ['CREDIT', '신용카드가 유리해요', '공제율 15% · 체크카드·현금영수증 30%'],
    ['SAME_RATE', '어느 결제수단이든 같아요', '공제율 15%'],
    ['LIMIT_REACHED', '어느 결제수단이든 같아요', '이 지출로는 공제액이 더 늘지 않아요'],
  ] as const)('words the %s guide', async (code, method, note) => {
    serveAnalysis(analysisView({ planSaved: false, recommendation: null, guide: { code, creditRoom: null } }), readyYearView({ plan: null }))
    const { step } = await openRecommend()

    expect(step.getByText(note)).toBeInTheDocument()
    expect(step.getByText('앞으로 일반 지출은').nextElementSibling).toHaveTextContent(method)
  })

  it('adds the guide when the saved plan has nothing to move', async () => {
    serveAnalysis(analysisView({ recommendation: {
      ...base, recommended: { ...base.recommended, yearEndDeduction: 1_997_272 }, difference: 0,
      reasons: [{ code: 'NO_FLEXIBLE_AMOUNT', category: null, amount: null }],
    } }))
    const { step } = await openRecommend()

    expect(step.getByRole('region', { name: '현재 기준 추천' })).toHaveTextContent('저장한 지출계획은 반영하지 않은 결과예요.')
    expect(step.queryByRole('button', { name: '② 지출계획으로 가기' })).not.toBeInTheDocument()
    expect(step.getByRole('region', { name: '추천 결과' })).toHaveTextContent('바꿀 수 있는 금액이 없어 결제수단을 비교하지 않았어요.')
    expect(step.queryByText(/결제수단을 바꿔도/)).not.toBeInTheDocument()
  })

  it('keeps the recommendation of the saved plan until 계산하기, then shows the new one', async () => {
    serveAnalysis(analysisView())
    server.use(http.put('*/api/tax/years/2026/plan', () => {
      serveAnalysis(analysisView({ recommendation: { ...base, recommended: { ...base.recommended, yearEndDeduction: 2_100_000 }, difference: 102_728 } }))
      return HttpResponse.json(readyYearView())
    }))
    const { user, step } = await openRecommend()
    expect(rowOf(step.getByRole('table'), '현재 계획 대비 차이')).toHaveTextContent('+₩ 152,728')

    await user.click(screen.getByRole('tab', { name: '② 지출계획' }))
    const plan = within(screen.getByRole('tabpanel', { name: '② 지출계획' }))
    const flexible = within(plan.getByRole('group', { name: '일반' })).getByLabelText('바꿀 수 있음')
    await user.clear(flexible)
    await user.type(flexible, '1000000')
    await user.click(screen.getByRole('tab', { name: '③ 추천' }))
    const after = within(screen.getByRole('tabpanel', { name: '③ 추천' }))
    expect(rowOf(after.getByRole('table'), '현재 계획 대비 차이')).toHaveTextContent('+₩ 152,728')

    await user.click(screen.getByRole('tab', { name: '② 지출계획' }))
    await user.click(screen.getByRole('button', { name: '계산하기' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: '③ 추천' })).toHaveAttribute('aria-selected', 'true'))
    const updated = within(screen.getByRole('tabpanel', { name: '③ 추천' }))
    expect(rowOf(updated.getByRole('table'), '현재 계획 대비 차이')).toHaveTextContent('+₩ 102,728')
  })

  it('hides the amounts and the difference under the 지출 mask', async () => {
    localStorage.setItem('saladbowl.amountMask', JSON.stringify({ EXPENSE: true }))
    serveAnalysis(analysisView())
    const { step } = await openRecommend()

    expect(rowOf(step.getByRole('table'), '현재 계획 대비 차이')).toHaveTextContent('+₩ •••••')
    expect(step.getByRole('table')).not.toHaveTextContent('2,150,000')
    expect(ratio(step)).toHaveTextContent('신용 82.0%')
  })
})
