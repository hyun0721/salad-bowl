import type { Category, Deduction, PaymentMethod, PlanItem } from '../taxApi'

export const METHOD_LABEL: Record<PaymentMethod, string> = { UNDECIDED: '미정', CREDIT: '신용카드', DEBIT_CASH: '체크·현금영수증' }

/** 목록에서 부르는 이름. 내용이 없으면 소분류, 그것도 없으면 대분류다. */
export function itemName(item: PlanItem): string {
  return item.description || item.categoryMinor || item.categoryMajor
}

/** 예정한 연·월을 `YYYY-MM`으로. */
export function plannedYearMonth(item: PlanItem): string {
  return `${item.plannedYear}-${String(item.plannedMonth).padStart(2, '0')}`
}

/** 분류에 맞춘 공제 구분 제안. */
export function suggestedCategory(major: string): Category {
  return major === '문화/여가' || major === '문화' ? 'CULTURE' : 'GENERAL'
}

/** 완료할 때 무엇으로 냈는지 물어야 하는 항목. 결제수단에 따라 공제액이 달라질 수 있는 미정 지출이다. 아직 계산하지 못하면(d가 null) 묻는다. */
export function asksPaymentMethod(item: PlanItem, d: Deduction | null): boolean {
  return item.paymentMethod === 'UNDECIDED'
    && (item.deductionCategory === 'GENERAL' || (item.deductionCategory === 'CULTURE' && (d?.cultureByMethod ?? true)))
}

const UTILITIES = '공과금·관리비·인터넷 요금은 공제 대상이 아니에요.'
const INSURANCE = '보험료는 공제 대상이 아니에요.'
const HOUSING = { '관리비': UTILITIES, '공과금': UTILITIES, '인터넷': UTILITIES }

/**
 * 신용카드 등 사용금액에서 빼는 지출이라 계획에 넣지 않는 분류(조세특례제한법 시행령 제121조의2 제6항).
 * 분류 전체가 대상일 때만 막는다. 교육/학습이나 단말기 구입이 섞이는 이동통신처럼
 * 일부만 빠지는 분류는 막지 않는다.
 */
const BLOCKED: Record<string, string | Record<string, string>> = {
  '보험': INSURANCE,
  '금융': '세금·이자·금융 수수료는 공제 대상이 아니에요.',
  '주거/통신': HOUSING,
  '주거': HOUSING,
  '자동차': { '통행료': '도로 통행료는 공제 대상이 아니에요.', '차량보험': INSURANCE },
}

export function blockedReason(major: string, minor: string): string | null {
  const rule = Object.hasOwn(BLOCKED, major) ? BLOCKED[major] : undefined
  if (typeof rule !== 'object') return rule ?? null
  return Object.hasOwn(rule, minor) ? rule[minor] : null
}
