import type { Deduction, LawRates, Reason } from '../taxApi'
import { CATEGORY_LABEL, extraCategories } from './format'

type Context = { deduction: Deduction; rates: LawRates; won: (amount: number) => string }

/**
 * 추천 이유는 응답 코드·금액·세법 수치만으로 쓰고, 금액은 화면의 가림 formatter를 따른다.
 * text는 화면에 보이는 한 문장, detail은 도움말로 옮긴 근거다.
 */
export function reasonText({ code, category, amount }: Reason, { deduction: d, rates, won }: Context): { text: string; detail?: string } {
  const name = category ? CATEGORY_LABEL[category] : ''
  const money = amount === null ? '' : won(amount)
  switch (code) {
    case 'CREDIT_OVER_THRESHOLD':
      return {
        text: `${name}: 신용카드로 쓸 ${money}을 체크카드·현금영수증으로 옮겨요.`,
        detail: `최저사용금액 ${won(d.threshold)}을 넘는 사용분에는 체크카드·현금영수증 공제율 ${rates.rateDebitCashPct}%가 신용카드 ${rates.rateCreditPct}%보다 높아요.`,
      }
    case 'CREDIT_RATE_HIGHER':
      return {
        text: `${name}: 체크카드·현금영수증으로 쓸 ${money}을 신용카드로 옮겨요.`,
        detail: `이 세법은 신용카드 공제율 ${rates.rateCreditPct}%가 체크카드·현금영수증 ${rates.rateDebitCashPct}%보다 높아요.`,
      }
    case 'NO_FLEXIBLE_AMOUNT':
      return { text: '지출계획의 바꿀 수 있는 금액이 모두 0원이에요.' }
    case 'BELOW_THRESHOLD':
      return {
        text: `최저사용금액까지 ${money} 남아 연말 예상 공제액이 0원이에요.`,
        detail: `현재 누계와 지출계획을 더해도 전체 사용액이 최저사용금액 ${won(d.threshold)} 이하예요.`,
      }
    case 'LIMIT_REACHED':
      return { text: '현재 계획으로 이미 공제 한도까지 공제돼요.', detail: `기본한도에, ${extraCategories(d.highBracket)}에서 나온 공제액만큼 인정되는 추가한도를 더한 한도예요.` }
    case 'METHOD_NEUTRAL':
      return {
        text: '바꿀 수 있는 금액이 결제수단과 무관한 소비구분에만 있어요.',
        detail: `${extraCategories(d.highBracket)} 지출은 어느 결제수단으로 써도 공제율이 같아요.`,
      }
    case 'ALREADY_BEST':
      return { text: '현재 계획보다 연말 예상 소득공제액이 큰 배분이 없어요.' }
  }
}
