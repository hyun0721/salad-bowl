import { useState } from 'react'
import { shiftMonth } from '../common/format'

export type RangePreset = 'prev' | '3' | '6' | '12' | 'custom'
export type MonthRange = { from: string; to: string }

export function addMonths(month: string, n: number): string {
  return shiftMonth(month, n)
}

export function presetRange(preset: Exclude<RangePreset, 'custom'>, month: string): MonthRange {
  const count = preset === 'prev' ? 2 : Number(preset)
  return { from: addMonths(month, 1 - count), to: month }
}

export function rangeError(from: string, to: string): string | null {
  const [fromYear, fromMonth] = from.split('-').map(Number)
  const [toYear, toMonth] = to.split('-').map(Number)
  const months = (toYear - fromYear) * 12 + toMonth - fromMonth + 1
  return months < 1 || months > 12
    ? '기간은 최대 12개월이고, 시작 월이 끝 월보다 늦을 수 없어요.'
    : null
}

/** 추이 카드 하나의 기간 선택. 직접 지정은 직전 프리셋의 범위에서 시작한다. */
export function useTrendRange(month: string, saved?: { preset: RangePreset; customRange: MonthRange }) {
  const [preset, setPreset] = useState<RangePreset>(saved?.preset ?? '3')
  const [customRange, setCustomRange] = useState<MonthRange>(() => saved?.customRange ?? presetRange('3', month))
  const range = preset === 'custom' ? customRange : presetRange(preset, month)
  const error = preset === 'custom' ? rangeError(range.from, range.to) : null

  function selectPreset(id: string) {
    const next = id as RangePreset
    if (next === 'custom' && preset !== 'custom') {
      setCustomRange(presetRange(preset, month))
    }
    setPreset(next)
  }

  return { preset, customRange, range, error, selectPreset, setCustomRange }
}
export type TrendRange = ReturnType<typeof useTrendRange>
