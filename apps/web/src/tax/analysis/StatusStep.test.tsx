import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { analysisView, readyYearView, renderTaxAnalysis, serveAnalysis } from '../../test/taxFixtures'
import type { Deduction, TaxAnalysisView } from '../taxApi'

beforeEach(() => {
  try { localStorage.clear() } catch { /* storage may be unavailable */ }
})

const zeroTotals = {
  creditGeneral: 0, creditMarket: 0, creditTransit: 0, creditCulture: 0, debitGeneral: 0, debitMarket: 0, debitTransit: 0, debitCulture: 0,
  cashGeneral: 0, cashMarket: 0, cashTransit: 0, cashCulture: 0,
}

/** 공제가 시작되지 않은 결과(합성값). 과정 값은 PR 4 계산기의 정의를 따른다. */
function belowThreshold(total: number, deduction: Partial<Deduction> = {}): Partial<TaxAnalysisView> {
  const base = analysisView().deduction!
  return {
    totals: { ...zeroTotals, creditGeneral: total },
    deduction: {
      ...base, credit: total, debitCash: 0, culture: 0, market: 0, transit: 0, total, thresholdReached: false,
      remainingToThreshold: 12_500_001 - total, beforeThresholdCut: total * 15 / 100, thresholdCut: total * 15 / 100, deductible: 0,
      basicUsed: 0, extraEligible: 0, extraUsed: 0, amount: 0, ...deduction,
    },
  }
}

async function status() {
  return within(await screen.findByRole('tabpanel', { name: '현황' }))
}

