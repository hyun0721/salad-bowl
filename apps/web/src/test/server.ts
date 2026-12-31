import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

export const server = setupServer(
  http.get('*/api/groups/:groupId/summary/members', () => HttpResponse.json([])),
  http.get('*/api/groups/:groupId/summary/totals', () => HttpResponse.json({ months: [], incomes: [], expenses: [] })),
)
