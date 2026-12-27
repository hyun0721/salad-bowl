import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { mockViewport } from '../test/mockViewport'
import { AmountMaskProvider, useAmountMask } from '../common/AmountMask'
import TransactionList from './TransactionList'
import { TransactionCard } from './transactionRows'
import type { TransactionView } from './transactionsApi'

const base: TransactionView = {
  id: 1, ownerId: 1, ownerNickname: '멤버', occurredAt: '2026-10-05T00:30:00+09:00', type: 'EXPENSE',
  categoryMajor: '식비', categoryMinor: '점심', description: '김밥', amount: -4000, currency: 'KRW',
  paymentMethod: '현금', memo: null, hidden: false, source: 'IMPORT', edited: false, editable: true,
}
const props = { showOwner: false, selectedId: null, onSelect: vi.fn() }
beforeEach(() => localStorage.clear())

it('always renders three card lines and puts statuses before the owner', () => {
  const { container, rerender } = render(<TransactionCard tx={base} showOwner={false} />)
  expect(container.children).toHaveLength(3)
  expect(container.children[2]).toBeEmptyDOMElement()
  rerender(<TransactionCard tx={{ ...base, memo: '#점심 긴 메모', edited: true, hidden: true }} showOwner />)
  expect(container.children).toHaveLength(3)
  expect(container.children[2]).toHaveTextContent(/#점심.*메모.*긴 메모.*수정됨.*숨김.*멤버/)
})

it.each([true, false])('groups dates with full-day totals before batching (narrow=%s)', (narrow) => {
  mockViewport(narrow)
  const items = Array.from({ length: 301 }, (_, i) => ({ ...base, id: i + 1, hidden: true }))
  items.push({ ...base, id: 302, occurredAt: '2026-10-04T10:00:00' })
  render(<TransactionList {...props} items={items} />)
  expect(screen.getByText('10월 5일 (월)')).toBeVisible()
  expect(screen.getByText('-₩ 1,204,000')).toBeVisible()
  expect(screen.queryByText('10월 4일 (일)')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('300 / 302건 표시')
  expect(screen.getAllByText('00:30')).toHaveLength(300)
})

it('reuses won-only income/expense/refund totals and masks each kind separately', () => {
  mockViewport(true)
  localStorage.setItem('saladbowl.amountMask', JSON.stringify({ INCOME: true }))
  render(<AmountMaskProvider><TransactionList {...props} items={[
    base, { ...base, id: 2, amount: 5000 }, { ...base, id: 3, type: 'INCOME', amount: 50000 },
    { ...base, id: 4, type: 'TRANSFER', amount: 99999 }, { ...base, id: 5, currency: 'USD', amount: -99999 },
  ]} /></AmountMaskProvider>)
  const header = screen.getByText('10월 5일 (월)').parentElement!
  expect(header).toHaveTextContent('+₩ •••••+₩ 1,000')
  expect(header).not.toHaveTextContent('99,999')
})

it.each([true, false])('does not group amount order (narrow=%s)', (narrow) => {
  mockViewport(narrow)
  render(<TransactionList {...props} items={[base]} sort="AMOUNT_DESC" />)
  expect(screen.queryByText('10월 5일 (월)')).not.toBeInTheDocument()
  expect(screen.getByText('10-05 00:30')).toBeVisible()
})

it('table header sorting overrides server order and switches date grouping', async () => {
  const user = userEvent.setup()
  render(<TransactionList {...props} items={[base, { ...base, id: 2, occurredAt: '2026-10-04T10:00:00' }]} />)
  await user.click(screen.getByRole('columnheader', { name: '금액' }))
  expect(screen.queryByText('10월 5일 (월)')).not.toBeInTheDocument()
  await user.click(screen.getByRole('columnheader', { name: '일시' }))
  expect(screen.getByRole('columnheader', { name: '시각' })).toHaveAttribute('aria-sort', 'ascending')
  expect(screen.getByText('10월 4일 (일)').compareDocumentPosition(screen.getByText('10월 5일 (월)')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await user.click(screen.getByRole('columnheader', { name: '시각' }))
  expect(screen.getByText('10월 5일 (월)').compareDocumentPosition(screen.getByText('10월 4일 (일)')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

it.each([true, false])('headers do not act or select, including select all (narrow=%s)', async (narrow) => {
  mockViewport(narrow)
  const user = userEvent.setup()
  const onSelect = vi.fn()
  const onSelectionChange = vi.fn()
  render(<TransactionList {...props} onSelect={onSelect} items={[base]} selectedIds={new Set()} onSelectionChange={onSelectionChange} />)
  await user.click(screen.getByText('10월 5일 (월)'))
  await user.keyboard('{Enter}')
  expect(onSelect).not.toHaveBeenCalled()
  expect(onSelectionChange).not.toHaveBeenCalled()
  const row = screen.getByRole('row', { name: /김밥/ })
  await user.click(within(row).getByRole('checkbox'))
  expect(onSelectionChange).toHaveBeenLastCalledWith(new Set([1]))
  row.focus()
  await user.keyboard('{Control>}a{/Control}')
  expect(onSelectionChange).toHaveBeenLastCalledWith(new Set([1]))
})

it.each([true, false])('skips day headers on keyboard navigation and preserves current-row updates (narrow=%s)', async (narrow) => {
  mockViewport(narrow)
  const user = userEvent.setup()
  const onSelect = vi.fn()
  const items = [base, { ...base, id: 2, description: '커피', occurredAt: '2026-10-04T10:00:00' }]
  const { rerender } = render(<TransactionList {...props} items={items} onSelect={onSelect} />)
  await user.click(screen.getByText('10월 5일 (월)'))
  await user.keyboard('{Enter}')
  expect(onSelect).not.toHaveBeenCalled()
  await user.click(screen.getByRole('row', { name: /김밥/ }))
  await user.keyboard('{ArrowDown}{Enter}')
  expect(onSelect.mock.calls).toEqual([[1], [2]])
  rerender(<TransactionList {...props} items={items} onSelect={onSelect} selectedId={2} />)
  expect(screen.getByRole('row', { name: /커피/ })).toHaveClass('current')
  expect(screen.getByRole('row', { name: /김밥/ })).not.toHaveClass('current')
})

it.each([true, false])('follows ascending server dates before header sorting and omits zero totals (narrow=%s)', (narrow) => {
  mockViewport(narrow)
  render(<TransactionList {...props} sort="DATE_ASC" items={[
    { ...base, id: 2, occurredAt: '2026-10-04T10:00:00', type: 'TRANSFER' }, base,
  ]} />)
  const first = screen.getByText('10월 4일 (일)')
  expect(first.compareDocumentPosition(screen.getByText('10월 5일 (월)')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(first.parentElement).not.toHaveTextContent('₩')
})

it('masks the expense total without masking income', () => {
  mockViewport(true)
  localStorage.setItem('saladbowl.amountMask', JSON.stringify({ EXPENSE: true }))
  render(<AmountMaskProvider><TransactionList {...props} items={[base, { ...base, id: 2, type: 'INCOME', amount: 50000 }]} /></AmountMaskProvider>)
  expect(screen.getByText('10월 5일 (월)').parentElement).toHaveTextContent('+₩ 50,000-₩ •••••')
})

function MaskExpenseButton() {
  const { setHidden } = useAmountMask()
  return <button onClick={() => setHidden('EXPENSE', true)}>지출 가리기</button>
}

it.each([false, true])('updates day totals and masking after render (narrow=%s)', async (narrow) => {
  mockViewport(narrow)
  const user = userEvent.setup()
  const view = (amount: number) => <AmountMaskProvider><MaskExpenseButton /><TransactionList {...props} items={[{ ...base, amount }]} /></AmountMaskProvider>
  const { rerender } = render(view(-4000))
  expect(screen.getByText('10월 5일 (월)').parentElement).toHaveTextContent('-₩ 4,000')
  rerender(view(-8000))
  expect(screen.getByText('10월 5일 (월)').parentElement).toHaveTextContent('-₩ 8,000')
  if (narrow) expect(screen.getByRole('row', { name: /지출 -₩ 8,000/ })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '지출 가리기' }))
  if (narrow) expect(screen.getByRole('row', { name: /지출 금액 숨김/ })).toBeInTheDocument()
  expect(screen.getByText('10월 5일 (월)').parentElement).toHaveTextContent('-₩ •••••')
})
