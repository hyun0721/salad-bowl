import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import PeriodPicker from './PeriodPicker'
import { periodLabel } from './period'

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 19) }) })
afterEach(() => { vi.useRealTimers() })

it('shortens the label only when another year is involved', () => {
  expect(periodLabel({ from: '2026-10', to: '2026-10' })).toBe('10월')
  expect(periodLabel({ from: '2026-09', to: '2026-11' })).toBe('9월~11월')
  expect(periodLabel({ from: '2025-12', to: '2026-02' })).toBe('25.12~26.2')
  expect(periodLabel({ from: '2025-01', to: '2025-12' })).toBe('25.1~25.12')
})

it('steps across the year by the chosen length and announces it', async () => {
  const onChange = vi.fn()
  render(<PeriodPicker value={{ from: '2026-01', to: '2026-03' }} onChange={onChange} />)
  await userEvent.setup().click(screen.getByRole('button', { name: '이전 3개월' }))
  expect(onChange).toHaveBeenCalledWith({ from: '2025-10', to: '2025-12' })
  expect(screen.getByText('2025년 10월부터 2025년 12월까지')).toHaveAttribute('aria-live', 'polite')
})

it('keeps the preset length while a month changes and applies only on the button', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<PeriodPicker value={{ from: '2026-10', to: '2026-10' }} onChange={onChange} />)
  await user.click(screen.getByRole('button', { name: '조회 기간, 2026년 10월' }))
  expect(screen.getByRole('radio', { name: '1개월' })).toBeChecked()
  await user.click(screen.getByRole('radio', { name: '6개월' }))
  expect(screen.getByLabelText('시작 월')).toHaveValue('2026-05')
  fireEvent.change(screen.getByLabelText('끝 월'), { target: { value: '2026-08' } })
  expect(screen.getByLabelText('시작 월')).toHaveValue('2026-03')
  expect(onChange).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: '적용' }))
  expect(onChange).toHaveBeenCalledWith({ from: '2026-03', to: '2026-08' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('blocks reversed and longer than twelve month ranges with the trend message', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<PeriodPicker value={{ from: '2026-09', to: '2026-10' }} onChange={onChange} />)
  await user.click(screen.getByRole('button', { name: /^조회 기간/ }))
  expect(screen.getByRole('radio', { name: '직접' })).toBeChecked()
  for (const from of ['2026-11', '2025-10']) {
    fireEvent.change(screen.getByLabelText('시작 월'), { target: { value: from } })
    expect(screen.getByRole('alert')).toHaveTextContent('기간은 최대 12개월이고, 시작 월이 끝 월보다 늦을 수 없어요.')
    expect(screen.getByRole('button', { name: '적용' })).toBeDisabled()
  }
  fireEvent.change(screen.getByLabelText('시작 월'), { target: { value: '2025-11' } })
  await user.click(screen.getByRole('button', { name: '적용' }))
  expect(onChange).toHaveBeenCalledWith({ from: '2025-11', to: '2026-10' })
})

it('returns to an incomplete month instead of applying the previous one', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<PeriodPicker value={{ from: '2026-09', to: '2026-10' }} onChange={onChange} />)
  await user.click(screen.getByRole('button', { name: /^조회 기간/ }))
  fireEvent.change(screen.getByLabelText('시작 월'), { target: { value: '' } })
  await user.click(screen.getByRole('button', { name: '적용' }))
  expect(onChange).not.toHaveBeenCalled()
  expect(screen.getByLabelText('시작 월')).toHaveFocus()
})
