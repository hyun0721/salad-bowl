import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Icon from './Icon'

describe('Icon', () => {
  it('uses the Phosphor grid and switches regular to fill', () => {
    const { container, rerender } = render(<Icon name="home" />)
    const regular = container.querySelector('path')?.getAttribute('d')
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 256 256')
    expect(container.querySelector('svg')).toHaveAttribute('fill', 'currentColor')
    rerender(<Icon name="home" filled />)
    expect(container.querySelector('path')?.getAttribute('d')).not.toBe(regular)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
  it('keeps funnel-filled as the fill funnel alias', () => {
    const { container, rerender } = render(<Icon name="funnel" filled />)
    const filled = container.innerHTML
    rerender(<Icon name="funnel-filled" />)
    expect(container.innerHTML).toBe(filled)
  })
})
