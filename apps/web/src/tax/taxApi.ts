import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { apiFetch } from '../api/client'
import { ApiError } from '../api/errors'
import { errorMessage } from '../common/errorMessage'

// PR 3 응답(TaxRecordDtos)과 같은 모양. 금액은 원 단위 정수, null은 미입력이다.
// rowVersion은 서버가 주는 불투명한 값(JS 안전 정수 이하)이다. 받은 값을 그대로 돌려보내고 계산하지 않는다.
export type CardAmounts = {
  creditGeneral: number | null; creditMarket: number | null; creditTransit: number | null; creditCulture: number | null
  debitGeneral: number | null; debitMarket: number | null; debitTransit: number | null; debitCulture: number | null
}
export type CashAmounts = { general: number | null; market: number | null; transit: number | null; culture: number | null }
export type CardView = { id: number; rowVersion: number; issuerName: string; asOfDate: string; memo: string | null; amounts: CardAmounts; blankCount: number }
export type CashView = { rowVersion: number; asOfDate: string; memo: string | null; amounts: CashAmounts; blankCount: number }
export type PaymentMethod = 'UNDECIDED' | 'CREDIT' | 'DEBIT_CASH'
/** 지출계획 항목. completedOn이 null이면 남은 계획이고, 완료한 날짜는 서버가 정한다. */
export type PlanItem = {
  id: number; rowVersion: number; categoryMajor: string; categoryMinor: string | null; description: string | null
  deductionCategory: Category; paymentMethod: PaymentMethod; amount: number; plannedYear: number; plannedMonth: number; completedOn: string | null
  sharedGroupIds: number[]
}
export type LawVersionRef = { id: number; versionNo: number; appliedAt: string; childTiersApply: boolean }
/** 연도 합계표 12칸. 서버가 그 연도 자료를 더한 값이고 웹은 자료에서 다시 더하지 않는다. */
export type SpendingTotals = Record<keyof CardAmounts | 'cashGeneral' | 'cashMarket' | 'cashTransit' | 'cashCulture', number>
export type TaxYearView = {
  taxYear: number; rowVersion: number; totalSalary: number; workStartMonth: number; workEndMonth: number; childCount: number
  lawVersion: LawVersionRef | null; newerLawVersion: boolean; cards: CardView[]; cashReceipt: CashView | null; planItems: PlanItem[]
  totals: SpendingTotals; blankCount: number; hasInputs: boolean; asOfDateMismatch: boolean
}
/** 회원용 현재 적용 세법(`GET /tax/law-versions/current`) 가운데 화면이 쓰는 칸. */
export type CurrentLaw = { id: number; taxYear: number; versionNo: number; appliedAt: string; childTiersApply: boolean }

export type BasicInfoInput = { totalSalary: number; workStartMonth: number; workEndMonth: number; childCount: number; rowVersion?: number }
export type CardInput = { issuerName: string; asOfDate: string; memo: string | null; amounts: CardAmounts; rowVersion?: number }
export type CashInput = { asOfDate: string; memo: string | null; amounts: CashAmounts; rowVersion?: number }
export type PlanItemInput = Omit<PlanItem, 'id' | 'rowVersion' | 'completedOn' | 'sharedGroupIds'> & { rowVersion?: number; sharedGroupIds?: number[] }

