import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import type { TransactionType } from '../transactions/transactionsApi'
import { formatSignedWon, formatWon } from './format'

const STORAGE_KEY = 'saladbowl.amountMask'
const MASK = '₩ •••••'
const MASK_LABEL = '금액 숨김'
// 표는 단위를 따로 보여 주느라 '₩ '를 뺀 가림 기호만 쓰기도 한다.
const MASK_PATTERN = /((?:₩ )?•••••)/
type HiddenAmounts = Record<TransactionType, boolean>
const visible: HiddenAmounts = { INCOME: false, EXPENSE: false, TRANSFER: false }
const AmountMaskContext = createContext({ hidden: visible, setHidden: (_type: TransactionType, _hidden: boolean) => {} })

function readStored(): HiddenAmounts {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return { INCOME: stored?.INCOME === true, EXPENSE: stored?.EXPENSE === true, TRANSFER: stored?.TRANSFER === true }
  } catch {
    return visible
  }
}

export function AmountMaskProvider({ children }: { children: ReactNode }) {
  const [hidden, setAmounts] = useState(readStored)
  function setHidden(type: TransactionType, value: boolean) {
    const next = { ...hidden, [type]: value }
    setAmounts(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // 저장소를 못 쓰면 이번 세션 동안만 기억한다.
    }
  }
  return <AmountMaskContext.Provider value={{ hidden, setHidden }}>{children}</AmountMaskContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAmountMask() {
  return useContext(AmountMaskContext)
}

// oxlint-disable-next-line react/only-export-components
export function useAmountFormatter(kind: TransactionType | 'income' | 'expense', signed = false) {
  const { hidden } = useAmountMask()
  const masked = hidden[kind === 'income' ? 'INCOME' : kind === 'expense' ? 'EXPENSE' : kind]
  return useCallback((amount: number) => {
    if (!masked) return signed ? formatSignedWon(amount) : formatWon(amount)
    const sign = signed ? amount > 0 ? '+' : amount < 0 ? '-' : '' : ''
    return sign + MASK
  }, [masked, signed])
}

/** aria-label처럼 글자로만 전하는 이름에서 가림 기호를 읽을 수 있는 말로 바꾼다. */
// oxlint-disable-next-line react/only-export-components
export function spokenAmount(text: string) {
  return text.replaceAll(MASK, MASK_LABEL)
}

/** 금액이 들어간 글을 그대로 보여 주되, 가린 금액은 보조 기술에 '금액 숨김'으로 전한다. */
export function AmountText({ children }: { children: string }) {
  return <>{children.split(MASK_PATTERN).map((part, i) => (
    i % 2 === 1 ? <span key={i} role="img" aria-label={MASK_LABEL}>{part}</span> : part
  ))}</>
}

/** 화면에 바로 그리는 금액. 문자열이 필요한 이름·제목·차트에는 useAmountFormatter를 쓴다. */
// oxlint-disable-next-line react/only-export-components
export function useAmountText(kind: TransactionType | 'income' | 'expense', signed = false) {
  const format = useAmountFormatter(kind, signed)
  return useCallback((amount: number) => <AmountText>{format(amount)}</AmountText>, [format])
}

/** 거래의 접근성 이름에 넣을 금액. 부호가 뜻하는 수입·지출은 타입 이름으로 함께 전한다. */
// oxlint-disable-next-line react/only-export-components
export function useSpokenTransactionAmount() {
  const { hidden } = useAmountMask()
  return useCallback((type: TransactionType, amount: number) => (
    hidden[type] ? MASK_LABEL : formatSignedWon(amount)
  ), [hidden])
}

export function TransactionAmount({ type, amount }: { type: TransactionType; amount: number }) {
  const format = useAmountText(type, true)
  return format(amount)
}
