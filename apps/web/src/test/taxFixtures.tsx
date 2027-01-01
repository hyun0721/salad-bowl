import { http, HttpResponse } from 'msw'
import { AmountMaskProvider } from '../common/AmountMask'
import TaxAnalysisPage from '../tax/analysis/TaxAnalysisPage'
import TaxInputsPage from '../tax/inputs/TaxInputsPage'
import TaxPlanPage from '../tax/plan/TaxPlanPage'
import type { CardView, CurrentLaw, PlanItem, TaxAnalysisView, TaxYearView } from '../tax/taxApi'
import { TaxYearProvider } from '../tax/TaxYearProvider'
import { renderPage } from './renderPage'
import { server } from './server'

// 소득공제 화면 테스트용 합성값. 실제 급여·카드 금액이 아니다.
export const taxToday = new Date('2026-11-20T09:00:00+09:00')

const zeroTotals = {
  creditGeneral: 0, creditMarket: 0, creditTransit: 0, creditCulture: 0,
  debitGeneral: 0, debitMarket: 0, debitTransit: 0, debitCulture: 0,
  cashGeneral: 0, cashMarket: 0, cashTransit: 0, cashCulture: 0,
}

export function yearView(overrides: Partial<TaxYearView> = {}): TaxYearView {
  return {
    taxYear: 2026, rowVersion: 777, totalSalary: 50_000_000, workStartMonth: 1, workEndMonth: 12, childCount: 0,
    lawVersion: { id: 1, versionNo: 1, appliedAt: '2026-01-02T00:00:00Z', childTiersApply: true }, newerLawVersion: false,
    cards: [], cashReceipt: null, planItems: [], totals: zeroTotals, blankCount: 4, hasInputs: false, asOfDateMismatch: false,
    ...overrides,
  }
}

export function cardView(overrides: Partial<CardView> = {}): CardView {
  return {
    id: 7, rowVersion: 3, issuerName: 'A카드', asOfDate: '2026-10-31', memo: '주 사용 카드',
    amounts: {
      creditGeneral: 9_000_000, creditMarket: 300_000, creditTransit: 200_000, creditCulture: 100_000,
      debitGeneral: 0, debitMarket: 0, debitTransit: 0, debitCulture: 0,
    },
    blankCount: 0,
    ...overrides,
  }
}

export const law2026: CurrentLaw = { id: 1, taxYear: 2026, versionNo: 1, appliedAt: '2026-01-02T00:00:00Z', childTiersApply: true }

const notFound = () => HttpResponse.json({ code: 'NOT_FOUND', message: 'not found' }, { status: 404 })

/** GET 연도 기록과 현재 적용 세법. null이면 404(없음)다. 연도 기록 GET 횟수를 센다. */
export function serveTax(view: TaxYearView | null, law: CurrentLaw | null = law2026) {
  const calls = { year: 0 }
  server.use(
    http.get('*/api/tax/years/:year', () => {
      calls.year++
      return view ? HttpResponse.json(view) : notFound()
    }),
    http.get('*/api/tax/law-versions/current', () => (law ? HttpResponse.json(law) : notFound())),
  )
  return calls
}

export function renderTaxInputs(options: { groups?: unknown[] } = {}) {
  return renderPage(
    <AmountMaskProvider><TaxYearProvider today={taxToday}><TaxInputsPage /></TaxYearProvider></AmountMaskProvider>,
    options,
  )
}

// 분석 화면용. 와이어프레임 설명서 D절의 합성 입력(총급여 50,000,000, 합 17,800,000)과 그 손계산 결과다.
export const sampleTotals = {
  creditGeneral: 14_000_000, creditMarket: 300_000, creditTransit: 200_000, creditCulture: 100_000,
  debitGeneral: 2_000_000, debitMarket: 200_000, debitTransit: 300_000, debitCulture: 100_000,
  cashGeneral: 500_000, cashMarket: 100_000, cashTransit: 0, cashCulture: 0,
}

export function planItem(overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    id: 1, rowVersion: 0, categoryMajor: '생활', categoryMinor: '가구/가전', description: '세탁기 교체',
    deductionCategory: 'GENERAL', paymentMethod: 'UNDECIDED', amount: 1_200_000, plannedYear: 2026, plannedMonth: 11, completedOn: null, sharedGroupIds: [], ...overrides,
  }
}

export const samplePlanItems: PlanItem[] = [
  planItem({ id: 2, categoryMajor: '여행/숙박', categoryMinor: '숙박', description: '여름휴가', paymentMethod: 'CREDIT', amount: 600_000, plannedMonth: 8 }),
  planItem({ id: 3, categoryMajor: '식비', categoryMinor: null, description: null, deductionCategory: 'MARKET', amount: 200_000, plannedMonth: 9 }),
  planItem(),
]

/** 자료가 완료되고 지출계획이 있는 연도 기록. */
export function readyYearView(overrides: Partial<TaxYearView> = {}): TaxYearView {
  return yearView({ totals: sampleTotals, planItems: samplePlanItems, blankCount: 0, hasInputs: true, ...overrides })
}

