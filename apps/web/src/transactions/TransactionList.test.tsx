import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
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
beforeEach(() => {
  localStorage.clear()
  // 월 머리글은 올해면 연도를 뺀다.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 19) })
})
afterEach(() => { vi.useRealTimers() })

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

const october = Array.from({ length: 301 }, (_, i) => ({ ...base, id: i + 1, occurredAt: '2026-10-05T12:30:00' }))
const september = [
  { ...base, id: 401, description: '가스비', amount: -10000, occurredAt: '2026-09-28T19:41:00' },
  { ...base, id: 402, description: '급여', type: 'INCOME' as const, amount: 50000, occurredAt: '2026-09-25T09:00:00' },
]
const monthButton = (month: number) => screen.getByRole('button', { name: new RegExp(`^${month}월`) })

it.each([true, false])('folds months with whole-month totals and keeps rendering past folded ones (narrow=%s)', async (narrow) => {
  mockViewport(narrow)
  const user = userEvent.setup()
  render(<TransactionList {...props} byMonth items={[...october, ...september]} />)
  expect(monthButton(10)).toHaveAttribute('aria-expanded', 'true')
  expect(monthButton(10)).toHaveTextContent('10월301건-₩ 1,204,000')
  expect(screen.getAllByText('10-05 12:30')).toHaveLength(300)
  // 300건 밖의 달은 아직 그리지 않는다. 앞 달을 접으면 그 자리가 뒤 달로 넘어간다.
  expect(screen.queryByRole('button', { name: /^9월/ })).not.toBeInTheDocument()
  await user.click(monthButton(10))
  expect(monthButton(10)).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByText('10-05 12:30')).not.toBeInTheDocument()
  expect(monthButton(9)).toHaveAttribute('aria-expanded', 'false')
  expect(monthButton(9)).toHaveTextContent('9월2건+₩ 50,000-₩ 10,000')
  expect(screen.getByRole('status')).toHaveTextContent('0 / 303건 표시')
  await user.click(monthButton(9))
  expect(screen.getByText('09-28 19:41')).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('2 / 303건 표시')
})

it.each([true, false])('toggles a month with the keyboard without opening a transaction (narrow=%s)', async (narrow) => {
  mockViewport(narrow)
  const user = userEvent.setup()
  const onSelect = vi.fn()
  render(<TransactionList {...props} byMonth onSelect={onSelect} items={[{ ...base, occurredAt: '2026-10-05T12:30:00' }, ...september]} />)
  if (narrow) {
    monthButton(10).focus()
    await user.tab()
    await user.tab()
  } else {
    // 표는 탭 정지점이 하나라 방향키로 머리글 행에 닿고, 행에서도 버튼에서도 Enter로 여닫는다.
    screen.getByRole('row', { name: /김밥/ }).focus()
    await user.keyboard('{ArrowUp}{ArrowDown}{ArrowDown}{Enter}')
    expect(monthButton(9)).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Enter}{ArrowRight}')
  }
  expect(monthButton(9)).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(monthButton(9)).toHaveAttribute('aria-expanded', 'true')
  await user.keyboard(' ')
  expect(monthButton(9)).toHaveAttribute('aria-expanded', 'false')
  expect(onSelect).not.toHaveBeenCalled()
})

it.each([true, false])('keeps selections of other months (narrow=%s)', async (narrow) => {
  mockViewport(narrow)
  const user = userEvent.setup()
  const onSelectionChange = vi.fn()
  render(<TransactionList {...props} byMonth items={[{ ...base, occurredAt: '2026-10-05T12:30:00' }, ...september]}
    selectedIds={new Set([401])} onSelectionChange={onSelectionChange} />)
  await user.click(monthButton(9))
  expect(onSelectionChange).not.toHaveBeenCalled()
  await user.click(within(screen.getByRole('row', { name: /김밥/ })).getByRole('checkbox'))
  expect(onSelectionChange).toHaveBeenLastCalledWith(new Set([1, 401]))
})

it.each([true, false])('drops month groups in amount order (narrow=%s)', (narrow) => {
  mockViewport(narrow)
  render(<TransactionList {...props} byMonth sort="AMOUNT_DESC" items={[base, ...september]} />)
  expect(screen.queryByRole('button', { name: /월/ })).not.toBeInTheDocument()
  expect(screen.getByText('09-28 19:41')).toBeInTheDocument()
})

it('opens the first month again when the table header reverses the order', async () => {
  const user = userEvent.setup()
  render(<TransactionList {...props} byMonth items={[base, ...september]} />)
  await user.click(screen.getByRole('columnheader', { name: '일시' }))
  expect(monthButton(9)).toHaveAttribute('aria-expanded', 'true')
  expect(monthButton(10)).toHaveAttribute('aria-expanded', 'false')
})

it('starts with the month of the opened transaction expanded', () => {
  render(<TransactionList {...props} byMonth selectedId={401} items={[{ ...base, occurredAt: '2026-10-05T12:30:00' }, ...september]} />)
  expect(monthButton(10)).toHaveAttribute('aria-expanded', 'true')
  expect(monthButton(9)).toHaveAttribute('aria-expanded', 'true')
})
