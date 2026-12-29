import type { TransactionView } from '../transactions/transactionsApi'

/** summarize의 지출과 같은 규칙: 원화 지출만 세고 환불은 차감한다. */
const isExpense = (tx: TransactionView) => tx.currency === 'KRW' && tx.type === 'EXPENSE'

/** 대시보드 집계와 같이 빈 대분류는 '미분류' 한 묶음으로 본다. */
export const majorName = (tx: TransactionView) => tx.categoryMajor.trim() ? tx.categoryMajor : '미분류'

export const expensesOf = (txs: TransactionView[], category: string) =>
  txs.filter((tx) => isExpense(tx) && majorName(tx) === category)

export function categoryTotals(txs: TransactionView[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const tx of txs) {
    if (isExpense(tx)) totals.set(majorName(tx), (totals.get(majorName(tx)) ?? 0) - tx.amount)
  }
  return totals
}

const TOP = 5

export function topCategories(txs: TransactionView[]) {
  return [...categoryTotals(txs)].map(([name, amount]) => ({ name, amount }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'ko'))
    .slice(0, TOP)
}

export function topTransactions(txs: TransactionView[]) {
  return txs.filter((tx) => isExpense(tx) && tx.amount < 0)
    .sort((a, b) => a.amount - b.amount || a.description.localeCompare(b.description, 'ko') || a.id - b.id)
    .slice(0, TOP)
}