// PR 4 분석 응답(TaxAnalysisView)과 같은 모양. 계산은 서버가 하고 웹은 그리기만 한다(TAX-44·46).
export type Category = 'GENERAL' | 'MARKET' | 'TRANSIT' | 'CULTURE'
export type AnalysisStatus = 'NO_INPUT' | 'INCOMPLETE' | 'LAW_PENDING' | 'READY'
export type LawRates = {
  minSpendRatePct: number; bracketBoundary: number
  rateCreditPct: number; rateDebitCashPct: number; rateCulturePct: number; rateMarketPct: number
  /** 대중교통 구분이 없는 세법(2027년 귀속부터)에서 null이다. */
  rateTransitPct: number | null
}
/** 소득공제액(amount)과 그 과정 값. 과정 값은 표시용으로 각각 원 미만을 버린 값이고 amount만 계산 결과다. */
export type Deduction = {
  highBracket: boolean
  /** 그 소비구분을 원래 결제수단의 일반으로 계산했다. 이때 culture·transit은 0이고 credit·debitCash에 들어 있다. */
  cultureByMethod: boolean; transitByMethod: boolean
  credit: number; debitCash: number; culture: number; market: number; transit: number; total: number
  threshold: number; thresholdReached: boolean; remainingToThreshold: number; beforeThresholdCut: number; thresholdCut: number
  deductible: number; basicLimit: number; basicUsed: number; extraCap: number; extraEligible: number; extraUsed: number; amount: number
}
/** 남은 계획 항목의 결제수단 추천. SAME_NOW는 지금은 어느 쪽이든 공제액이 같다는 뜻이다. */
export type AdviceCode = 'DECIDED' | 'METHOD_NEUTRAL' | 'SAME_NOW' | 'DEBIT_CASH' | 'CREDIT'
/** 누계 + 남은 계획 + 아직 입력자료에 없는 완료 계획. 결제수단이 미정인 금액은 추천대로 낸다고 본다. */
export type Forecast = {
  deduction: Deduction
  /** 미정인 금액을 지금까지의 결제수단 비율로 낼 때보다 늘어나는 공제액. */
  difference: number
  completedAmount: number; undecidedGeneral: number
  /** 미정 일반 지출 가운데 신용카드로 써도 공제액이 줄지 않는 금액. */
  creditRoom: number
  advice: { itemId: number; code: AdviceCode }[]
}
export type GuideCode = 'DEBIT_CASH' | 'CREDIT_ROOM_THEN_DEBIT_CASH' | 'CREDIT' | 'SAME_RATE' | 'LIMIT_REACHED'
/** 일반(일반으로 계산하는 문화체육·대중교통 포함) 지출의 현재 기준 추천. creditRoom은 신용카드로 더 써도 공제액이 같은 금액이다. */
export type CurrentGuide = { code: GuideCode; creditRoom: number | null }
export type TaxAnalysisView = {
  taxYear: number; status: AnalysisStatus; blankCount: number; totals: SpendingTotals; totalSalary: number
  estimated: boolean; asOfDateMin: string | null; asOfDateMax: string | null; partialYear: boolean
  law: LawVersionRef | null; lawRates: LawRates | null; newerLawVersion: boolean
  /** 현재 공제액. READY이거나, 입력자료가 하나도 없고 세법이 있을 때(누계 0원) 있다. lawRates도 같다. */
  deduction: Deduction | null
  /** READY일 때만 있다. 지출계획과 무관하게 현재 누계만으로 정한 추천이다. */
  guide: CurrentGuide | null
  /** 예정한 달이 자료 기준일 안에 다 지났는데 완료하지 않은 계획. 예상에서 뺐다. */
  overduePlanItemIds: number[]
  /** 세법이 있고 예상에 넣을 계획이 있을 때만 있다. */
  forecast: Forecast | null
}

const yearPath = (year: number) => `/tax/years/${year}`

/** 404는 "없음"(연도 기록 없음, 적용 세법 없음)이라 null로 돌려준다. 그룹 쿼리처럼 그룹 목록을 다시 부르지 않는다. */
async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

export const taxApi = {
  year: (year: number) => orNull(apiFetch<TaxYearView>(yearPath(year))),
  /** rowVersion이 없으면 연도 기록을 만들고(201), 있으면 기본정보를 고친다(200). */
  saveBasicInfo: (year: number, body: BasicInfoInput) => apiFetch<TaxYearView>(yearPath(year), { method: 'PUT', json: body }),
  deleteYear: (year: number, rowVersion: number) => apiFetch<void>(`${yearPath(year)}?rowVersion=${rowVersion}`, { method: 'DELETE' }),
  addCard: (year: number, body: CardInput) => apiFetch<TaxYearView>(`${yearPath(year)}/cards`, { method: 'POST', json: body }),
  saveCard: (year: number, cardId: number, body: CardInput) =>
    apiFetch<TaxYearView>(`${yearPath(year)}/cards/${cardId}`, { method: 'PUT', json: body }),
  deleteCard: (year: number, cardId: number, rowVersion: number) =>
    apiFetch<void>(`${yearPath(year)}/cards/${cardId}?rowVersion=${rowVersion}`, { method: 'DELETE' }),
  saveCashReceipt: (year: number, body: CashInput) => apiFetch<TaxYearView>(`${yearPath(year)}/cash-receipt`, { method: 'PUT', json: body }),
  currentLaw: (year: number) => orNull(apiFetch<CurrentLaw>(`/tax/law-versions/current?year=${year}`)),
  analysis: (year: number) => orNull(apiFetch<TaxAnalysisView>(`${yearPath(year)}/analysis`)),
  /** 지출계획 항목. 회원 소유라 연도 기록이 없어도 읽고 저장한다. 404는 "없음"이 아니라 실패다. */
  planItems: (year: number) => apiFetch<PlanItem[]>(`/plan-items?year=${year}`),
  addPlanItem: (body: PlanItemInput) => apiFetch<PlanItem>('/plan-items', { method: 'POST', json: body }),
  savePlanItem: (id: number, body: PlanItemInput) => apiFetch<PlanItem>(`/plan-items/${id}`, { method: 'PUT', json: body }),
  deletePlanItem: (id: number, rowVersion: number) => apiFetch<void>(`/plan-items/${id}?rowVersion=${rowVersion}`, { method: 'DELETE' }),
  /** paymentMethod는 미정이던 결제수단을 완료하면서 정할 때만 보낸다. */
  completePlanItem: (id: number, body: { paymentMethod?: PaymentMethod; rowVersion: number }) =>
    apiFetch<PlanItem>(`/plan-items/${id}/complete`, { method: 'POST', json: body }),
  reopenPlanItem: (id: number, rowVersion: number) => apiFetch<PlanItem>(`/plan-items/${id}/reopen`, { method: 'POST', json: { rowVersion } }),
  /** 연도 기록의 세법 버전을 그 연도의 현재 적용 버전으로 바꾼다(TAX-66). */
  refreshLawVersion: (year: number) => apiFetch<TaxYearView>(`${yearPath(year)}/law-version/refresh`, { method: 'POST' }),
}

