import { describe, expect, it } from 'vitest'
import { formatWon } from '../../common/format'
import { analysisView } from '../../test/taxFixtures'
import { reasonText } from './reasonText'

const { deduction, lawRates } = analysisView()
const context = { deduction: deduction!, rates: lawRates!, won: formatWon }
const high = { ...context, deduction: { ...deduction!, highBracket: true, cultureByMethod: true } }

describe('reasonText', () => {
  it('writes each reason only from the response codes and numbers', () => {
    expect(reasonText({ code: 'CREDIT_OVER_THRESHOLD', category: 'GENERAL', amount: 1_018_183 }, context)).toEqual({
      text: '일반: 신용카드로 쓸 ₩ 1,018,183을 체크카드·현금영수증으로 옮겨요.',
      detail: '최저사용금액 ₩ 12,500,000을 넘는 사용분에는 체크카드·현금영수증 공제율 30%가 신용카드 15%보다 높아요.',
    })
    expect(reasonText({ code: 'CREDIT_RATE_HIGHER', category: 'CULTURE', amount: 50_000 }, { ...context, rates: { ...lawRates!, rateCreditPct: 35 } })).toEqual({
      text: '문화체육: 체크카드·현금영수증으로 쓸 ₩ 50,000을 신용카드로 옮겨요.',
      detail: '이 세법은 신용카드 공제율 35%가 체크카드·현금영수증 30%보다 높아요.',
    })
    expect(reasonText({ code: 'NO_FLEXIBLE_AMOUNT', category: null, amount: null }, context))
      .toEqual({ text: '지출계획의 바꿀 수 있는 금액이 모두 0원이에요.' })
    expect(reasonText({ code: 'BELOW_THRESHOLD', category: null, amount: 700_001 }, context)).toEqual({
      text: '최저사용금액까지 ₩ 700,001 남아 연말 예상 공제액이 0원이에요.',
      detail: '현재 누계와 지출계획을 더해도 전체 사용액이 최저사용금액 ₩ 12,500,000 이하예요.',
    })
    expect(reasonText({ code: 'LIMIT_REACHED', category: null, amount: null }, context)).toEqual({
      text: '현재 계획으로 이미 공제 한도까지 공제돼요.',
      detail: '기본한도에, 전통시장·대중교통·문화체육에서 나온 공제액만큼 인정되는 추가한도를 더한 한도예요.',
    })
    expect(reasonText({ code: 'METHOD_NEUTRAL', category: null, amount: null }, context).detail)
      .toBe('전통시장·대중교통·문화체육 지출은 어느 결제수단으로 써도 공제율이 같아요.')
    expect(reasonText({ code: 'METHOD_NEUTRAL', category: null, amount: null }, high).detail)
      .toBe('전통시장·대중교통 지출은 어느 결제수단으로 써도 공제율이 같아요.')
    expect(reasonText({ code: 'ALREADY_BEST', category: null, amount: null }, context))
      .toEqual({ text: '현재 계획보다 연말 예상 소득공제액이 큰 배분이 없어요.' })
  })

  it('follows the amount mask through the formatter it is given', () => {
    expect(JSON.stringify(reasonText({ code: 'BELOW_THRESHOLD', category: null, amount: 700_001 }, { ...context, won: () => '₩ •••••' })))
      .not.toMatch(/\d{3},\d{3}/)
  })
})
