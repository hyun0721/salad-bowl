import { render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMonthSlide } from './useMonthSlide'

const animate = vi.fn()
beforeEach(() => { animate.mockClear(); Element.prototype.animate = animate })
afterEach(() => { delete (Element.prototype as Partial<Element>).animate })

function Body({ month }: { month: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useMonthSlide(ref, month)
  return <div ref={ref} />
}

it('slides in from the side the month moved toward, only when the month changes', () => {
  const { rerender } = render(<Body month="2026-11" />)
  rerender(<Body month="2026-11" />)
  expect(animate).not.toHaveBeenCalled()

  rerender(<Body month="2026-12" />)
  expect(animate.mock.lastCall![0][0]).toEqual({ transform: 'translateX(18px)', opacity: 0 })
  rerender(<Body month="2025-12" />)
  expect(animate.mock.lastCall![0][0]).toEqual({ transform: 'translateX(-18px)', opacity: 0 })
  expect(animate).toHaveBeenCalledTimes(2)
})

it('does not move when reduced motion is requested', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const { rerender } = render(<Body month="2026-11" />)
  rerender(<Body month="2026-12" />)
  expect(animate).not.toHaveBeenCalled()
})
