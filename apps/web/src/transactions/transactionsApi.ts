import { apiFetch } from '../api/client'
import type { MonthRange } from '../dashboard/trendRange'
import type { SpendingCategory } from './transactionLink'
import { DEFAULT_FILTER, DEFAULT_SORT, queryParams, type TransactionFilterValue, type TransactionSort } from './transactionQuery'

export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER'

/** 화면용 거래. type·categoryMajor·categoryMinor·memo는 override가 있으면 override 값이다. amount는 부호가 있다. */
export type TransactionView = {
  id: number
  ownerId: number
  ownerNickname: string
  occurredAt: string
  type: TransactionType
  categoryMajor: string
  categoryMinor: string
  description: string
  amount: number
  currency: string
  paymentMethod: string
  memo: string | null
  hidden: boolean
  source: 'IMPORT' | 'MANUAL'
  edited: boolean
  editable: boolean
}

export type TransactionPatch = { type?: TransactionType; categoryMajor?: string; categoryMinor?: string; memo?: string; hidden?: boolean }

export type BulkTransactionPatch = Omit<TransactionPatch, 'memo'> & { addTags?: string[]; removeTags?: string[] }

export type ManualTransactionInput = {
  occurredAt: string
  type: TransactionType
  categoryMajor: string
  categoryMinor?: string
  description: string
  amount: number
  paymentMethod?: string
  memo?: string
}

export type AuditView = {
  actorId: number
  actorNickname: string
  field: string
  before: string | null
  after: string | null
  changedAt: string
}

export type MonthDeleteResult = { deletedImported: number; deletedManual: number }

// 한 달이면 month로 보내 기간 조회가 없는 이전 서버에서도 동작한다.
function listParams({ from, to }: MonthRange, category: SpendingCategory | null) {
  const params = new URLSearchParams(from === to ? { month: from } : { from, to })
  if (category) {
    params.set('category', category.major)
    if (category.minor !== null) params.set('minor', category.minor)
  }
  return params
}

export const transactionsApi = {
  deleteMonth: (month: string, includeManual: boolean) =>
    apiFetch<MonthDeleteResult>(
      `/me/transactions?${new URLSearchParams({ month, includeManual: String(includeManual) })}`,
      { method: 'DELETE' }),
  mine: (period: MonthRange, filter: TransactionFilterValue = DEFAULT_FILTER, sort: TransactionSort = DEFAULT_SORT, category: SpendingCategory | null = null) =>
    apiFetch<TransactionView[]>(`/me/transactions?${queryParams(listParams(period, category), filter, sort)}`),
  group: (groupId: number, period: MonthRange, memberId: number | null, filter: TransactionFilterValue = DEFAULT_FILTER, sort: TransactionSort = DEFAULT_SORT, category: SpendingCategory | null = null) => {
    const params = listParams(period, category)
    if (memberId !== null) params.set('memberId', String(memberId))
    return apiFetch<TransactionView[]>(`/groups/${groupId}/transactions?${queryParams(params, filter, sort)}`)
  },
  bulkUpdate: (ids: number[], patch: BulkTransactionPatch) =>
    apiFetch<{ updated: number }>('/transactions/bulk', { method: 'PATCH', json: { ids, ...patch } }),
  update: (id: number, patch: TransactionPatch) =>
    apiFetch<TransactionView>(`/transactions/${id}`, { method: 'PATCH', json: patch }),
  remove: (id: number) => apiFetch<void>(`/transactions/${id}`, { method: 'DELETE' }),
  audits: (id: number) => apiFetch<AuditView[]>(`/transactions/${id}/audits`),
  addManual: (input: ManualTransactionInput) =>
    apiFetch<TransactionView>('/me/transactions', { method: 'POST', json: input }),
}
