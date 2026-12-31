import { apiFetch } from '../api/client'
import type { TransactionView } from '../transactions/transactionsApi'
import { DEFAULT_FILTER, DEFAULT_SORT, queryParams, type TransactionSort } from '../transactions/transactionQuery'

export type CategoryTotal = { category: string; expense: number }
export type MemberTotal = { userId: number; nickname: string; income: number; expense: number }
/** KRW만, 이체·숨긴 거래·공개를 끈 멤버 제외. 지출은 양수다. */
export type MonthlySummary = {
  month: string
  income: number
  expense: number
  byCategory: CategoryTotal[]
  byMember: MemberTotal[]
}
export type CategoryTrend = {
  months: string[]
  categories: { category: string; expenses: number[]; total: number }[]
}

/** 월별 합계. 지출은 양수이고, 환불이 더 큰 달은 음수다. */
export type TotalsTrend = { months: string[]; incomes: number[]; expenses: number[] }

export type MemberCategoryExpense = { major: string; minor: string; userId: number; expense: number }

export type SubcategoryMonth = { month: string; major: string; minor: string; expense: number }

export const dashboardApi = {
  memberCategories: (groupId: number, month: string) =>
    apiFetch<MemberCategoryExpense[]>(`/groups/${groupId}/summary/members?${new URLSearchParams({ month })}`),
  subcategories: (groupId: number, month: string, from?: string) =>
    apiFetch<SubcategoryMonth[]>(`/groups/${groupId}/summary/subcategories?${new URLSearchParams({ month, ...(from ? { from } : {}) })}`),
  summary: (groupId: number, month: string) =>
    apiFetch<MonthlySummary>(`/groups/${groupId}/summary?month=${month}`),
  categoryTransactions: (groupId: number, month: string, category: string, minor?: string, sort: TransactionSort = DEFAULT_SORT) => {
    const params = new URLSearchParams({ month, category })
    if (minor !== undefined) params.set('minor', minor)
    return apiFetch<TransactionView[]>(`/groups/${groupId}/summary/transactions?${queryParams(params, DEFAULT_FILTER, sort)}`)
  },
  trend: (groupId: number, from: string, to: string) =>
    apiFetch<CategoryTrend>(`/groups/${groupId}/summary/trend?${new URLSearchParams({ from, to })}`),
  totals: (groupId: number, from: string, to: string) =>
    apiFetch<TotalsTrend>(`/groups/${groupId}/summary/totals?${new URLSearchParams({ from, to })}`),
}
