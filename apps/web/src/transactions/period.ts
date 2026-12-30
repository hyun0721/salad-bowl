import { currentYearMonth, formatShortMonth } from '../common/format'
import type { MonthRange } from '../dashboard/trendRange'

export function monthCount({ from, to }: MonthRange): number {
  const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5))
  return index(to) - index(from) + 1
}

/** 화면에 보이는 조회 기간. 올해 안이면 `9월~11월`, 다른 해가 끼면 폭을 줄여 `25.12~26.2`. */
export function periodLabel({ from, to }: MonthRange): string {
  if (from === to) return formatShortMonth(from)
  const year = currentYearMonth().slice(0, 4)
  if (from.startsWith(year) && to.startsWith(year)) return `${formatShortMonth(from)}~${formatShortMonth(to)}`
  const dotted = (month: string) => `${month.slice(2, 4)}.${Number(month.slice(5))}`
  return `${dotted(from)}~${dotted(to)}`
}
