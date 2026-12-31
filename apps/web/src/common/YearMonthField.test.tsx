import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { mockViewport } from '../test/mockViewport'
import YearMonthField from './YearMonthField'

function setup(initial = '2026-11', min = '2026-11', max = '2027-12') {
  const change = vi.fn()
  function Example() {
    const [value, setValue] = useState(initial)
    return <YearMonthField label="예정한 달" value={value} minValue={min} maxValue={max} onChange={(v) => { setValue(v); change(v) }} />
  }
  render(<Example />)
  return { user: userEvent.setup(), change }
}

describe('YearMonthField', () => {
  it('names the trigger and months, limits years/months, selects and restores focus', async () => {
    const { user, change } = setup()
    const trigger = screen.getByRole('button', { name: '예정한 달 2026년 11월' })
    await user.click(trigger)
    const dialog = within(await screen.findByRole('dialog', { name: '예정한 달' }))
    expect(dialog.getByRole('button', { name: '이전 해' })).toBeDisabled()
    expect(dialog.getByRole('button', { name: '2026년 10월' })).toBeDisabled()
    expect(dialog.getByRole('button', { name: '2026년 11월', pressed: true })).toHaveFocus()
    await user.click(dialog.getByRole('button', { name: '다음 해' }))
    expect(dialog.getByRole('status')).toHaveTextContent('2027년')
    expect(dialog.getByRole('button', { name: '다음 해' })).toBeDisabled()
    await user.click(dialog.getByRole('button', { name: '2027년 3월' }))
    expect(change).toHaveBeenCalledWith('2027-03')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('moves by one/four months, home/end and years without landing outside the range', async () => {
    const { user, change } = setup()
    await user.click(screen.getByRole('button', { name: /예정한 달/ }))
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('button', { name: '2026년 11월' })).toHaveFocus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('button', { name: '2027년 1월' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: '2027년 5월' })).toHaveFocus()
    await user.keyboard('{ArrowUp}{End}')
    expect(screen.getByRole('button', { name: '2027년 12월' })).toHaveFocus()
    await user.keyboard('{PageUp}')
    expect(screen.getByRole('button', { name: '2026년 12월' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(screen.getByRole('button', { name: '2026년 11월' })).toHaveFocus()
    await user.keyboard('{PageDown}')
    expect(screen.getByRole('button', { name: '2027년 11월' })).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('button', { name: /예정한 달/ })).toHaveFocus())
    expect(change).not.toHaveBeenCalled()
  })

  it('keeps a past value visible but focuses the first available month on opening', async () => {
    const { user } = setup('2025-08')
    await user.click(screen.getByRole('button', { name: '예정한 달 2025년 8월' }))
    expect(await screen.findByRole('button', { name: '2026년 11월' })).toHaveFocus()
  })

  it('uses the named mobile sheet and returns focus on close', async () => {
    mockViewport(true)
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /예정한 달/ }))
    const dialog = within(await screen.findByRole('dialog', { name: '예정한 달' }))
    expect(dialog.getByRole('heading', { name: '예정한 달' })).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /예정한 달/ })).toHaveFocus())
  })
})
