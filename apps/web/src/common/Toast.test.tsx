import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ToastRegion, { toast } from './Toast'

afterEach(() => vi.useRealTimers())

describe('Toast', () => {
  it('announces a message in a labelled region and hides it after 4 seconds', () => {
    vi.useFakeTimers()
    render(<ToastRegion />)

    act(() => toast('저장했어요.'))

    const region = screen.getByRole('region', { name: '알림' })
    expect(region).toHaveTextContent('저장했어요.')
    act(() => { vi.advanceTimersByTime(4100) })
    expect(screen.queryByText('저장했어요.')).not.toBeInTheDocument()
  })

  it('can be dismissed with its close button', async () => {
    const user = userEvent.setup()
    render(<ToastRegion />)
    act(() => toast('링크를 복사했어요.'))

    await user.click(screen.getByRole('button', { name: '알림 닫기' }))

    expect(screen.queryByText('링크를 복사했어요.')).not.toBeInTheDocument()
  })

  it('drops the ingredients into a decorative bowl only when asked', () => {
    render(<ToastRegion />)
    act(() => toast('거래 3건을 반영했어요.', { bowl: true }))

    const bowl = screen.getByRole('region', { name: '알림' }).querySelector('svg[viewBox="40 60 432 360"]')!
    expect(bowl).toHaveAttribute('aria-hidden', 'true')
    expect(bowl.querySelectorAll('g')).toHaveLength(4)
  })
})
