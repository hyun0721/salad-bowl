import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CategoryIcon from './CategoryIcon'

describe('CategoryIcon', () => {
  it('stores each SVG path only once for shared category icons', () => {
    const source = readFileSync('src/common/CategoryIcon.tsx', 'utf8')
    const paths = [...source.matchAll(/ d="([^"]+)"/g)].map((match) => match[1])
    expect(paths.length).toBeGreaterThan(0)
    expect(new Set(paths).size).toBe(paths.length)
  })
  it.each([['주거', '주거/통신'], ['문화', '문화/여가'], ['의료', '의료/건강'], ['내계좌이체', '이체'], ['금융수입', '저축']])('shares the icon for %s and %s', (short, original) => {
    const { container, rerender } = render(<CategoryIcon name={original} />)
    const expected = container.innerHTML
    rerender(<CategoryIcon name={short} />)
    expect(container.innerHTML).toBe(expected)
  })
  it('renders the provided shopping bag duotone for 쇼핑', () => {
    const { container } = render(<CategoryIcon name="쇼핑" />)
    expect(container.querySelector('[opacity="0.2"]')).toHaveAttribute('d', 'M224,56V200a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V56a8,8,0,0,1,8-8H216A8,8,0,0,1,224,56Z')
  })
  it('renders decorative duotone paths for exact category names', () => {
    const { container } = render(<CategoryIcon name="급여" />)
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 256 256')
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('[opacity="0.2"]')).not.toBeNull()
  })
  it.each([null, '직접 만든 분류', '월급', 'constructor', '__proto__', 'toString'])('falls back to tag for %s', (name) => {
    const { container, rerender } = render(<CategoryIcon name="*" />)
    const tag = container.innerHTML
    rerender(<CategoryIcon name={name} />)
    expect(container.innerHTML).toBe(tag)
    rerender(<CategoryIcon name="급여" />)
    expect(container.innerHTML).not.toBe(tag)
  })
})
