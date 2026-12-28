import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useChartIntro } from './useChartIntro'

let enter: () => void
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) { enter = () => callback([{ isIntersecting: true }]) }
    observe() {}
    disconnect() {}
  })
})
afterEach(() => vi.useRealTimers())

function Chart({ played }: { played: Set<string> }) {
  const { ref, intro } = useChartIntro(played, 'major')
  return <div ref={ref} data-testid="chart" data-intro={intro} />
}

it('plays once when first seen and stays done after a remount', () => {
  const played = new Set<string>()
  const first = render(<Chart played={played} />)
  const chart = first.getByTestId('chart')
  expect(chart).toHaveAttribute('data-intro', 'wait')
  act(() => enter())
  expect(chart).toHaveAttribute('data-intro', 'play')
  act(() => { vi.advanceTimersByTime(700) })
  expect(chart).toHaveAttribute('data-intro', 'done')

  first.unmount()
  expect(render(<Chart played={played} />).getByTestId('chart')).toHaveAttribute('data-intro', 'done')
})

it('is already done when reduced motion is requested', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  expect(render(<Chart played={new Set()} />).getByTestId('chart')).toHaveAttribute('data-intro', 'done')
})
