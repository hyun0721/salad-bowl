import { isYearMonth } from '../common/format'
import { rangeError, type MonthRange } from '../dashboard/trendRange'

/** 추이의 분류 하나. minor가 null이면 대분류 전체다. */
export type SpendingCategory = { major: string; minor: string | null }
export const categoryLabel = ({ major, minor }: SpendingCategory) => minor === null ? major : `${major} · ${minor}`

/** 주소에 담는 조회 조건. 대시보드에서 연 목록만 주소에 조건이 있다. */
export type TransactionLink = { period: MonthRange; scope: 'mine' | 'group'; category: SpendingCategory | null }

export function linkSearch({ period, scope, category }: TransactionLink): string {
  const params = new URLSearchParams(period)
  if (category) {
    params.set('category', category.major)
    if (category.minor !== null) params.set('minor', category.minor)
  }
  if (scope === 'mine') params.set('scope', scope)
  return `?${params}`
}

/** 기간이 없거나 잘못된 주소는 연결로 보지 않고 null을 준다. */
export function parseLink(params: URLSearchParams): TransactionLink | null {
  const from = params.get('from')
  const to = params.get('to')
  if (!isYearMonth(from) || !isYearMonth(to) || rangeError(from, to) !== null) return null
  const major = params.get('category')
  return {
    period: { from, to },
    scope: params.get('scope') === 'mine' ? 'mine' : 'group',
    category: major ? { major, minor: params.get('minor') } : null,
  }
}
