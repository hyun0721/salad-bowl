import type { AdviceCode, CurrentGuide, Deduction, Forecast, LawRates } from '../taxApi'
import { extraCategories } from './format'

// 추천 결론의 문구. 소득공제 추천 화면과 홈 카드가 같이 써서 두 화면의 결론이 어긋나지 않는다.

type Won = (amount: number) => string

export const ANY = '어느 결제수단이든 같아요'
const DEBIT_CASH = '체크카드·현금영수증이 유리해요'
const CREDIT = '신용카드가 유리해요'

const CONCLUSION: Partial<Record<AdviceCode, string>> = { SAME_NOW: ANY, DEBIT_CASH, CREDIT }

/** 남은 계획의 결론. 미정 항목의 추천은 모두 같은 코드다. 미정이 없으면 비교할 것이 없어 null이다. */
export function planGuide(f: Forecast, compare: boolean, won: Won) {
  const method = f.advice.map(({ code }) => CONCLUSION[code]).find(Boolean)
  if (!method) return null
  return { method, note: compare && f.difference > 0 ? `지금 비율대로 쓸 때보다 소득공제액이 ${won(f.difference)} 늘어나요.` : null }
}

/** 지출계획 없이 현재 누계와 세법만으로 정한 결론. */
export function generalGuide({ code, creditRoom }: CurrentGuide, d: Deduction, rates: LawRates, won: Won) {
  const debit = `체크카드·현금영수증 ${rates.rateDebitCashPct}%`
  const credit = `신용카드 ${rates.rateCreditPct}%`
  switch (code) {
    case 'DEBIT_CASH':
      return {
        method: DEBIT_CASH, note: `공제율 ${rates.rateDebitCashPct}% · ${credit}`,
        detail: `신용카드 사용액이 최저사용금액 ${won(d.threshold)}을 채워, 앞으로 쓰는 금액은 공제율이 높은 체크카드·현금영수증이 유리해요. 공제 한도에 닿으면 차이가 없어져요.`,
      }
    case 'CREDIT_ROOM_THEN_DEBIT_CASH':
      return {
        method: DEBIT_CASH, note: `신용카드도 ${won(creditRoom ?? 0)}까지는 공제액이 같아요`,
        detail: `최저사용금액 ${won(d.threshold)}은 신용카드 사용액부터 채워요. 신용카드가 그 금액에 이를 때까지는 무엇으로 써도 공제액이 같고, 넘으면 공제율이 ${debit}, ${credit}로 달라져요. 공제 한도에 닿으면 차이가 없어져요.`,
      }
    case 'CREDIT':
      return {
        method: CREDIT, note: `공제율 ${rates.rateCreditPct}% · ${debit}`,
        detail: '적용 세법의 신용카드 공제율이 더 높아요. 신용카드 사용액이 최저사용금액에 이르기 전이나 공제 한도에 닿은 뒤에는 차이가 없을 수 있어요.',
      }
    case 'SAME_RATE':
      return { method: ANY, note: `공제율 ${rates.rateCreditPct}%`, detail: '적용 세법의 신용카드와 체크카드·현금영수증 공제율이 같아요.' }
    case 'LIMIT_REACHED':
      return { method: ANY, note: '이 지출로는 공제액이 더 늘지 않아요', detail: `이 지출로 받을 수 있는 공제액을 이미 다 채웠어요. 추가한도는 ${extraCategories(d)}에서 나온 공제액만큼만 인정돼요.` }
  }
}
