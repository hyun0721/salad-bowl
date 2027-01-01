import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nProvider } from 'react-aria-components'
import { describe, expect, it, vi } from 'vitest'
import MoneyField from './MoneyField'

function Controlled({ onValue }: { onValue: (v: number | null) => void }) {
  const [value, setValue] = useState<number | null>(null)
  return <MoneyField label="금액 (원)" value={value} onChange={(v) => { setValue(v); onValue(v) }} isRequired minValue={1} />
}

describe('MoneyField', () => {
  it('updates the Korean amount while typing without committing the value', async () => {
    const user = userEvent.setup()
    const onValue = vi.fn()
    render(<I18nProvider locale="ko-KR"><Controlled onValue={onValue} /></I18nProvider>)
    const input = screen.getByLabelText('금액 (원)')

    await user.type(input, '3000000')
    expect(screen.getByText('300만원')).toBeInTheDocument()
    await user.clear(input)
    await user.type(input, '12345678')
    expect(screen.getByText('1,234만 5,678원')).toBeInTheDocument()
    expect(screen.queryByText('300만원')).not.toBeInTheDocument()
    expect(input).toHaveFocus()
    expect(onValue).not.toHaveBeenCalled()
  })

  it('shows the hint from 10000 won and removes its element when cleared', async () => {
    const user = userEvent.setup()
    render(<I18nProvider locale="ko-KR"><Controlled onValue={vi.fn()} /></I18nProvider>)
    const input = screen.getByLabelText('금액 (원)')

    await user.type(input, '9999')
    expect(screen.queryByText('9,999원')).not.toBeInTheDocument()
    await user.clear(input)
    await user.type(input, '10000')
    const hint = screen.getByText('1만원')
    await user.clear(input)
    expect(hint).not.toBeInTheDocument()
    await user.type(input, '120000000')
    expect(screen.getByText('1억 2,000만원')).toBeInTheDocument()
  })

  it('keeps the hint decorative and the input name and description unchanged', () => {
    render(<MoneyField label="금액 (원)" value={3000000} onChange={vi.fn()} />)
    const input = screen.getByLabelText('금액 (원)')
    const hint = screen.getByText('300만원')
    expect(hint).toHaveAttribute('aria-hidden', 'true')
    expect(hint.closest('[aria-live], [role="status"], [role="alert"]')).toBeNull()
    expect(input).toHaveAccessibleName('금액 (원)')
    expect(input).not.toHaveAccessibleDescription()
    expect(input).not.toHaveAttribute('aria-describedby')
  })

  it('allows disabling the Korean amount', async () => {
    const user = userEvent.setup()
    render(<MoneyField label="금액 (원)" value={3000000} onChange={vi.fn()} koreanAmount={false} />)
    expect(screen.queryByText('300만원')).not.toBeInTheDocument()
    const input = screen.getByLabelText('금액 (원)')
    await user.clear(input)
    await user.type(input, '120000000')
    expect(screen.queryByText('1억 2,000만원')).not.toBeInTheDocument()
  })

  it('requests a numeric keyboard on iPhone while keeping text formatting', () => {
    const userAgent = vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
    const platform = vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('iPhone')
    try {
      render(<I18nProvider locale="ko-KR"><Controlled onValue={vi.fn()} /></I18nProvider>)
      const input = screen.getByLabelText('금액 (원)')
      expect(input).toHaveAttribute('inputmode', 'numeric')
      expect(input).toHaveAttribute('type', 'text')
    } finally {
      userAgent.mockRestore()
      platform.mockRestore()
    }
  })

  it('formats won with separators and reports a whole number', async () => {
    const user = userEvent.setup()
    const onValue = vi.fn()
    render(<I18nProvider locale="ko-KR"><Controlled onValue={onValue} /></I18nProvider>)
    const input = screen.getByLabelText('금액 (원)')

    await user.type(input, '12345')
    await user.tab()

    expect(input).toHaveValue('12,345')
    expect(onValue).toHaveBeenLastCalledWith(12345)
    expect(screen.getByText('원')).toBeInTheDocument()
  })

  it('reports null when cleared', async () => {
    const user = userEvent.setup()
    const onValue = vi.fn()
    render(<I18nProvider locale="ko-KR"><Controlled onValue={onValue} /></I18nProvider>)
    const input = screen.getByLabelText('금액 (원)')
    await user.type(input, '5')
    await user.tab()

    await user.clear(input)
    await user.tab()

    expect(onValue).toHaveBeenLastCalledWith(null)
  })

  it('does not clamp a typed 0 and shows the min message', async () => {
    const user = userEvent.setup()
    render(<I18nProvider locale="ko-KR"><form><Controlled onValue={vi.fn()} /></form></I18nProvider>)
    const input = screen.getByLabelText('금액 (원)')

    await user.type(input, '0')
    await user.tab()

    expect(input).toHaveValue('0')
    expect(input).toBeInvalid()
    expect(await screen.findByText('1원 이상 입력하세요')).toBeInTheDocument()
  })

  it('rejects an amount over the max', async () => {
    const user = userEvent.setup()
    render(<I18nProvider locale="ko-KR"><form><Controlled onValue={vi.fn()} /></form></I18nProvider>)
    const input = screen.getByLabelText('금액 (원)')

    await user.type(input, '10000000000000')
    const hint = screen.getByText('100,000억원')
    await user.tab()

    expect(input).toBeInvalid()
    expect(await screen.findByText('금액이 너무 커요')).toBeInTheDocument()
    expect(hint).not.toBeInTheDocument()
  })
})