/** 소득공제 쿼리 키. 머리말 `tax`는 isGroupScopedKey가 보지 않고, 로그아웃 때 queryClient.clear()로 지워진다. */
export const taxKeys = {
  year: (year: number) => ['tax', 'year', year] as const,
  currentLaw: (year: number) => ['tax', 'law', 'current', year] as const,
  analysis: (year: number) => ['tax', 'analysis', year] as const,
  plans: (year: number) => ['tax', 'plans', year] as const,
}

export function useTaxYearView(year: number) {
  return useQuery({ queryKey: taxKeys.year(year), queryFn: () => taxApi.year(year) })
}

export function usePlanItems(year: number) {
  return useQuery({ queryKey: taxKeys.plans(year), queryFn: () => taxApi.planItems(year) })
}

/**
 * 분석 결과. 연도 기록이 바뀌면 달라지므로 화면을 떠나면 캐시에 남기지 않는다(gcTime 0).
 * 입력자료 화면에서 고친 뒤 돌아왔을 때 지난 결과를 잠깐이라도 보이지 않게 하려는 것이다.
 */
export function useTaxAnalysis(year: number, enabled = true) {
  return useQuery({ queryKey: taxKeys.analysis(year), queryFn: () => taxApi.analysis(year), gcTime: 0, enabled })
}

/**
 * TaxYearView를 돌려주는 저장. 응답으로 캐시를 바꾸고(합계를 다시 계산하지 않는다) 분석을 다시 읽는다.
 * 분석을 다 읽은 뒤에 저장이 끝나므로, 저장 뒤 옮겨 간 화면은 새 결과를 그린다.
 * 캐시 키는 응답의 귀속연도다.
 */
export function useTaxSave<T>(save: (input: T) => Promise<TaxYearView>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: save,
    onSuccess: (view) => {
      client.setQueryData(taxKeys.year(view.taxYear), view)
      return client.invalidateQueries({ queryKey: taxKeys.analysis(view.taxYear) })
    },
  })
}

/** 그 해들의 계획 목록·연도 기록·분석을 새로 읽는다. 지금 화면에 없는 캐시도 읽어, 옮겨 간 화면이 지난 값을 그리지 않게 한다. */
export function reloadYears(client: QueryClient, ...years: number[]) {
  return Promise.all([...new Set(years)].flatMap((year) => [taxKeys.plans(year), taxKeys.year(year), taxKeys.analysis(year)])
    .map((queryKey) => client.invalidateQueries({ queryKey, refetchType: 'all' })))
}

/** 지출계획 항목의 저장·완료·되돌리기. 저장한 해(previousYear에서 옮겼으면 두 해 모두)를 다 읽은 뒤에 끝난다. */
export function usePlanSave<T>(save: (input: T) => Promise<PlanItem>, previousYear?: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: save,
    onSuccess: (saved) => reloadYears(client, previousYear ?? saved.plannedYear, saved.plannedYear),
  })
}

/** 다른 곳에서 먼저 고쳤거나(409) 지운(404) 자료에 대한 저장. 새로 불러와야 다시 저장할 수 있다. */
export function isStale(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 409 || error.status === 404)
}

/** 확인·채우기처럼 입력이 없는 동작의 실패 문구. 다른 곳에서 바뀌었으면 호출한 쪽이 새로 불러온다. */
export function actionError(error: unknown): string {
  return isStale(error) ? '다른 곳에서 수정되거나 삭제됐어요. 새로 불러온 내용을 확인한 뒤 다시 시도해 주세요.' : errorMessage(error)
}
