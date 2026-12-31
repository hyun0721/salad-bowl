import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import TotalsCards from './TotalsCards'
import ui from './ui.module.css'
import styles from './TotalsCards.module.css'
import { AmountMaskProvider } from './AmountMask'

describe('TotalsCards', () => {
  it('shows income and expense in won and reports which one was pressed', async () => {
    const onSelect = vi.fn()
    render(<TotalsCards income={3000000} expense={250000} onSelect={onSelect} />)
    const income = screen.getByRole('button', { name: '수입 ₩ 3,000,000' })
    expect(income.parentElement).toHaveClass(ui.card)
    expect(income).not.toHaveClass(ui.card)
    expect(income).toHaveTextContent('₩ 3,000,000')
    expect(income).not.toHaveTextContent('(원)')
    expect(income).not.toHaveAttribute('aria-haspopup')
    await userEvent.click(screen.getByRole('button', { name: '지출 ₩ 250,000' }))
    expect(onSelect).toHaveBeenCalledWith('expense')
  })

  it('shares the home card without nesting another card and keeps large amounts intact', () => {
    const { container } = render(<section className={ui.card}><TotalsCards embedded income={1234567890123} expense={987654321} onSelect={() => {}} /></section>)
    expect(container.querySelectorAll(`.${ui.card}`)).toHaveLength(1)
    expect(screen.getByRole('button', { name: '수입 ₩ 1,234,567,890,123' })).toHaveTextContent('₩ 1,234,567,890,123')
  })

  it('marks the cards as dialog openers when asked', () => {
    render(<TotalsCards income={0} expense={0} onSelect={() => {}} opensDialog />)
    expect(screen.getByRole('button', { name: '수입 ₩ 0' })).toHaveAttribute('aria-haspopup', 'dialog')
  })
})

it('renders noninteractive totals without action styles or accessible labels when onSelect is absent', async () => {
  const { container } = render(<TotalsCards income={100} expense={200} opensDialog />)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  for (const total of container.querySelectorAll(`.${styles.total}`)) {
    expect(total.tagName).toBe('DIV')
    expect(total).not.toHaveAttribute('tabindex')
    expect(total).not.toHaveAttribute('aria-label')
    expect(total).not.toHaveAttribute('aria-haspopup')
    expect(total).not.toHaveClass(styles.action)
  }
  await userEvent.tab()
  expect(document.body).toHaveFocus()
})

it('announces masked read-only totals', () => {
  localStorage.setItem('saladbowl.amountMask', JSON.stringify({ INCOME: true, EXPENSE: true }))
  render(<AmountMaskProvider><TotalsCards income={100} expense={200} /></AmountMaskProvider>)
  expect(screen.getAllByLabelText('금액 숨김')).toHaveLength(2)
  expect(document.body).not.toHaveTextContent(/₩ \d/)
})