describe('StatusStep — 현황', () => {
  it('overlaps the current values with the forecast in one bar each, saying it is not a refund', async () => {
    serveAnalysis(analysisView())
    renderTaxAnalysis()
    const step = await status()

    const summary = step.getByRole('region', { name: '소득공제 요약' })
    expect(summary).toHaveTextContent(/현재 소득공제액\?₩ 1,475,000계획 반영 예상₩ 2,150,000/)
    expect(summary).toHaveTextContent('평소 생활비는 들어 있지 않고, 환급액이 아니에요.')
    expect(summary).toHaveTextContent(/최저사용금액\?충족현재 ₩ 17,800,000기준 ₩ 12,500,000/)
    expect(summary).not.toHaveTextContent('예상 ₩ 19,800,000')
    expect(summary).toHaveTextContent(/인정공제액\?현재 ₩ 1,475,000한도의 49%한도 ₩ 3,000,000예상 ₩ 2,150,000 \(한도의 71%\)/)
    expect(summary).toHaveTextContent(/추가인정공제액\?전통시장·대중교통·문화체육현재 ₩ 0한도의 0%한도 ₩ 3,000,000/)
    const meters = [...summary.querySelectorAll<HTMLElement>('[data-meter]')]
    expect(meters.map((m) => m.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true'])
    expect(meters.map((m) => [...m.children].map((bar) => (bar as HTMLElement).style.width))).toEqual([['100%'], ['71%', '49%'], ['0%', '0%']])
    expect(step.getByText(/^참고:/)).toHaveTextContent('참고: 기본한도까지 남은 공제 여유 ₩ 1,525,000')
    expect(step.queryByRole('link', { name: '지출계획 적기' })).not.toBeInTheDocument()
    expect(summary).not.toHaveTextContent('추정')
  })

  it('shows only the current values without a plan and offers the plan at the very end', async () => {
    serveAnalysis(analysisView({ forecast: null }), readyYearView({ planItems: [] }))
    renderTaxAnalysis()
    const step = await status()

    const summary = step.getByRole('region', { name: '소득공제 요약' })
    expect(summary).toHaveTextContent(/최저사용금액\?충족현재/)
    expect(summary).not.toHaveTextContent('예상')
    expect(summary).toHaveTextContent('환급액이 아니에요.')
    expect(step.getAllByRole('region').at(-1)).toHaveAccessibleName('지출계획 (선택)')
    expect(step.getByRole('link', { name: '지출계획 적기' })).toHaveAttribute('href', '/tax/plan')
  })

  it('tells which plans the forecast leaves out and which completed ones it still counts', async () => {
    serveAnalysis(analysisView({ overduePlanItemIds: [2], forecast: { ...analysisView().forecast!, completedAmount: 300_000 } }))
    renderTaxAnalysis()
    const step = await status()

    expect(step.getByText('예정한 달이 지난 계획 1건은 예상에서 뺐어요.')).toBeInTheDocument()
    expect(step.getByRole('link', { name: '지출계획 확인' })).toHaveAttribute('href', '/tax/plan')
    expect(step.getByText(/^완료한 계획/)).toHaveTextContent('완료한 계획 ₩ 300,000은 입력자료에 아직 없어서 예상에 넣어 두었어요.')
  })

  it('does not offer to start a plan when every remaining plan waits for a check', async () => {
    serveAnalysis(analysisView({ overduePlanItemIds: [2], forecast: null }))
    renderTaxAnalysis()
    const step = await status()

    expect(step.getByRole('link', { name: '지출계획 확인' })).toBeInTheDocument()
    expect(step.queryByRole('link', { name: '지출계획 적기' })).not.toBeInTheDocument()
  })

  it('explains each summary figure in its own help, following the law rate and the salary bracket', async () => {
    const base = analysisView()
    serveAnalysis(analysisView({ deduction: { ...base.deduction!, highBracket: true, cultureByMethod: true }, lawRates: { ...base.lawRates!, minSpendRatePct: 20 } }))
    const { user } = renderTaxAnalysis()
    const step = await status()

    for (const [name, text] of [['소득공제액', '환급액과는 달라요'], ['최저사용금액', '총급여의 20%예요.'], ['인정공제액', '기본한도 안에서 인정'], ['추가인정공제액', '전통시장·대중교통에서']]) {
      await user.click(step.getByRole('button', { name: `${name} 도움말` }))
      expect(await screen.findByRole('dialog', { name: `${name} 도움말` })).toHaveTextContent(text)
      await user.keyboard('{Escape}')
    }
  })

  it('counts transit by its payment method when the law has no transit rate (2027년 귀속부터)', async () => {
    const base = analysisView()
    serveAnalysis(analysisView({
      taxYear: 2027, lawRates: { ...base.lawRates!, rateTransitPct: null },
      deduction: { ...base.deduction!, highBracket: true, transitByMethod: true, transit: 0, credit: 14_200_000, debitCash: 2_800_000 },
    }))
    const { user } = renderTaxAnalysis()
    const step = await status()

    await user.click(step.getByRole('button', { name: '계산 과정 보기' }))
    const items = step.getAllByRole('listitem').map((li) => li.textContent)
    expect(items).toContain('문화체육 ₩ 200,000 × 30%')
    expect(items.some((text) => text?.startsWith('대중교통'))).toBe(false)
    await user.click(step.getByRole('button', { name: '대중교통 공제율 도움말' }))
    expect(await screen.findByRole('dialog', { name: '대중교통 공제율 도움말' })).toHaveTextContent('원래 결제수단의 일반으로 계산해요')
  })

  it('shows category and payment shares over the whole year total, named as such', async () => {
    serveAnalysis(analysisView())
    const { user } = renderTaxAnalysis()
    const step = await status()

    expect(step.getByText('비율 기준: 전체 공제대상액').nextElementSibling).toHaveTextContent('₩ 17,800,000')
    await user.click(step.getByRole('button', { name: '사용 비율 도움말' }))
    expect(await screen.findByRole('dialog', { name: '사용 비율 도움말' })).toHaveTextContent('2026년에 입력한 전체 공제대상액(연도 합계표 12칸의 합)')
    await user.keyboard('{Escape}')
    const rows = (name: string) => within(step.getByRole('table', { name })).getAllByRole('row').map((row) => row.textContent)
    expect(rows('소비구분별')).toEqual(['일반92.7%', '전통시장3.4%', '대중교통2.8%', '문화체육1.1%'])
    expect(rows('결제수단별')).toEqual(['신용카드82.0%', '체크카드14.6%', '현금영수증3.4%'])
  })

  it('shows an empty chart state when the year total is 0', async () => {
    serveAnalysis(analysisView({ ...belowThreshold(0), forecast: null }))
    renderTaxAnalysis()
    const step = await status()

    expect(step.getByText('입력 합계가 0원이라 비율을 계산하지 않아요.')).toBeInTheDocument()
    expect(step.queryByRole('table')).not.toBeInTheDocument()
    expect(step.getByRole('region', { name: '소득공제 요약' })).toHaveTextContent(/최저사용금액\?0%/)
  })

  it('states 0원 and the remaining amount below the threshold without urging more spending', async () => {
    serveAnalysis(analysisView({ ...belowThreshold(9_300_000), forecast: null }))
    renderTaxAnalysis()
    const step = await status()

    const summary = step.getByRole('region', { name: '소득공제 요약' })
    expect(summary).toHaveTextContent(/소득공제액\?₩ 0/)
    expect(summary).toHaveTextContent(/최저사용금액\?74%/)
    expect(step.getByRole('region', { name: '계산 과정' })).toHaveTextContent('최저사용금액까지 ₩ 3,200,001 남았어요.')
    expect(screen.getByRole('tabpanel').textContent).not.toMatch(/더 쓰|늘리|쓰세요/)
  })

  it('keeps the calculation folded until asked, then shows threshold → rates → limits ending at the deduction', async () => {
    serveAnalysis(analysisView())
    const { user } = renderTaxAnalysis()
    const step = await status()
    const toggle = step.getByRole('button', { name: '계산 과정 보기' })

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(step.queryByRole('heading', { name: /최저사용금액 차감/ })).not.toBeInTheDocument()
    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const calc = within(document.getElementById(toggle.getAttribute('aria-controls')!)!)
    expect(calc.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['1. 최저사용금액 차감', '2. 공제율 적용', '3. 한도'])
    expect(calc.getByText(/^최저사용금액 = 총급여/).parentElement).toHaveTextContent(/최저사용금액 = 총급여 ₩ 50,000,000 × 25%\s*₩ 12,500,000/)
    expect(calc.getByText(/^차감액/).nextElementSibling).toHaveTextContent('− ₩ 1,875,000')
    expect(calc.getAllByRole('listitem').map((li) => li.textContent)).toContain('신용카드 ₩ 14,000,000 × 15%')
    expect(calc.getByText(/^공제 가능 금액/).nextElementSibling).toHaveTextContent('₩ 1,475,000')
    expect(calc.getByText(/^추가인정공제액/).nextElementSibling).toHaveTextContent('₩ 0')
    const last = calc.getByText('소득공제액 = 인정공제액 + 추가인정공제액').nextElementSibling
    expect(last).toHaveTextContent('₩ 1,475,000')
    expect(step.getByRole('region', { name: '소득공제 요약' })).toHaveTextContent(/소득공제액\?₩ 1,475,000/)
  })

  it('stops the calculation at the threshold when it is not passed', async () => {
    serveAnalysis(analysisView({ ...belowThreshold(9_300_000), forecast: null }))
    const { user } = renderTaxAnalysis()
    const step = await status()
    await user.click(step.getByRole('button', { name: '계산 과정 보기' }))

    expect(step.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['1. 최저사용금액 차감'])
    expect(step.getByText('전체 사용액이 최저사용금액 이하라 여기서 끝나요. 소득공제액은 0원이에요.')).toBeInTheDocument()
  })

  it('marks an estimate on the deduction', async () => {
    serveAnalysis(analysisView({ estimated: true, asOfDateMin: '2026-05-31' }))
    renderTaxAnalysis()
    const step = await status()

    expect(step.getByRole('region', { name: '소득공제 요약' })).toHaveTextContent(/현재 소득공제액\s*추정/)
  })

  it('shows the blank count and a way to the inputs instead of numbers while the data is incomplete', async () => {
    serveAnalysis(analysisView({ status: 'INCOMPLETE', blankCount: 3, lawRates: null, deduction: null }), readyYearView({ blankCount: 3 }))
    renderTaxAnalysis()
    const step = await status()

    expect(step.getByRole('heading', { name: '자료를 완료하면 계산해요' })).toBeInTheDocument()
    expect(step.getByText('빈 칸 3개 · 저장하면 사용액이 없는 칸은 0원으로 채워져요.')).toBeInTheDocument()
    expect(step.getByRole('link', { name: '입력자료로 가기' })).toHaveAttribute('href', '/tax/inputs')
    expect(step.queryByRole('region', { name: '소득공제 요약' })).not.toBeInTheDocument()
    expect(step.queryByText(/₩/)).not.toBeInTheDocument()
  })

  it('shows only that the law is not ready when the data is complete', async () => {
    serveAnalysis(analysisView({ status: 'LAW_PENDING', law: null, lawRates: null, deduction: null }), readyYearView({ lawVersion: null }))
    renderTaxAnalysis()
    const step = await status()

    expect(step.getByRole('heading', { name: '세법 준비 중' })).toBeInTheDocument()
    expect(step.queryByText(/빈 칸/)).not.toBeInTheDocument()
    expect(step.queryByRole('link', { name: '입력자료로 가기' })).not.toBeInTheDocument()
  })

  it('hides the deduction amounts under the 지출 mask and the salary under the 수입 mask', async () => {
    localStorage.setItem('saladbowl.amountMask', JSON.stringify({ EXPENSE: true }))
    serveAnalysis(analysisView())
    renderTaxAnalysis()
    const step = await status()

    expect(step.getByRole('region', { name: '소득공제 요약' })).toHaveTextContent(/소득공제액\?₩ •••••/)
    expect(step.getByRole('region', { name: '소득공제 요약' })).not.toHaveTextContent('1,475,000')
    expect(step.getByRole('region', { name: '소득공제 요약' })).not.toHaveTextContent('3,000,000')
    expect(step.getByRole('region', { name: '소득공제 요약' })).toHaveTextContent('한도의 49%')
    expect(step.getByRole('region', { name: '소득공제 요약' })).toHaveTextContent('충족')
    expect(screen.getByText('총급여').nextElementSibling).toHaveTextContent('₩ 50,000,000')
  })

  it.each([
    ['2026년 7천만원 이하', false, false, '전통시장·대중교통·문화체육'],
    ['2026년 7천만원 초과', true, false, '전통시장·대중교통'],
    ['2027년', false, true, '전통시장·문화체육'],
  ])('shows extra categories for %s', async (_, cultureByMethod, transitByMethod, categories) => {
    const base = analysisView()
    serveAnalysis(analysisView({ deduction: { ...base.deduction!, cultureByMethod, transitByMethod } }))
    renderTaxAnalysis()
    const summary = (await status()).getByRole('region', { name: '소득공제 요약' })
    expect(summary).toHaveTextContent(`추가인정공제액?${categories}`)
  })

  it.each([false, true])('shows current threshold progress when unreached with plan=%s', async (withPlan) => {
    const base = analysisView()
    serveAnalysis(analysisView({ ...belowThreshold(9_300_000), forecast: withPlan ? {
      ...base.forecast!, deduction: { ...base.forecast!.deduction!, total: 13_750_000 },
    } : null }))
    renderTaxAnalysis()
    const summary = (await status()).getByRole('region', { name: '소득공제 요약' })
    expect(summary).toHaveTextContent(withPlan ? /최저사용금액\?현재 74% → , 예상 110%/ : /최저사용금액\?74%/)
    expect(summary).toHaveTextContent(withPlan ? '예상 ₩ 13,750,000' : '현재 ₩ 9,300,000')
  })
})