/** READY 분석. 현재 1,475,000원, 계획 반영 예상 2,150,000원, 지금 비율대로 쓸 때와의 차이 152,728원. */
export function analysisView(overrides: Partial<TaxAnalysisView> = {}): TaxAnalysisView {
  return {
    taxYear: 2026, status: 'READY', blankCount: 0, totals: sampleTotals, totalSalary: 50_000_000,
    estimated: false, asOfDateMin: '2026-06-30', asOfDateMax: '2026-06-30', partialYear: false,
    law: { id: 1, versionNo: 1, appliedAt: '2026-01-15T01:00:00Z', childTiersApply: true },
    lawRates: { minSpendRatePct: 25, bracketBoundary: 70_000_000, rateCreditPct: 15, rateDebitCashPct: 30, rateCulturePct: 30, rateMarketPct: 40, rateTransitPct: 40 },
    newerLawVersion: false, guide: { code: 'DEBIT_CASH', creditRoom: null },
    deduction: {
      highBracket: false, cultureByMethod: false, transitByMethod: false, credit: 14_000_000, debitCash: 2_500_000, culture: 200_000, market: 600_000, transit: 500_000,
      total: 17_800_000, threshold: 12_500_000, thresholdReached: true, remainingToThreshold: 0,
      beforeThresholdCut: 3_350_000, thresholdCut: 1_875_000, deductible: 1_475_000,
      basicLimit: 3_000_000, basicUsed: 1_475_000, extraCap: 3_000_000, extraEligible: 500_000, extraUsed: 0, amount: 1_475_000,
    },
    overduePlanItemIds: [],
    forecast: {
      deduction: {
        highBracket: false, cultureByMethod: false, transitByMethod: false, credit: 14_600_000, debitCash: 3_700_000, culture: 200_000, market: 800_000, transit: 500_000,
        total: 19_800_000, threshold: 12_500_000, thresholdReached: true, remainingToThreshold: 0,
        beforeThresholdCut: 4_025_000, thresholdCut: 1_875_000, deductible: 2_150_000,
        basicLimit: 3_000_000, basicUsed: 2_150_000, extraCap: 3_000_000, extraEligible: 580_000, extraUsed: 0, amount: 2_150_000,
      },
      difference: 152_728, completedAmount: 0, undecidedGeneral: 1_200_000, creditRoom: 0,
      advice: [{ itemId: 2, code: 'DECIDED' }, { itemId: 3, code: 'METHOD_NEUTRAL' }, { itemId: 1, code: 'DEBIT_CASH' }],
    },
    ...overrides,
  }
}

/** GET 분석과 GET 연도 기록. null이면 404(연도 기록 없음)다. 요청 횟수를 센다. */
export function serveAnalysis(analysis: TaxAnalysisView | null, view: TaxYearView | null = analysis && readyYearView()) {
  const calls = { analysis: 0, year: 0, plans: 0 }
  server.use(
    http.get('*/api/plan-items', () => { calls.plans++; return HttpResponse.json(view?.planItems ?? []) }),
    http.get('*/api/tax/years/:year/analysis', () => {
      calls.analysis++
      return analysis ? HttpResponse.json(analysis) : notFound()
    }),
    http.get('*/api/tax/years/:year', () => {
      calls.year++
      return view ? HttpResponse.json(view) : notFound()
    }),
  )
  return calls
}

/** 귀속연도마다 다른 분석과 현재 적용 세법. 없는 연도는 404다. 요청한 주소를 순서대로 모은다. */
export function serveAnalysisByYear(analyses: Record<number, TaxAnalysisView>, laws: Record<number, CurrentLaw> = {}) {
  const calls: string[] = []
  server.use(
    http.get('*/api/tax/years/:year/analysis', ({ params }) => {
      calls.push(`analysis ${params.year}`)
      const analysis = analyses[Number(params.year)]
      return analysis ? HttpResponse.json(analysis) : notFound()
    }),
    http.get('*/api/tax/law-versions/current', ({ request }) => {
      const year = new URL(request.url).searchParams.get('year')
      calls.push(`law ${year}`)
      const law = laws[Number(year)]
      return law ? HttpResponse.json(law) : notFound()
    }),
  )
  return calls
}

export function renderTaxAnalysis(options: { groups?: unknown[] } = {}) {
  return renderPage(
    <AmountMaskProvider><TaxYearProvider today={taxToday}><TaxAnalysisPage /></TaxYearProvider></AmountMaskProvider>,
    { ...options, path: '/tax/analysis' },
  )
}

export function renderTaxPlan(options: { groups?: unknown[]; groupResponse?: () => ReturnType<typeof HttpResponse.json> | Promise<ReturnType<typeof HttpResponse.json>> } = {}) {
  return renderPage(
    <AmountMaskProvider><TaxYearProvider today={taxToday}><TaxPlanPage /></TaxYearProvider></AmountMaskProvider>,
    { ...options, path: '/tax/plan' },
  )
}
