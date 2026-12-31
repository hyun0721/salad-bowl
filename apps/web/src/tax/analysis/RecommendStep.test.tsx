import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { analysisView, planItem, readyYearView, renderTaxAnalysis, serveAnalysis } from '../../test/taxFixtures'

beforeEach(() => {
  try { localStorage.clear() } catch { /* storage may be unavailable */ }
})

const base = analysisView().forecast!

async function openRecommend() {
  const page = renderTaxAnalysis()
  await page.user.click(await screen.findByRole('tab', { name: '추천' }))
  return { ...page, step: within(screen.getByRole('tabpanel', { name: '추천' })) }
}

describe('RecommendStep — 추천', () => {
  it('concludes for the undecided spending, then shows the credit room and each remaining plan', async () => {
    serveAnalysis(analysisView({ forecast: { ...base, creditRoom: 400_000 } }))
    const { step } = await openRecommend()

    const result = step.getByRole('region', { name: '남은 계획 추천' })
    expect(result).toHaveTextContent('아직 안 정한 일반 지출은체크카드·현금영수증이 유리해요지금 비율대로 쓸 때보다 소득공제액이 ₩ 152,728 늘어나요.')
    expect(step.getByText('계획 반영 예상').nextElementSibling).toHaveTextContent('₩ 2,150,000')
    expect(step.getByText('신용카드로 써도 되는 금액').nextElementSibling).toHaveTextContent('₩ 400,000')
    expect(result).toHaveTextContent('미정 일반 지출 ₩ 1,200,000 가운데 이만큼은')
    expect(within(step.getByRole('region', { name: '항목별 추천' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '여름휴가신용카드로 정함₩ 600,000', '식비결제수단과 상관없이 공제액이 같아요₩ 200,000', '세탁기 교체체크카드·현금영수증 추천₩ 1,200,000',
    ])
  })

  it('says it makes no difference now', async () => {
    serveAnalysis(analysisView({ forecast: { ...base, difference: 0, creditRoom: 1_200_000, advice: [{ itemId: 1, code: 'SAME_NOW' }] } }))
    const { step } = await openRecommend()

    const result = step.getByRole('region', { name: '남은 계획 추천' })
    expect(result).toHaveTextContent('어느 결제수단이든 같아요')
    expect(result).not.toHaveTextContent('늘어나요')
    expect(step.getByText('지금은 어느 쪽이든 같아요')).toBeInTheDocument()
  })

  it('has nothing to compare when every plan has its method', async () => {
    serveAnalysis(analysisView({ forecast: { ...base, difference: 0, undecidedGeneral: 0, advice: [{ itemId: 1, code: 'DECIDED' }] } }),
      readyYearView({ planItems: [planItem({ paymentMethod: 'DEBIT_CASH' })] }))
    const { step } = await openRecommend()

    expect(step.getByText('비교할 계획이 없어요')).toBeInTheDocument()
    expect(step.getByText('체크·현금영수증으로 정함')).toBeInTheDocument()
    expect(step.queryByText('신용카드로 써도 되는 금액')).not.toBeInTheDocument()
  })

  it('does not compare with a payment ratio that does not exist yet', async () => {
    serveAnalysis(analysisView({ status: 'NO_INPUT', guide: null }))
    const { step } = await openRecommend()

    expect(step.getByText('체크카드·현금영수증이 유리해요')).toBeInTheDocument()
    expect(step.queryByText(/지금 비율대로/)).not.toBeInTheDocument()
  })

  it('shows the blank count and a way to the inputs while the data is incomplete', async () => {
    serveAnalysis(analysisView({ status: 'INCOMPLETE', blankCount: 3, lawRates: null, deduction: null }), readyYearView({ blankCount: 3 }))
    const { step } = await openRecommend()

    expect(step.getByRole('heading', { name: '자료를 완료하면 계산해요' })).toBeInTheDocument()
    expect(step.getByText(/^빈 칸 3개/)).toBeInTheDocument()
    expect(step.getByRole('link', { name: '입력자료로 가기' })).toHaveAttribute('href', '/tax/inputs')
  })

  it('shows only 세법 준비 중 when the law is not ready', async () => {
    serveAnalysis(analysisView({ status: 'LAW_PENDING', law: null, lawRates: null, deduction: null }), readyYearView({ lawVersion: null }))
    const { step } = await openRecommend()

    expect(step.getByRole('heading', { name: '세법 준비 중' })).toBeInTheDocument()
    expect(step.queryByText(/빈 칸/)).not.toBeInTheDocument()
    expect(step.queryByRole('link')).not.toBeInTheDocument()
  })

  it('recommends from the totals so far when no plan is saved', async () => {
    serveAnalysis(analysisView({ forecast: null }), readyYearView({ planItems: [] }))
    const { user, step } = await openRecommend()

    const guide = within(step.getByRole('region', { name: '현재 기준 추천' }))
    expect(guide.getByText('앞으로 일반 지출은').nextElementSibling).toHaveTextContent('체크카드·현금영수증이 유리해요')
    expect(guide.getByText('공제율 30% · 신용카드 15%')).toBeInTheDocument()
    expect(guide.getByText('전통시장·대중교통·문화체육은 어느 결제수단이든 같아요.')).toBeInTheDocument()
    await user.click(guide.getByRole('button', { name: '일반 추천 도움말' }))
    expect(await screen.findByRole('dialog', { name: '일반 추천 도움말' })).toHaveTextContent('최저사용금액 ₩ 12,500,000을 채워')
    await user.keyboard('{Escape}')
    expect(step.getByRole('link', { name: '지출계획으로 가기' })).toHaveAttribute('href', '/tax/plan')
  })

  it('shows how much credit makes no difference, and groups 문화체육 with 일반 in the high bracket', async () => {
    const d = analysisView().deduction!
    serveAnalysis(analysisView({
      forecast: null, guide: { code: 'CREDIT_ROOM_THEN_DEBIT_CASH', creditRoom: 3_500_000 },
      deduction: { ...d, highBracket: true, cultureByMethod: true, thresholdReached: false, remainingToThreshold: 3_200_001 },
    }), readyYearView({ planItems: [] }))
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
    serveAnalysis(analysisView({ forecast: null, guide: { code, creditRoom: null } }), readyYearView({ planItems: [] }))
    const { step } = await openRecommend()

    expect(step.getByText(note)).toBeInTheDocument()
    expect(step.getByText('앞으로 일반 지출은').nextElementSibling).toHaveTextContent(method)
  })

  it('hides the amounts and the difference under the 지출 mask', async () => {
    localStorage.setItem('saladbowl.amountMask', JSON.stringify({ EXPENSE: true }))
    serveAnalysis(analysisView())
    const { step } = await openRecommend()

    expect(step.getByText(/지금 비율대로/)).toHaveTextContent('소득공제액이 ₩ ••••• 늘어나요.')
    expect(step.getByRole('region', { name: '항목별 추천' })).not.toHaveTextContent('1,200,000')
    expect(step.getByRole('region', { name: '남은 계획 추천' })).not.toHaveTextContent('2,150,000')
  })
})
